import { useCallback, useEffect, useState } from "react";
import {
  actingSeats, getCard, ravenCount, score, shelfStatus, ROLE_IDS,
  type Action, type CauldronCard, type PlayerView, type RoleId, type ShelfCard, type StackId,
} from "../engine/index.ts";
import { ASSETS, asset } from "../data/assets";
import { ROLES, SPELLS } from "../data/roles";
import { AssetImage } from "./AssetImage";
import { DecisionPanel } from "./DecisionPanel";
import { MarketPile } from "./MarketPile";
import { PlayerSeat } from "./PlayerSeat";
import { PotionViewer } from "./PotionViewer";
import { ResourceStrip } from "./ResourceStrip";
import { RoleCard } from "./RoleCard";
import { useZoom } from "./Zoom";

const STACKS: [StackId, string][] = [["copper", "Copper"], ["silver", "Silver"], ["iron", "Iron"], ["ingredient", "Ingredients"], ["gold", "Gold"]];

function pileProps(view: PlayerView, id: StackId) {
  const count = view.stacks[id].length;
  if (!count) return { count, detail: "Sold out" };
  const card = getCard(view.stacks[id][0]);
  const raven = card.raven ? ", raven" : "";
  if (id === "gold" || id === "ingredient") {
    const { onCard } = shelfStatus(view.stacks, view.deposits, id);
    const need = (card as ShelfCard).threshold;
    const { red, white, green } = view.deposits.ingredient;
    const colors = id === "ingredient" && onCard ? ` (${red}R ${white}W ${green}G)` : "";
    return { count, image: asset(card.image), detail: `${card.vp} VP, needs ${need}${raven}`, onCard: `${onCard} of ${need}${colors}` };
  }
  const cost = Object.entries((card as CauldronCard).cost).filter(([, v]) => v).map(([c, v]) => `${v} ${c}`).join(", ");
  return { count, image: asset(card.image), detail: `${card.vp} VP for ${cost}${raven}` };
}

function SpellCard({ title, text, src }: { title: string; text: string; src: string }) {
  const zoom = useZoom({ src, title, text, wide: true });
  return (
    <figure className="spell" tabIndex={0} {...zoom}>
      <AssetImage key={src} src={src} alt={`${title} spell book`} fallbackLabel={title} />
      <figcaption><strong>{title}</strong><span>{text}</span></figcaption>
    </figure>
  );
}

interface TableProps {
  view: PlayerView;
  onSend: (action: Action) => Promise<void>;
  /** Only given in god mode, which can look from any seat. */
  onSeat?: (seat: number) => void;
  /** Ends the local game for everyone. */
  onReset?: () => void;
  roomCode?: string;
}

