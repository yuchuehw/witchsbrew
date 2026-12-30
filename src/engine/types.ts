export const COLORS = ["red", "white", "green"] as const;
export type Color = (typeof COLORS)[number];
export type Counts = Record<Color, number>;

export const ROLE_IDS = [
  "wolfKeeper", "snakeHunter", "herbCollector", "alchemist", "fortuneTeller", "assistant",
  "wizard", "witch", "druid", "warlock", "cutpurse", "beggingMonk",
] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export const SPELL_IDS = ["copia", "herba", "lupus", "serpens", "optio", "magus", "sanatio", "strix"] as const;
export type SpellId = (typeof SPELL_IDS)[number];

export type CauldronKind = "copper" | "silver" | "iron";
export type ShelfKind = "gold" | "ingredient";
export type StackId = CauldronKind | ShelfKind;

export interface Purse { ingredients: Counts; gold: number; vials: number }

export interface PlayerState extends Purse {
  name: string;
  /** Acquired potion card ids. */
  cards: string[];
  hand: RoleId[];
  discard: RoleId[];
}

/** What one victim has just paid to the Cutpurse or Begging Monk. */
export interface Payment { seat: number; gold: number; colors: Counts }

export type Phase =
  | { type: "select"; submitted: (RoleId[] | null)[] }
  | { type: "lead" }
  | { type: "respond"; role: RoleId; claimant: number; turn: number; favored: number[] }
  | { type: "favor"; role: RoleId; claimant: number; turn: number; favored: number[] }
  | { type: "action"; role: RoleId; claimant: number; favored: number[] }
  | { type: "lose"; role: RoleId; actor: number; queue: { seat: number; amount: number }[]; collected: Payment[] }
  | { type: "contribute"; role: RoleId; actor: number; collected: Payment[] }
  | { type: "gameOver"; winners: number[] };

export interface Play { seat: number; kind: "lead" | "claim" | "favor" | "pass" }

export interface GameState {
  schema: 2;
  version: number;
  /** Secret: never send to clients. */
  rng: number;
  variant: boolean;
  players: PlayerState[];
  /** Index 0 is the top card. */
  stacks: Record<StackId, string[]>;
  /** Tokens lying on the top card of each shelf stack. */
  deposits: { gold: number; ingredient: Counts };
  /** Index 0 is the visible top spell. Order is secret. */
  spellDeck: SpellId[];
  leader: number;
  set: number;
  round: number;
  phase: Phase;
  /** The current (or just finished) round, for display. */
  trick: { role: RoleId; plays: Play[] } | null;
  banned: RoleId[];
  /** Secret draw pile for the banned-roles variant. */
  variantDeck: RoleId[];
  log: string[];
}

export interface EffectParams {
  use: boolean;
  /** Ingredient converted by the Alchemist. */
  color?: Color;
  /** Ingredients gained (Assistant, COPIA) or paid (MAGUS, SANATIO, STRIX). */
  colors?: Counts;
  /** Cauldron chosen with OPTIO. */
  stack?: CauldronKind;
  /** Extra ingredient paid for one vial. */
  extra?: Color;
}

export type Action =
  | { type: "select"; roles: RoleId[] }
  | { type: "lead"; role: RoleId }
  | { type: "respond"; choice: "claim" | "favor" | "pass" }
  | { type: "effect"; params: EffectParams }
  | { type: "lose"; colors: Counts }
  | { type: "contribute"; gold: number; colors: Counts };
