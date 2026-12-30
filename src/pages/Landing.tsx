import { useState, type FormEvent } from "react";
import { asset } from "../data/assets";
import { AssetImage } from "../components/AssetImage";

export function Landing({ online }: { online: boolean }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [variant, setVariant] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const enter = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const client = await import("../client/onlineClient.ts");
      const room = code.trim() ? await client.joinRoom(code.trim(), name) : await client.createRoom(name, variant);
      window.location.search = `?room=${room}`;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero__copy">
          <h1>Witch's Brew</h1>
          <p>Pick five roles in secret. Lead one, and anyone holding the same card can take it from you. A bluffing and brewing game for 3 to 5 players.</p>
          <div className="hero__actions">
            <a className="button" href="?play=local">Play on this device</a>
            <a className="button button--quiet" href="#online">Play online</a>
          </div>
        </div>
        <div className="hero__cards" aria-hidden="true">
          <AssetImage className="hero__spell" src={asset("spell_books/copia.jpg")} alt="" fallbackLabel="Spell book" />
          <AssetImage className="hero__cauldron" src={asset("potion_cards/cauldrons/copper/copper_W_2vp_no_raven_a.jpg")} alt="" fallbackLabel="Cauldron" />
          <AssetImage className="hero__role" src={asset("roles/gold/alchemist.jpg")} alt="" fallbackLabel="Alchemist" />
        </div>
      </section>

      <section className="landing__section">
        <h2>How a round works</h2>
        <ol className="steps">
          <li><strong>One player leads a role.</strong> They say they are the Alchemist, the Witch or whoever the card shows.</li>
          <li><strong>Everyone answers in turn.</strong> Holding that card, you either claim it or settle for the smaller favor. Without it, you skip.</li>
          <li><strong>The last claim wins.</strong> Only that player gets the full action, then leads the next round.</li>
        </ol>
        <p>The game ends after the set in which a fourth raven potion is taken. Most points from potions and vials wins.</p>
      </section>

      <section className="landing__section" id="online">
        <h2>Play online</h2>
        {online ? (
          <form className="panel" onSubmit={enter}>
            <label>Your name <input value={name} maxLength={16} required onChange={(e) => setName(e.target.value)} /></label>
            <label>Room code <input value={code} maxLength={6} placeholder="Leave empty to host" onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
            {!code && <label className="check"><input type="checkbox" checked={variant} onChange={(e) => setVariant(e.target.checked)} /> Ban roles each set (3 or 4 players)</label>}
            <button className="button" type="submit" disabled={busy}>{code ? "Join table" : "Create table"}</button>
            {error && <p role="alert" className="action-error">{error}</p>}
          </form>
        ) : (
          <p>Online tables are not set up on this copy yet. You can play on this device now.</p>
        )}
      </section>

      <footer className="landing__footer">A fan project for private play. Witch's Brew is designed by Andreas Pelikan.</footer>
    </main>
  );
}
