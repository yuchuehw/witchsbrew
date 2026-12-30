/**
 * Authoritative, deterministic rules engine. No DOM, React or storage access,
 * so the same code can run in the browser now and in a Supabase Edge Function later.
 */
import { CARDS, getCard, STACK_IDS } from "./cards.ts";
import {
  BUYS, covers, effectOptions, GAIN, isFreeGain, minus, ravenCount, sameParams, score, shelfStatus, SPELL_BUYS, SPELL_VIALS,
  topCauldron, total, ZERO,
} from "./rules.ts";
import { COLORS, ROLE_IDS, SPELL_IDS } from "./types.ts";
import type { Action, CauldronKind, Counts, EffectParams, GameState, Payment, RoleId, StackId } from "./types.ts";

export class RuleError extends Error {}
const fail = (message: string): never => { throw new RuleError(message); };

export const ROLE_NAMES: Record<RoleId, string> = {
  wolfKeeper: "Wolfkeeper", snakeHunter: "Snakehunter", herbCollector: "Herbcollector", alchemist: "Alchemist",
  fortuneTeller: "Fortuneteller", assistant: "Assistant", wizard: "Wizard", witch: "Witch", druid: "Druid",
  warlock: "Warlock", cutpurse: "Cutpurse", beggingMonk: "Begging Monk",
};

/** Actions arrive from clients, so never trust their shape. */
function validCounts(c: Counts) {
  if (!c || !COLORS.every((k) => Number.isInteger(c[k]) && c[k] >= 0)) fail("Invalid ingredient amounts");
}

