import { useCallback, useState, useSyncExternalStore } from "react";
import type { Action } from "../engine/index.ts";
import { localClient as client } from "../client/localClient.ts";
import { Setup } from "../components/Setup";
import { Table } from "../components/Table";

/** `locked` is a seat index for a player's own tab, or null for god mode. */
export function LocalGame({ locked }: { locked: number | null }) {
  const [chosen, setChosen] = useState(0);
  const wanted = locked ?? chosen;
  const view = useSyncExternalStore(client.subscribe, () => client.getView(wanted) ?? (locked === null ? client.getView(0) : null));
  const seat = view?.seat ?? wanted;
  const send = useCallback((action: Action) => client.send(seat, action), [seat]);

  if (!view) {
    if (locked === null) return <Setup onStart={(names, variant) => void client.newGame({ names, variant })} />;
    return (
      <main className="centered">
        <div className="panel">
          <h1>Seat {locked + 1} is waiting</h1>
          <p>Start a game with at least {Math.max(3, locked + 1)} players in <a href="?play=local" target="_blank" rel="noreferrer">the host tab</a>. This page updates by itself.</p>
        </div>
      </main>
    );
  }
  return <Table view={view} onSend={send}
    onSeat={locked === null ? setChosen : undefined}
    onReset={locked === null ? () => { if (window.confirm("End this game for every tab?")) void client.leaveGame(); } : undefined} />;
}
