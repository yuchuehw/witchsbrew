import { describe, expect, it } from "vitest";
import { handle, type Room, type Seat, type Store } from "../supabase/functions/game/handler.ts";
import { ROLE_IDS, type GameState, type PlayerView } from "../src/engine/index.ts";

/** In-memory stand-in for the database, with the same optimistic version check as commit_game. */
function memory() {
  const rooms = new Map<string, Room>(), seats = new Map<string, Seat[]>();
  const states = new Map<string, GameState>(), views = new Map<string, PlayerView[]>();
  const store: Store = {
    async createRoom(user, name, code, variant) {
      const id = `room${rooms.size}`;
      rooms.set(id, { id, code, host: user, variant, status: "lobby" });
      seats.set(id, [{ seat: 0, user_id: user, name }]);
      return id;
    },
    async joinRoom(user, code, name) {
      const room = [...rooms.values()].find((r) => r.code === code)!;
      seats.get(room.id)!.push({ seat: seats.get(room.id)!.length, user_id: user, name });
      return room.id;
    },
    getRoom: async (id) => rooms.get(id) ?? null,
    getSeats: async (id) => seats.get(id) ?? [],
    getState: async (id) => structuredClone(states.get(id) ?? null),
    async commit(id, expected, state, next, finished) {
      if ((states.get(id)?.version ?? null) !== expected) return false;
      states.set(id, state);
      views.set(id, next as PlayerView[]);
      rooms.get(id)!.status = finished ? "finished" : "playing";
      return true;
    },
  };
  return { store, states, views };
}

async function table() {
  const db = memory();
  const { roomId, code } = await handle(db.store, "u0", { op: "create", name: "Ash" });
  await handle(db.store, "u1", { op: "join", code, name: "Mira" });
  await handle(db.store, "u2", { op: "join", code: code!.toLowerCase(), name: "Tobin" });
  return { ...db, roomId };
}
const pick = { type: "select", roles: ROLE_IDS.slice(0, 5) };

describe("game function", () => {
  it("lets only the host start, and only a member look", async () => {
    const { store, roomId } = await table();
    await expect(handle(store, "u1", { op: "start", roomId })).rejects.toThrow("Only the host");
    await expect(handle(store, "stranger", { op: "act", roomId, action: pick })).rejects.toThrow("not at this table");
  });
  it("takes the seat from the signed-in user, never from the request", async () => {
    const { store, states, roomId } = await table();
    await handle(store, "u0", { op: "start", roomId });
    await handle(store, "u2", { op: "act", roomId, seat: 0, action: pick });
    const phase = states.get(roomId)!.phase as { submitted: unknown[] };
    expect(phase.submitted.map(Boolean)).toEqual([false, false, true]);
  });
  it("keeps every pick when players lock in at the same moment", async () => {
    const { store, states, views, roomId } = await table();
    await handle(store, "u0", { op: "start", roomId });
    await Promise.all(["u0", "u1", "u2"].map((u) => handle(store, u, { op: "act", roomId, action: pick })));
    expect(states.get(roomId)!.phase.type).toBe("lead");
    views.get(roomId)!.forEach((view, seat) => {
      expect(view.seat).toBe(seat);
      expect(JSON.stringify(view)).not.toContain('"rng"');
    });
  });
  it("turns bad input into a player-safe error", async () => {
    const { store, roomId } = await table();
    await handle(store, "u0", { op: "start", roomId });
    for (const action of [null, { type: "select" }, { type: "select", roles: 5 }, { type: "nope" }]) {
      await expect(handle(store, "u0", { op: "act", roomId, action })).rejects.toMatchObject({ status: 400 });
    }
  });
});
