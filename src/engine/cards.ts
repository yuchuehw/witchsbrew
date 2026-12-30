/**
 * Potion card data, transcribed from the asset file names.
 * Cauldrons: <kind>_<cost letters>_<vp>vp_<raven|no_raven>. Shelves: <kind>_<threshold>_<vp>_<raven|no_raven>.
 * See docs/ARCHITECTURE.md "Card data to verify" before trusting raven counts.
 */
import type { CauldronKind, Counts, ShelfKind, StackId } from "./types.ts";

interface Base { id: string; vp: number; raven: boolean; image: string }
export type CauldronCard = Base & { stack: CauldronKind; cost: Counts };
export type ShelfCard = Base & { stack: ShelfKind; threshold: number };
export type PotionCard = CauldronCard | ShelfCard;

const count = (s: string, c: string) => s.split(c).length - 1;

function cauldron(stack: CauldronKind, file: string): CauldronCard {
  const [, letters, vp] = file.split("_");
  return {
    id: file, stack, vp: parseInt(vp, 10), raven: !file.includes("no_raven"),
    cost: { red: count(letters, "R"), white: count(letters, "W"), green: count(letters, "G") },
    image: `potion_cards/cauldrons/${stack}/${file}.jpg`,
  };
}

function shelf(stack: ShelfKind, file: string, override?: { threshold: number; vp: number; raven: boolean }): ShelfCard {
  const parts = file.split("_");
  const dir = stack === "gold" ? "gold" : "ingredients";
  return {
    id: file, stack,
    threshold: override?.threshold ?? Number(parts[1]),
    vp: override?.vp ?? Number(parts[2]),
    raven: override?.raven ?? !file.includes("no_raven"),
    image: `potion_cards/potion_shelves/${dir}/${file}.jpg`,
  };
}

export const CARDS: PotionCard[] = [
  ...["copper_W_2vp_no_raven_a", "copper_W_2vp_no_raven_b", "copper_WR_3vp_no_raven_a", "copper_WR_3vp_no_raven_b",
    "copper_WWR_4vp_raven", "copper_WWRR_5vp_no_raven", "copper_WWWRR_6vp_raven"].map((f) => cauldron("copper", f)),
  ...["silver_G_2vp_no_raven_a", "silver_G_2vp_no_raven_b", "silver_GW_3vp_no_raven_a", "silver_GW_3vp_no_raven_b",
    "silver_GGW_4vp_raven", "silver_GGWW_5vp_no_raven", "silver_GGGWW_6vp_raven"].map((f) => cauldron("silver", f)),
  ...["iron_R_2vp_no_raven_a", "iron_R_2vp_no_raven_b", "iron_R_2vp_no_raven_c", "iron_RG_3vp_no_raven_a",
    "iron_RRG_3vp_no_raven_b", "iron_RRG_4vp_raven", "iron_RRGG_5vp_no_raven"].map((f) => cauldron("iron", f)),
  shelf("gold", "gold_3_2_no_raven_a"),
  shelf("gold", "gold_3_2_no_raven_b"),
  // UNVERIFIED: this file name carries no values. Guessed as 4 / 3 VP / raven.
  shelf("gold", "ingredients_card_05", { threshold: 4, vp: 3, raven: true }),
  shelf("gold", "gold_5_4_no_raven"),
  shelf("gold", "gold_6_5_raven"),
  ...["ingredients_3_2_no_raven_a", "ingredients_3_2_no_raven_b", "ingredients_4_3_raven",
    "ingredients_5_4_no_raven", "ingredients_6_5_no_raven"].map((f) => shelf("ingredient", f)),
];

const byId = new Map(CARDS.map((c) => [c.id, c]));

export function getCard(id: string): PotionCard {
  const card = byId.get(id);
  if (!card) throw new Error(`Unknown card ${id}`);
  return card;
}

export const STACK_IDS: StackId[] = ["copper", "silver", "iron", "gold", "ingredient"];
