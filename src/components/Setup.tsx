import { useState } from "react";

const DEFAULT_NAMES = ["Ash", "Mira", "Tobin", "Rowan", "Hazel"];

export function Setup({ onStart }: { onStart: (names: string[], variant: boolean) => void }) {
  const [count, setCount] = useState(4);
  const [names, setNames] = useState(DEFAULT_NAMES);
  const [variant, setVariant] = useState(false);

  return (
    <main className="centered">
      <form className="panel" onSubmit={(e) => {
        e.preventDefault();
        onStart(names.slice(0, count).map((n, i) => n.trim() || DEFAULT_NAMES[i]), variant && count < 5);
      }}>
        <h1>Set up a local table</h1>
        <label>Players
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {names.slice(0, count).map((name, i) => (
          <label key={i}>Seat {i + 1}
            <input value={name} maxLength={16} onChange={(e) => setNames(names.map((v, j) => (j === i ? e.target.value : v)))} />
          </label>
        ))}
        <label className="check">
          <input type="checkbox" checked={variant && count < 5} disabled={count === 5} onChange={(e) => setVariant(e.target.checked)} />
          Banned-roles variant (3–4 players)
        </label>
        <button className="button" type="submit">Start game</button>
        <a href="./">Back to the front page</a>
      </form>
    </main>
  );
}
