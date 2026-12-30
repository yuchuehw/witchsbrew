/**
 * Central asset manifest. Files live under public/assets.
 * Missing files fall back to CSS/typographic placeholders in the UI.
 * BASE_URL keeps paths working when the site is served from a GitHub Pages sub-folder.
 */
export const asset = (path: string) => `${import.meta.env.BASE_URL}assets/${path}`;

export const ASSETS = {
  tokens: {
    gold: asset("tokens/gold_nugget.png"),
    red: asset("tokens/ingredient_red.png"),
    green: asset("tokens/ingredient_green.png"),
    white: asset("tokens/ingredient_white.png"),
    vial: asset("tokens/potion_vial.png"),
  },
  backs: {
    shelf: asset("card_backs/potion_shelf.jpg"),
    cauldron: asset("card_backs/cauldron.jpg"),
    spell: asset("card_backs/spell_book.jpg"),
    roles: [1, 2, 3, 4, 5].map((n) => asset(`card_backs/roles/player_${n}.jpg`)),
  },
};
