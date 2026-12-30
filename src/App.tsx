import { lazy, Suspense } from "react";
import { ZoomProvider } from "./components/Zoom";
import { Landing } from "./pages/Landing";
import { LocalGame } from "./pages/LocalGame";

// Loaded only when used, so local play does not download the Supabase client.
const OnlineGame = lazy(() => import("./pages/OnlineGame"));
const online = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

/** Query parameters instead of paths, because GitHub Pages has no server routing. */
function page() {
  const query = new URLSearchParams(window.location.search);
  const room = query.get("room")?.toUpperCase();
  if (room && online) return <Suspense fallback={null}><OnlineGame code={room} /></Suspense>;
  const seat = Number(query.get("seat") ?? window.location.pathname.match(/player([1-5])\/?$/i)?.[1]);
  if (seat >= 1 && seat <= 5) return <LocalGame locked={seat - 1} />;
  if (query.get("play") === "local") return <LocalGame locked={null} />;
  return <Landing online={online} />;
}

export default function App() {
  return <ZoomProvider>{page()}</ZoomProvider>;
}