export function Table({ view, onSend, onSeat, onReset, roomCode }: TableProps) {
  const { seat, players, phase } = view;
  const me = players[seat];
  const [picked, setPicked] = useState<RoleId[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [follow, setFollow] = useState(false);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<number | null>(null);

  const acting = actingSeats(phase, view.leader);
  const myTurn = acting.includes(seat);
  const nextSeat = acting[0];

  // Hot-seat mode: jump to whoever has to decide next.
  useEffect(() => {
    if (onSeat && follow && nextSeat !== undefined && !acting.includes(seat)) onSeat(nextSeat);
  }, [follow, nextSeat, seat, view.version, onSeat]);

  useEffect(() => { setPicked([]); setError(""); }, [seat, view.set, view.round, phase.type]);

  const [busy, setBusy] = useState(false);
  const send = useCallback((action: Action) => {
    setError("");
    setBusy(true);
    onSend(action).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  }, [onSend]);

  const selecting = phase.type === "select" && !view.selection;
  const hand: RoleId[] = phase.type === "select" ? view.selection ?? [...ROLE_IDS] : view.hand;

  const clickRole = (id: RoleId) => {
    if (selecting) {
      if (view.banned.includes(id)) return;
      setPicked((p) => (p.includes(id) ? p.filter((r) => r !== id) : p.length < 5 ? [...p, id] : p));
    } else {
      setPicked((p) => (p[0] === id ? [] : [id]));
    }
  };

  // Opponents in clockwise order: left side, across the top, right side.
  const opponents = Array.from({ length: players.length - 1 }, (_, i) => (seat + 1 + i) % players.length);
  const tops = opponents.slice(1, -1);
  const seats = opponents.map((i, k) => ({
    i,
    position: k === 0 ? "left" as const : k === opponents.length - 1 ? "right" as const : "top" as const,
    offset: tops.length > 1 && tops.includes(i) ? (tops.indexOf(i) === 0 ? "30%" : "70%") : undefined,
  }));

  const phaseText = {
    select: "Choosing roles", lead: "Leading a card", respond: "Claim or favor", favor: "Taking a favor",
    action: "Using the full action", lose: "Paying the Begging Monk", contribute: "Filling the shelf", gameOver: "Game over",
  }[phase.type];
  const waitingOn = acting.length === 1 ? players[acting[0]].name : "";
  const ravens = players.reduce((n, p) => n + ravenCount(p), 0);

  return (
    <main className="game-shell">
      <header className="topbar">
        <a className="brand" href="./">Witch's Brew</a>
        <div className="status" aria-live="polite">
          <strong>{phase.type === "gameOver" ? "Game over" : myTurn ? "Your turn" : waitingOn ? `${waitingOn}'s turn` : "Waiting for picks"}</strong>
          <span>{phaseText}, set {view.set}, round {view.round}</span>
        </div>
        {onSeat && (
          <div className="seat-switch" aria-label="View as">
            {players.map((p, i) => (
              <button key={i} className={`${i === seat ? "active" : ""} ${acting.includes(i) ? "acting" : ""}`}
                onClick={() => onSeat(i)} title={`View as ${p.name}`}>{p.name}</button>
            ))}
            <label title="Switch view to whoever must act"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> follow turn</label>
          </div>
        )}
        <div className="top-actions">
          {roomCode && <span className="room-code">Room {roomCode}</span>}
          <button className="button button--quiet" onClick={() => setShowLog((v) => !v)} aria-expanded={showLog}>Log</button>
          {onReset && <button className="button button--quiet" onClick={onReset}>End game</button>}
        </div>
      </header>

      <div className="table-stage">
        {seats.map(({ i, position, offset }) => (
          <div key={i} className={`opponent-hover-zone opponent-hover-zone--${position}`} style={offset ? { left: offset } : undefined}>
            <span className={`hover-hint ${acting.includes(i) ? "hover-hint--turn" : ""}`}>{players[i].name}</span>
            <div className={`opponent opponent--${position}`}>
              <PlayerSeat player={players[i]} position={position} status={view.leader === i ? "leader" : ""} onViewPotions={() => setViewing(i)} />
            </div>
          </div>
        ))}

        <section className="public-market" aria-label="Public market">
          <div className="market-row">
            {STACKS.map(([id, title]) => <MarketPile key={id} title={title} {...pileProps(view, id)} />)}
          </div>
          <div className="spell-market">
            <SpellCard title={view.spell.toUpperCase()} text={SPELLS[view.spell].text} src={SPELLS[view.spell].image} />
            <figure className="spell spell--back">
              <AssetImage src={ASSETS.backs.spell} alt="Spell book deck" fallbackLabel="Spell books" />
              <figcaption><strong>{view.spellCount - 1} more books</strong><span>Ravens taken: {ravens} of 4</span></figcaption>
            </figure>
          </div>
        </section>

        {view.trick && (
          <aside className="trick" aria-live="polite">
            <strong>{ROLES[view.trick.role].name}</strong>
            {view.trick.plays.map((p) => <span key={p.seat} className={`trick__${p.kind}`}>{players[p.seat].name}: {p.kind}</span>)}
          </aside>
        )}

        {showLog && (
          <aside className="game-log">
            <div className="game-log__heading"><strong>Game log</strong><button onClick={() => setShowLog(false)} aria-label="Close log">×</button></div>
            <ol>{view.log.slice(-40).reverse().map((line, i) => <li key={view.log.length - i}>{line}</li>)}</ol>
          </aside>
        )}
      </div>

      <footer className={`player-dock ${selecting ? "player-dock--select" : ""}`} tabIndex={0} aria-label="Your player area">
        <div className={`dock-hint ${myTurn ? "dock-hint--turn" : ""}`}>{myTurn ? `Your turn, ${me.name}. Open your cards here.` : `${me.name}'s cards`}</div>
        <section className="local-player">
          <div className="local-player__heading">
            <div className="local-avatar">{me.name.slice(0, 1).toUpperCase()}</div>
            <strong>{me.name}</strong>
          </div>
          <ResourceStrip purse={me} />
          <div className="collection-row"><span>{me.cards.length} potions · {ravenCount(me)} raven</span><b>{score(me)} VP</b></div>
          <button className="link-button" onClick={() => setViewing(seat)}>View my potions</button>
        </section>

        <section className="hand-area" aria-label="Your role cards">
          <div className="hand-heading"><span>{selecting ? "Pick 5 roles for this set" : "Your role cards"}</span><span>{selecting ? `${picked.length} of 5` : `${hand.length} cards`}</span></div>
          <div className={`role-hand ${selecting ? "role-hand--pick" : ""}`}>
            {hand.map((id) => (
              <RoleCard key={id} role={ROLES[id]} selected={picked.includes(id)} dimmed={view.banned.includes(id)} onSelect={() => clickRole(id)} />
            ))}
          </div>
        </section>

        <aside className="action-area">
          <fieldset disabled={busy}><DecisionPanel view={view} picked={picked} onSend={send} /></fieldset>
          {error && <p role="alert" className="action-error">{error}</p>}
        </aside>
      </footer>

      {viewing !== null && <PotionViewer player={players[viewing]} onClose={() => setViewing(null)} />}
    </main>
  );
}
