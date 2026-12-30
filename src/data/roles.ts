import type { RoleId, SpellId } from "../engine/index.ts";
import { ROLE_IDS, ROLE_NAMES } from "../engine/index.ts";
import { asset } from "./assets";

export interface Role { id: RoleId; name: string; image: string; group: string; action: string; favor: string }

type Info = [file: string, group: string, action: string, favor: string];
const info: Record<RoleId, Info> = {
  wolfKeeper: ["ingredients/wolf_keeper.jpg", "Ingredients", "Take 3 red drops.", "Take 1 red drop."],
  snakeHunter: ["ingredients/snake_hunter.jpg", "Ingredients", "Take 3 white drops.", "Take 1 white drop."],
  herbCollector: ["ingredients/herb_collector.jpg", "Ingredients", "Take 3 green drops.", "Take 1 green drop."],
  alchemist: ["gold/alchemist.jpg", "Gold", "Convert 1 ingredient into 5 gold.", "Convert 1 ingredient into 2 gold."],
  fortuneTeller: ["gold/fortune_teller.jpg", "Gold", "Trade 1 gold for 2 vials.", "Trade 1 gold for 1 vial."],
  assistant: ["gold/assistant.jpg", "Gold", "Trade 1 gold for any 3 ingredients.", "Trade 1 gold for any 1 ingredient."],
  wizard: ["cauldrons/wizard.jpg", "Cauldrons", "Buy the top copper cauldron.", "Buy the top copper cauldron for 2 extra gold."],
  witch: ["cauldrons/witch.jpg", "Cauldrons", "Buy the top iron cauldron.", "Buy the top iron cauldron for 2 extra gold."],
  druid: ["cauldrons/druid.jpg", "Cauldrons", "Buy the top silver cauldron.", "Buy the top silver cauldron for 2 extra gold."],
  warlock: ["spells/warlock.png", "Spells", "Cast the top spell.", "Take 1 gold."],
  cutpurse: ["potion_shelves/cutpurse.png", "Potion shelves", "Each other player loses a third of their gold onto the gold shelf.", "You lose 1 less gold."],
  beggingMonk: ["potion_shelves/begging_monk.png", "Potion shelves", "Each other player loses a quarter of their ingredients onto the ingredient shelf.", "You lose 1 less ingredient."],
};

export const ROLES = Object.fromEntries(ROLE_IDS.map((id) => {
  const [file, group, action, favor] = info[id];
  return [id, { id, name: ROLE_NAMES[id], image: asset(`roles/${file}`), group, action, favor }];
})) as Record<RoleId, Role>;

export const SPELLS: Record<SpellId, { image: string; text: string }> = Object.fromEntries(([
  ["copia", "Take any 3 ingredients."], ["herba", "1 green → 2 vials."], ["lupus", "1 red → 2 vials."],
  ["serpens", "1 white → 2 vials."], ["optio", "Buy any top cauldron at its cost."],
  ["magus", "Buy top copper with any colors."], ["sanatio", "Buy top silver with any colors."], ["strix", "Buy top iron with any colors."],
] as const).map(([id, text]) => [id, { image: asset(`spell_books/${id}.jpg`), text }])) as Record<SpellId, { image: string; text: string }>;
