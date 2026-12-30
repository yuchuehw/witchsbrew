import { createClient } from "npm:@supabase/supabase-js@2";
import { handle, UserError, type Store } from "./handler.ts";

/** New projects expose a dictionary of secret keys; older ones the service role key. */
function secretKey(): string {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (keys && JSON.parse(keys).default) || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

function unwrap<T>({ data, error }: { data: T; error: { code?: string; message: string } | null }): T {
  // P0001 is our own `raise exception`, written for players.
  if (error) throw error.code === "P0001" ? new UserError(error.message) : new Error(error.message);
  return data;
}

const store: Store = {
  createRoom: async (p_user, p_name, p_code, p_variant) => unwrap(await db.rpc("create_room", { p_user, p_name, p_code, p_variant })),
  joinRoom: async (p_user, p_code, p_name) => unwrap(await db.rpc("join_room", { p_user, p_code, p_name })),
  getRoom: async (id) => unwrap(await db.from("rooms").select("id, code, host, variant, status").eq("id", id).maybeSingle()),
  getSeats: async (room) => unwrap(await db.from("seats").select("seat, user_id, name").eq("room_id", room).order("seat")) ?? [],
  getState: async (room) => unwrap(await db.from("game_states").select("state").eq("room_id", room).maybeSingle())?.state ?? null,
  commit: async (p_room, p_expected, state, p_views, p_finished) =>
    unwrap(await db.rpc("commit_game", { p_room, p_expected, p_version: state.version, p_state: state, p_views, p_finished })) === true,
};

// The browser app is on another origin (GitHub Pages). Set ALLOWED_ORIGIN in production.
const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Use POST" }, 405);
  try {
    const token = request.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) return reply({ error: "Sign in again" }, 401);
    return reply(await handle(store, data.user.id, await request.json()));
  } catch (error) {
    if (error instanceof UserError) return reply({ error: error.message }, error.status);
    console.error(error);
    return reply({ error: "Something went wrong on the server" }, 500);
  }
});
