import type { Purse } from "../engine/index.ts";
import { ASSETS } from "../data/assets";
import { AssetImage } from "./AssetImage";

export function ResourceStrip({ purse, compact = false }: { purse: Purse; compact?: boolean }) {
  const items = [
    ["Gold", ASSETS.tokens.gold, purse.gold],
    ["Red ingredient", ASSETS.tokens.red, purse.ingredients.red],
    ["Green ingredient", ASSETS.tokens.green, purse.ingredients.green],
    ["White ingredient", ASSETS.tokens.white, purse.ingredients.white],
    ["Potion vials", ASSETS.tokens.vial, purse.vials],
  ] as const;
  return (
    <div className={`resource-strip ${compact ? "resource-strip--compact" : ""}`}>
      {items.map(([label, image, value]) => (
        <div className="resource" key={label} title={label}>
          <AssetImage src={image} alt={label} fallbackLabel={label.slice(0, 1)} />
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
