/** Online play through Supabase. The browser only reads its own view and asks the Edge Function to act. */
import { createClient, FunctionsHttpError, type SupabaseClient } from "@supabase/supabase-js";
import type { Action, PlayerView } from "../engine/index.ts";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export interface RoomSnapshot {
  id: string;
  code: string;
  isHost: boolean;
  seats: { seat: number; name: string }[];
  seat: number;
  view: PlayerView | null;
}

let client: SupabaseClient | null = null;

/** Anonymous sign-in; the session is kept by supabase-js so a reload keeps your seat. */
async function connect(): Promise<{ db: SupabaseClient; userId: string }> {
  client ??= createClient(url, key);
  const { data } = await client.auth.getSession();
  if (data.session) return { db: client, userId: data.session.user.id };
  const signed = await client.auth.signInAnonymously();
  if (signed.error || !signed.data.user) throw new Error(signed.error?.message ?? "Could not sign in");
  return { db: client, userId: signed.data.user.id };
}

async function call(body: Record<string, unknown>): Promise<{ roomId: string; code?: string }> {
  const { db } = await connect();
  const { data, error } = await db.functions.invoke("game", { body });
  if (error) {
    const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(detail?.error ?? "Could not reach the game server");
  }
  return data;
}

export const createRoom = async (name: string, variant: boolean) => (await call({ op: "create", name, variant })).code!;
export const joinRoom = async (code: string, name: string) => (await call({ op: "join", code, name })).code!;

/** Keeps one room in sync. `onChange` gets null when you are not seated there. */
export async function watchRoom(code: string, onChange: (room: RoomSnapshot | null) => void, onError: (e: Error) => void) {
  const { db, userId } = await connect();
  let stopped = false;
  let live = false;
  let latest = 0;
  let roomId = "";

  const refresh = async () => {
    const ticket = ++latest;
    const room = await db.from("rooms").select("id, host").eq("code", code).maybeSingle();
    if (room.error) throw new Error(room.error.message);
    if (!room.data) { if (!stopped && ticket === latest) onChange(null); return; }
    roomId = room.data.id;
    const [seats, mine] = await Promise.all([
      db.from("seats").select("seat, name, user_id").eq("room_id", roomId).order("seat"),
      db.from("player_views").select("view").eq("room_id", roomId).maybeSingle(),
    ]);
    if (seats.error || mine.error) throw new Error((seats.error ?? mine.error)!.message);
    const seat = seats.data.find((s) => s.user_id === userId)?.seat;
    // Drop answers that arrive after a newer request.
    if (stopped || ticket !== latest || seat === undefined) return;
    onChange({
      id: roomId, code, seat, isHost: room.data.host === userId,
      seats: seats.data.map(({ seat, name }) => ({ seat, name })),
      view: (mine.data?.view as PlayerView | undefined) ?? null,
    });
  };
  const safeRefresh = () => refresh().catch(onError);
  await safeRefresh();

  const channel = db.channel(`room:${code}`);
  for (const table of ["rooms", "seats", "player_views"]) {
    const column = table === "rooms" ? "id" : "room_id";
    channel.on("postgres_changes", { event: "*", schema: "public", table, filter: roomId ? `${column}=eq.${roomId}` : undefined }, safeRefresh);
  }
  channel.subscribe((status) => {
    live = status === "SUBSCRIBED";
    if (live) void safeRefresh();
  });

  // Fallback for dropped sockets and sleeping phones: poll quickly without Realtime, slowly with it.
  let ticks = 0;
  const timer = setInterval(() => { ticks++; if (!live || ticks % 5 === 0) void safeRefresh(); }, 3000);

  return {
    start: async () => { await call({ op: "start", roomId }); await safeRefresh(); },
    act: async (action: Action) => { await call({ op: "act", roomId, action }); await safeRefresh(); },
    stop: () => { stopped = true; clearInterval(timer); void db.removeChannel(channel); },
  };
}
