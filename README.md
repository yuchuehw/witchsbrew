# Witch's Brew: digital tabletop

```
npm install
npm run dev        # http://localhost:5173
npm test           # engine rules, random full games, server handler
npm run build
```

Card art goes in `public/assets`. Token icons are expected in `public/assets/tokens/`
(`gold_nugget.png`, `ingredient_red.png`, `ingredient_green.png`, `ingredient_white.png`, `potion_vial.png`).

## Pages
| Address | What it is |
|---|---|
| `/` | Front page |
| `/?play=local` | Local god mode: any seat, follow turn, end game |
| `/?seat=2` | Local tab locked to one player |
| `/?room=ABC234` | Online room |

## Online play on your machine (needs Docker)
```
npm run db:start               # prints the API URL and publishable key
cp .env.example .env.local     # paste both values in
npm run functions:serve        # keep running
npm run dev                    # second terminal
npm run db:test                # database security tests
```
Each player needs a separate browser or private window, because the sign-in is stored per browser.
After changing `src/engine`, restart `functions:serve` so the function gets the new copy.

## Publishing
1. Create a Supabase project. Enable **anonymous sign-ins** in the Auth settings.
2. `npx supabase login`, then `npx supabase link --project-ref <ref>`.
3. `npx supabase db push`, then `npm run functions:deploy`.
4. `npx supabase secrets set ALLOWED_ORIGIN=https://<user>.github.io`
5. In GitHub: Settings → Pages → Source "GitHub Actions". Add repository *variables*
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
6. Run the **Deploy to GitHub Pages** workflow.

See `docs/ARCHITECTURE.md` for the design, rules decisions and what is left.
