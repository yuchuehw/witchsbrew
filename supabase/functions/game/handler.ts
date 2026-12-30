/**
 * Request handling with no Deno or Supabase dependency, so it can be unit tested.
 * The caller's user id comes from their verified token, never from the request body.
 */
import { applyAction, createGame, RuleError, viewFor, type Action, type GameState } from "../_shared/engine/index.ts";

export interface Room { id: string; code: string; host: string; variant: boolean; status: "lobby" | "playing" | "finished" }
export interface Seat { seat: number; user_id: string; name: string }

export interface Store {
  createRoom(user: string, name: string, code: string, variant: boolean): Promise<string>;
  joinRoom(user: string, code: string, name: string): Promise<string>;
  getRoom(id: string): Promise<Room | null>;
  getSeats(room: string): Promise<Seat[]>;
  getState(room: string): Promise<GameState | null>;
  /** False when `expected` is stale. `expected` is null when starting. */
  commit(room: string, expected: number | null, state: GameState, views: unknown[], finished: boolean): Promise<boolean>;
}

/** An error whose message is safe to show the player. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b % ALPHABET.length]).join("");

function text(value: unknown, label: string, max: number): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s || s.length > max) throw new UserError(`Enter ${label} of 1 to ${max} characters`);
  return s;
}

const commit = (store: Store, room: string, expected: number | null, state: GameState) =>
  store.commit(room, expected, state, state.players.map((_, i) => viewFor(state, i)), state.phase.type === "gameOver");

export async function handle(store: Store, user: string, body: unknown): Promise<{ roomId: string; code?: string }> {
  const req = (body ?? {}) as Record<string, unknown>;

  if (req.op === "create") {
    const name = text(req.name, "a name", 16);
    const code = roomCode();
    return { roomId: await store.createRoom(user, name, code, req.variant === true), code };
  }
  if (req.op === "join") {
    const code = text(req.code, "a room code", 6).toUpperCase();
    return { roomId: await store.joinRoom(user, code, text(req.name, "a name", 16)), code };
  }

  const roomId = text(req.roomId, "a room id", 36);
  const room = await store.getRoom(roomId);
  const seats = room ? await store.getSeats(roomId) : [];
  const seat = seats.find((s) => s.user_id === user)?.seat;
  // Same answer for "no such room" and "not yours".
  if (!room || seat === undefined) throw new UserError("You are not at this table", 403);

  if (req.op === "start") {
    if (room.host !== user) throw new UserError("Only the host can start the game", 403);
    if (room.status !== "lobby") throw new UserError("The game has already started");
    const names = [...seats].sort((a, b) => a.seat - b.seat).map((s) => s.name);
    const seed = crypto.getRandomValues(new Int32Array(1))[0];
    const state = createGame({ names, seed, variant: room.variant && names.length < 5 });
    if (!(await commit(store, roomId, null, state))) throw new UserError("Someone joined just now. Press start again.", 409);
    return { roomId };
  }

  if (req.op === "act") {
    const action = req.action;
    if (!action || typeof action !== "object") throw new UserError("Missing action");
    // Retry because several players lock in their roles at the same time.
    for (let attempt = 0; attempt < 8; attempt++) {
      const state = await store.getState(roomId);
      if (!state) throw new UserError("The game has not started");
      let next: GameState;
      try {
        next = applyAction(state, seat, action as Action);
      } catch (error) {
        if (error instanceof RuleError) throw new UserError(error.message);
        throw new UserError("That move is not valid");
      }
      if (await commit(store, roomId, state.version, next)) return { roomId };
    }
    throw new UserError("The table is busy. Try again.", 409);
  }

  throw new UserError("Unknown request");
}
