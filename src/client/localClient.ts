/**
 * Local play: the full state lives in localStorage and is shared by every tab.
 * Not secret against someone opening dev tools; that needs the server.
 */
import { applyAction, createGame, viewFor, type Action, type GameState, type NewGame, type PlayerView } from "../engine/index.ts";

const KEY = "witchs-brew:game";
const listeners = new Set<() => void>();
let memory: string | null = null;
let cachedRaw: string | null = null;
let cachedState: GameState | null = null;
const views = new Map<number, PlayerView>();

function readRaw(): string | null {
  try { return localStorage.getItem(KEY); } catch { return memory; }
}

function load(): GameState | null {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    views.clear();
    try {
      const parsed = raw ? (JSON.parse(raw) as GameState) : null;
      cachedState = parsed?.schema === 2 ? parsed : null;
    } catch { cachedState = null; }
  }
  return cachedState;
}

function save(state: GameState | null) {
  memory = state ? JSON.stringify(state) : null;
  try {
    if (memory) localStorage.setItem(KEY, memory);
    else localStorage.removeItem(KEY);
  } catch { /* storage blocked: keep playing in this tab */ }
  listeners.forEach((l) => l());
}

/** Serialises writes across tabs so simultaneous role picks cannot overwrite each other. */
async function locked(work: () => void): Promise<void> {
  if (navigator.locks) await navigator.locks.request(KEY, async () => work());
  else work();
}

window.addEventListener("storage", (e) => { if (e.key === KEY) listeners.forEach((l) => l()); });

export const localClient = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getView(seat: number): PlayerView | null {
    const state = load();
    if (!state || seat >= state.players.length) return null;
    let view = views.get(seat);
    if (!view) views.set(seat, (view = viewFor(state, seat)));
    return view;
  },
  send: (seat: number, action: Action) => locked(() => {
    const state = load();
    if (state) save(applyAction(state, seat, action));
  }),
  newGame: (options: Omit<NewGame, "seed">) => locked(() => save(createGame({ ...options, seed: crypto.getRandomValues(new Int32Array(1))[0] }))),
  leaveGame: () => locked(() => save(null)),
};