/** mulberry32; the generator state lives in the game state so games can be replayed. */
function random(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(s: GameState, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface NewGame { names: string[]; seed: number; variant?: boolean }

export function createGame({ names, seed, variant = false }: NewGame): GameState {
  const n = names.length;
  if (n < 3 || n > 5) fail("Witch's Brew needs 3 to 5 players");
  if (variant && n > 4) fail("The banned-roles variant is for 3 or 4 players");

  const s: GameState = {
    schema: 2, version: 0, rng: seed | 0, variant,
    players: names.map((name) => ({ name, ingredients: { red: 1, white: 1, green: 1 }, gold: 2, vials: 0, cards: [], hand: [], discard: [] })),
    stacks: { copper: [], silver: [], iron: [], gold: [], ingredient: [] },
    deposits: { gold: 0, ingredient: { ...ZERO } },
    spellDeck: [], leader: 0, set: 1, round: 1,
    phase: { type: "lead" }, trick: null, banned: [], variantDeck: [], log: [],
  };
  for (const stack of STACK_IDS) {
    // Shuffle first so cards of equal VP come out in random order (sort is stable).
    s.stacks[stack] = shuffle(s, CARDS.filter((c) => c.stack === stack)).sort((a, b) => a.vp - b.vp).map((c) => c.id);
  }
  s.spellDeck = shuffle(s, SPELL_IDS);
  s.leader = Math.floor(random(s) * n);
  note(s, `${names[s.leader]} leads first.`);
  startSelection(s);
  return s;
}

function note(s: GameState, message: string) {
  s.log.push(message);
  if (s.log.length > 200) s.log.shift();
}

function startSelection(s: GameState) {
  if (s.variant) {
    if (!s.variantDeck.length) s.variantDeck = shuffle(s, ROLE_IDS);
    s.banned = s.variantDeck.splice(0, s.players.length === 3 ? 2 : 1);
    note(s, `Banned this set: ${s.banned.map((r) => ROLE_NAMES[r]).join(", ")}.`);
  }
  for (const p of s.players) { p.hand = []; p.discard = []; }
  s.round = 1;
  s.phase = { type: "select", submitted: s.players.map(() => null) };
}

/** Seats that may act right now. */
export function actingSeats(phase: GameState["phase"] | { type: "select"; submitted: unknown[] }, leader: number): number[] {
  const p = phase as GameState["phase"];
  switch (p.type) {
    case "select": return p.submitted.flatMap((v, i) => (v ? [] : [i]));
    case "lead": return [leader];
    case "respond":
    case "favor": return [p.turn];
    case "action": return [p.claimant];
    case "lose": return [p.queue[0].seat];
    case "contribute": return [p.actor];
    case "gameOver": return [];
  }
}

/** Returns a new state, or throws RuleError and leaves the input untouched. */
export function applyAction(state: GameState, seat: number, action: Action): GameState {
  if (!actingSeats(state.phase, state.leader).includes(seat)) fail("It is not your turn");
  const s = structuredClone(state);
  const phase = s.phase;
  const me = s.players[seat];

  if (phase.type === "select" && action.type === "select") {
    const roles = [...new Set(action.roles)];
    if (action.roles.length !== 5 || roles.length !== 5) fail("Pick exactly 5 different roles");
    if (roles.some((r) => !ROLE_IDS.includes(r) || s.banned.includes(r))) fail("That role is not available");
    phase.submitted[seat] = roles;
    if (phase.submitted.every(Boolean)) {
      phase.submitted.forEach((hand, i) => { s.players[i].hand = ROLE_IDS.filter((r) => hand!.includes(r)); });
      s.trick = null;
      s.phase = { type: "lead" };
    }
  } else if (phase.type === "lead" && action.type === "lead") {
    playCard(s, seat, action.role);
    s.trick = { role: action.role, plays: [{ seat, kind: "lead" }] };
    note(s, `${me.name} leads the ${ROLE_NAMES[action.role]}.`);
    askNext(s, action.role, seat, seat, []);
  } else if (phase.type === "respond" && action.type === "respond") {
    const { role, claimant, favored } = phase;
    const holds = me.hand.includes(role);
    if (action.choice === "pass") {
      if (holds) fail("You hold that role, so you must claim or take the favor");
      s.trick!.plays.push({ seat, kind: "pass" });
      note(s, `${me.name} passes.`);
      askNext(s, role, claimant, seat, favored);
    } else {
      if (action.choice !== "claim" && action.choice !== "favor") fail("Choose claim or favor");
      playCard(s, seat, role);
      s.trick!.plays.push({ seat, kind: action.choice });
      if (action.choice === "claim") {
        note(s, `${me.name} claims the ${ROLE_NAMES[role]}.`);
        askNext(s, role, seat, seat, favored);
      } else {
        note(s, `${me.name} takes the ${ROLE_NAMES[role]} favor.`);
        const next = [...favored, seat];
        // The Cutpurse and Begging Monk favors are passive, so there is nothing to resolve.
        if (role === "cutpurse" || role === "beggingMonk") askNext(s, role, claimant, seat, next);
        else s.phase = { type: "favor", role, claimant, turn: seat, favored: next };
      }
    }
  } else if (phase.type === "favor" && action.type === "effect") {
    resolveEffect(s, seat, phase.role, "favor", action.params);
    askNext(s, phase.role, phase.claimant, phase.turn, phase.favored);
  } else if (phase.type === "action" && action.type === "effect") {
    const { role, favored } = phase;
    if (action.params.use && (role === "cutpurse" || role === "beggingMonk")) {
      checkParams(s, seat, role, "full", action.params);
      steal(s, seat, role, favored);
    } else {
      resolveEffect(s, seat, role, "full", action.params);
      endRound(s, seat);
    }
  } else if (phase.type === "lose" && action.type === "lose") {
    const { amount } = phase.queue[0];
    validCounts(action.colors);
    if (total(action.colors) !== amount || !covers(me.ingredients, action.colors)) fail(`Give up exactly ${amount} of your ingredients`);
    phase.collected.push(give(s, seat, 0, action.colors));
    phase.queue.shift();
    continueLosses(s);
  } else if (phase.type === "contribute" && action.type === "contribute") {
    validCounts(action.colors);
    const isGold = phase.role === "cutpurse";
    if (!Number.isInteger(action.gold) || action.gold < 0 || action.gold > me.gold || !covers(me.ingredients, action.colors)) fail("You do not have that much");
    if (isGold ? total(action.colors) > 0 : action.gold > 0) fail(isGold ? "Only gold goes on this shelf" : "Only ingredients go on this shelf");
    const { short } = shelfStatus(s.stacks, s.deposits, isGold ? "gold" : "ingredient");
    if (action.gold + total(action.colors) > short) fail(`The card only needs ${short} more`);
    give(s, seat, action.gold, action.colors);
    settle(s, seat, phase.role);
  } else {
    fail("That action does not fit the current phase");
  }
  s.version += 1;
  return s;
}

const board = (s: GameState) => ({ stacks: s.stacks, spell: s.spellDeck[0] });

function playCard(s: GameState, seat: number, role: RoleId) {
  const p = s.players[seat];
  if (!p.hand.includes(role)) fail("You do not hold that role");
  p.hand = p.hand.filter((r) => r !== role);
  p.discard.push(role);
}

/** Moves clockwise from `after`. Everyone answers in turn, including players who can only pass. */
function askNext(s: GameState, role: RoleId, claimant: number, after: number, favored: number[]) {
  const seat = (after + 1) % s.players.length;
  s.phase = seat === s.leader
    ? { type: "action", role, claimant, favored }
    : { type: "respond", role, claimant, turn: seat, favored };
}

function checkParams(s: GameState, seat: number, role: RoleId, mode: "full" | "favor", params: EffectParams) {
  if (!effectOptions(board(s), s.players[seat], role, mode).some((o) => sameParams(o, params))) fail("That choice is not allowed");
}

function resolveEffect(s: GameState, seat: number, role: RoleId, mode: "full" | "favor", params: EffectParams) {
  const me = s.players[seat];
  if (!params.use) {
    if (isFreeGain(role, mode)) fail("Take your ingredients or gold");
    note(s, `${me.name} skips the ${ROLE_NAMES[role]}${mode === "favor" ? " favor" : ""}.`);
    return;
  }
  checkParams(s, seat, role, mode, params);
  const full = mode === "full";
  const gain = (colors: Counts) => COLORS.forEach((c) => { me.ingredients[c] += colors[c]; });

  const color = GAIN[role];
  const kind = BUYS[role];
  if (color) {
    me.ingredients[color] += full ? 3 : 1;
  } else if (role === "alchemist") {
    me.ingredients[params.color!] -= 1;
    me.gold += full ? 5 : 2;
  } else if (role === "fortuneTeller") {
    me.gold -= 1;
    me.vials += full ? 2 : 1;
  } else if (role === "assistant") {
    me.gold -= 1;
    gain(params.colors!);
  } else if (kind) {
    const card = topCauldron(s, kind)!;
    if (!full) me.gold -= 2;
    takeCauldron(s, seat, kind, card.cost);
    if (params.extra) { me.ingredients[params.extra] -= 1; me.vials += 1; }
  } else if (role === "warlock") {
    if (!full) { me.gold += 1; }
    else {
      const spell = s.spellDeck[0];
      note(s, `${me.name} casts ${spell.toUpperCase()}.`);
      const vialColor = SPELL_VIALS[spell];
      const spellBuy = SPELL_BUYS[spell];
      if (spell === "copia") gain(params.colors!);
      else if (vialColor) { me.ingredients[vialColor] -= 1; me.vials += 2; }
      else if (spell === "optio") takeCauldron(s, seat, params.stack!, topCauldron(s, params.stack!)!.cost);
      else takeCauldron(s, seat, spellBuy!, params.colors!);
      return;
    }
  }
  note(s, `${me.name} uses the ${ROLE_NAMES[role]}${full ? "" : " favor"}.`);
}

function takeCauldron(s: GameState, seat: number, stack: CauldronKind, payment: Counts) {
  s.players[seat].ingredients = minus(s.players[seat].ingredients, payment);
  takeTop(s, seat, stack);
}

function takeTop(s: GameState, seat: number, stack: StackId) {
  const id = s.stacks[stack].shift()!;
  s.players[seat].cards.push(id);
  const card = getCard(id);
  note(s, `${s.players[seat].name} takes a ${card.vp} VP ${stack} card${card.raven ? " with a raven" : ""}.`);
}

/** Moves tokens from a player onto the matching shelf card. */
function give(s: GameState, seat: number, gold: number, colors: Counts): Payment {
  const p = s.players[seat];
  p.gold -= gold;
  p.ingredients = minus(p.ingredients, colors);
  s.deposits.gold += gold;
  COLORS.forEach((c) => { s.deposits.ingredient[c] += colors[c]; });
  if (gold) note(s, `${p.name} puts ${gold} gold on the shelf.`);
  if (total(colors)) note(s, `${p.name} puts ${COLORS.filter((c) => colors[c]).map((c) => `${colors[c]} ${c}`).join(", ")} on the shelf.`);
  return { seat, gold, colors: { ...colors } };
}

function steal(s: GameState, actor: number, role: RoleId, favored: number[]) {
  const n = s.players.length;
  const victims = Array.from({ length: n - 1 }, (_, i) => (actor + 1 + i) % n);
  note(s, `${s.players[actor].name} uses the ${ROLE_NAMES[role]}.`);
  const loss = (held: number, divisor: number, seat: number) => Math.max(0, Math.floor(held / divisor) - (favored.includes(seat) ? 1 : 0));

  if (role === "cutpurse") {
    const collected = victims.map((v) => give(s, v, loss(s.players[v].gold, 3, v), ZERO));
    s.phase = { type: "contribute", role, actor, collected };
  } else {
    const queue = victims.map((v) => ({ seat: v, amount: loss(total(s.players[v].ingredients), 4, v) })).filter((q) => q.amount > 0);
    s.phase = { type: "lose", role, actor, queue, collected: [] };
    continueLosses(s);
  }
}

/** Applies losses that involve no real choice, then waits for the next victim. */
function continueLosses(s: GameState) {
  const phase = s.phase as Extract<GameState["phase"], { type: "lose" }>;
  while (phase.queue.length) {
    const { seat, amount } = phase.queue[0];
    const held = s.players[seat].ingredients;
    const colors = COLORS.filter((c) => held[c] > 0);
    if (colors.length > 1) return;
    phase.collected.push(give(s, seat, 0, { ...ZERO, [colors[0]]: amount }));
    phase.queue.shift();
  }
  // The actor always gets to see what was collected before the round moves on.
  s.phase = { type: "contribute", role: phase.role, actor: phase.actor, collected: phase.collected };
}

/** Awards the card if it is full; otherwise the tokens stay for the next Cutpurse or Monk. */
function settle(s: GameState, actor: number, role: RoleId) {
  const stack = role === "cutpurse" ? "gold" : "ingredient";
  if (shelfStatus(s.stacks, s.deposits, stack).short === 0) {
    if (stack === "gold") s.deposits.gold = 0;
    else s.deposits.ingredient = { ...ZERO };
    takeTop(s, actor, stack);
  }
  endRound(s, actor);
}

function endRound(s: GameState, claimant: number) {
  const n = s.players.length;
  s.leader = claimant;
  if (s.players.every((p) => !p.hand.length)) return endSet(s);
  while (!s.players[s.leader].hand.length) s.leader = (s.leader + 1) % n;
  s.round += 1;
  s.phase = { type: "lead" };
}

function endSet(s: GameState) {
  s.spellDeck.push(s.spellDeck.shift()!);
  if (s.players.reduce((sum, p) => sum + ravenCount(p), 0) >= 4) {
    const rank = s.players.map((p) => [score(p), total(p.ingredients) + p.gold] as const);
    const [bestScore, bestTokens] = [...rank].sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
    const winners = rank.flatMap(([v, t], i) => (v === bestScore && t === bestTokens ? [i] : []));
    s.phase = { type: "gameOver", winners };
    note(s, `Game over. ${winners.map((i) => s.players[i].name).join(" and ")} win(s) with ${bestScore} VP.`);
    return;
  }
  s.set += 1;
  note(s, `Set ${s.set} begins.`);
  startSelection(s);
}
