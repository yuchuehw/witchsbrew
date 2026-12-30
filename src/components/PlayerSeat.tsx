import { ravenCount, score, type PublicPlayer } from "../engine/index.ts";
import { ResourceStrip } from "./ResourceStrip";

export function PlayerSeat({ player, position, status, onViewPotions }: { player: PublicPlayer; position: "top" | "left" | "right"; status: string; onViewPotions: () => void }) {
  return (
    <section className={`player-seat player-seat--${position}`}>
      <div className="seat-avatar">{player.name.slice(0, 1).toUpperCase()}</div>
      <div className="seat-details">
        <div className="seat-heading">
          <strong>{player.name}</strong>
          <span className="seat-score">{score(player)} VP</span>
        </div>
        <ResourceStrip purse={player} compact />
        <div className="seat-meta">
          {player.handCount} role cards · {player.cards.length} potions · {ravenCount(player)} raven{status && ` · ${status}`}
        </div>
        <button className="link-button" onClick={onViewPotions}>View potions ({player.cards.length})</button>
      </div>
    </section>
  );
}
