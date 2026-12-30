/** Pure rule helpers that only need public information, so the server and the UI share them. */
import { getCard, type CauldronCard, type ShelfCard } from "./cards.ts";
import { COLORS } from "./types.ts";
import type { CauldronKind, Color, Counts, EffectParams, PlayerState, Purse, RoleId, SpellId, StackId } from "./types.ts";

export const ZERO: Counts = { red: 0, white: 0, green: 0 };
export const total = (c: Counts) => c.red + c.white + c.green;
export const covers = (have: Counts, need: Counts) => COLORS.every((c) => have[c] >= need[c]);
export const minus = (a: Counts, b: Counts): Counts => ({ red: a.red - b.red, white: a.white - b.white, green: a.green - b.green });

/** Every way to pick `n` ingredients, optionally limited to what someone holds. */
export function combos(n: number, limit?: Counts): Counts[] {
  const out: Counts[] = [];
  for (let red = 0; red <= n; red++) {
    for (let white = 0; white <= n - red; white++) {
      const c = { red, white, green: n - red - white };
      if (!limit || covers(limit, c)) out.push(c);
    }
  }
  return out;
}

export const GAIN: Partial<Record<RoleId, Color>> = { wolfKeeper: "red", snakeHunter: "white", herbCollector: "green" };
export const BUYS: Partial<Record<RoleId, CauldronKind>> = { wizard: "copper", witch: "iron", druid: "silver" };
export const SPELL_BUYS: Partial<Record<SpellId, CauldronKind>> = { magus: "copper", sanatio: "silver", strix: "iron" };
export const SPELL_VIALS: Partial<Record<SpellId, Color>> = { herba: "green", lupus: "red", serpens: "white" };

/** Free gains: there is nothing to decide, so they cannot be declined. */
export const isFreeGain = (role: RoleId, mode: "full" | "favor") => !!GAIN[role] || (role === "warlock" && mode === "favor");

/** Tokens on a shelf card and how many more it needs. */
export function shelfStatus(stacks: Board["stacks"], deposits: { gold: number; ingredient: Counts }, stack: "gold" | "ingredient") {
  const card = topShelf({ stacks }, stack);
  const onCard = stack === "gold" ? deposits.gold : total(deposits.ingredient);
  return { card, onCard, short: card ? Math.max(0, card.threshold - onCard) : 0 };
}

export interface Board {
  stacks: Record<StackId, string[]>;
  spell: SpellId;
}

export const topCauldron = (board: Pick<Board, "stacks">, kind: CauldronKind) =>
  board.stacks[kind].length ? (getCard(board.stacks[kind][0]) as CauldronCard) : null;
export const topShelf = (board: Pick<Board, "stacks">, stack: "gold" | "ingredient") =>
  board.stacks[stack].length ? (getCard(board.stacks[stack][0]) as ShelfCard) : null;

/**
 * Every legal way to use a role. An empty list means it can do nothing.
 * Declining ({ use: false }) is always legal and is not listed.
 */
export function effectOptions(board: Board, me: Purse, role: RoleId, mode: "full" | "favor"): EffectParams[] {
  const full = mode === "full";
  const yes: EffectParams = { use: true };

  if (GAIN[role]) return [yes];
  if (role === "alchemist") return COLORS.filter((c) => me.ingredients[c] > 0).map((color) => ({ use: true, color }));
  if (role === "fortuneTeller") return me.gold >= 1 ? [yes] : [];
  if (role === "assistant") return me.gold >= 1 ? combos(full ? 3 : 1).map((colors) => ({ use: true, colors })) : [];

  const kind = BUYS[role];
  if (kind) {
    const card = topCauldron(board, kind);
    if (!card || !covers(me.ingredients, card.cost) || me.gold < (full ? 0 : 2)) return [];
    const left = minus(me.ingredients, card.cost);
    return [yes, ...COLORS.filter((c) => left[c] > 0).map((extra) => ({ use: true, extra }))];
  }

  if (role === "warlock") return full ? spellOptions(board, me) : [yes];
  // Cutpurse and Begging Monk: the favor is passive, the full action needs a card to aim at.
  if (!full) return [];
  return topShelf(board, role === "cutpurse" ? "gold" : "ingredient") ? [yes] : [];
}

function spellOptions(board: Board, me: Purse): EffectParams[] {
  const spell = board.spell;
  if (spell === "copia") return combos(3).map((colors) => ({ use: true, colors }));
  const vialColor = SPELL_VIALS[spell];
  if (vialColor) return me.ingredients[vialColor] > 0 ? [{ use: true }] : [];
  if (spell === "optio") {
    return (["copper", "silver", "iron"] as const)
      .filter((k) => { const card = topCauldron(board, k); return card && covers(me.ingredients, card.cost); })
      .map((stack) => ({ use: true, stack }));
  }
  const card = topCauldron(board, SPELL_BUYS[spell]!);
  return card ? combos(total(card.cost), me.ingredients).map((colors) => ({ use: true, colors })) : [];
}

export function sameParams(a: EffectParams, b: EffectParams): boolean {
  return a.use === b.use && a.color === b.color && a.stack === b.stack && a.extra === b.extra
    && COLORS.every((c) => a.colors?.[c] === b.colors?.[c]);
}

export const ravenCount = (p: Pick<PlayerState, "cards">) => p.cards.filter((id) => getCard(id).raven).length;
export const score = (p: Pick<PlayerState, "cards" | "vials">) => p.cards.reduce((sum, id) => sum + getCard(id).vp, p.vials);
