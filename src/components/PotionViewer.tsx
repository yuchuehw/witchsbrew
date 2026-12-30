import { useEffect } from "react";
import { getCard, score, type PublicPlayer } from "../engine/index.ts";
import { asset } from "../data/assets";
import { AssetImage } from "./AssetImage";

export function PotionViewer({ player, onClose }: { player: PublicPlayer; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal" onClick={onClose}>
      <div className="modal__panel" role="dialog" aria-modal="true" aria-label={`${player.name}'s potions`} onClick={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <strong>{player.name}'s potions · {score(player)} VP ({player.vials} from vials)</strong>
          <button className="link-button" onClick={onClose}>Close</button>
        </div>
        {!player.cards.length && <p>No potions yet.</p>}
        <div className="potion-grid">
          {player.cards.map((id) => {
            const card = getCard(id);
            const label = `${card.stack} · ${card.vp} VP${card.raven ? " · raven" : ""}`;
            return <figure key={id}><AssetImage src={asset(card.image)} alt={label} fallbackLabel={card.stack.toUpperCase()} />{label}</figure>;
          })}
        </div>
      </div>
    </div>
  );
}
