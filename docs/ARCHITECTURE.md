# Architecture

```
src/engine/     pure rules: no React, DOM or storage
src/client/     local (localStorage) and online (Supabase) clients
src/            React UI; only ever sees a PlayerView
supabase/       migrations, pgTAP tests, the "game" Edge Function
```

- `createGame` builds the state from names and a seed. `applyAction(state, seat, action)` returns
  a new state or throws `RuleError`.
- `viewFor(state, seat)` strips the seed, spell order, variant deck, other hands and other picks.
- `effectOptions` lists legal choices. The engine validates against it and the UI renders it.

## Rules behaviour (checked against the Rio Grande rulebook)
- Everyone answers a led card in turn; players without it press Skip.
- Actions and favors are voluntary, so costly ones can be skipped.
- Cutpurse / Monk collections stay on the card until it is filled; excess goes to the supply.

## Deliberate departures and rulings
- Free gains (ingredient roles, Warlock favor) cannot be declined, to cut pointless choices.
  The rulebook allows declining.
- The actor cannot add more than the card still needs.
- Potion cards can be viewed by everyone. The rulebook keeps cards without a raven face down.
- A victim holding only one color pays it automatically.
- Cutpurse / Monk on an empty shelf: nobody loses anything. Vials are unlimited.

## Card data to verify (`src/engine/cards.ts`)
1. `gold/ingredients_card_05.jpg` has no values in its name. Guessed: needs 4, 3 VP, raven.
2. The spec says 2 ravens per stack. File names give iron 1 and ingredients 1. Check
   `iron_R_2vp_no_raven_c` (a 6 VP raven card appears to be missing) and `ingredients_6_5_no_raven`.
3. Shelf names such as `gold_5_4` are read as threshold 5, 4 VP.

## Online design
| Table | Contents | Who can read |
|---|---|---|
| `rooms` | code, host, status | people seated there |
| `seats` | seat, user, name | people seated there |
| `game_states` | full state: seed, hands, spell order | server only |
| `player_views` | one redacted view per seat | only that seat's user |

Browsers never write. They call the `game` Edge Function (`create`, `join`, `start`, `act`), which
takes the user from the verified token, applies `src/engine`, and stores state and views in one
transaction (`commit_game`) with a version check. Simultaneous role picks retry on conflict.
The client listens through Realtime and also polls, so a dropped socket only slows updates.

`scripts/sync-engine.mjs` copies the engine to `supabase/functions/_shared/` (git-ignored).

## Not done yet
- No cleanup of old rooms (a scheduled delete of rooms older than a few days would do).
- No CAPTCHA on anonymous sign-in. Turning it on also needs a token passed from the client.
- No way to leave a lobby, remove a player, or rematch.

## GitHub Pages
Relative Vite `base` and query-parameter pages are already in place. The repo and site are public,
including any card art you commit, so only publish art you have the right to share.
