// Edge Functions bundle from supabase/functions, so copy the engine there. src/engine stays the source of truth.
import { cpSync, rmSync } from "node:fs";
rmSync("supabase/functions/_shared/engine", { recursive: true, force: true });
cpSync("src/engine", "supabase/functions/_shared/engine", { recursive: true });
