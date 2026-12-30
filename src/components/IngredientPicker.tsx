import { COLORS, total, type Counts } from "../engine/index.ts";

interface Props {
  value: Counts;
  onChange: (value: Counts) => void;
  /** Most that can be picked altogether. */
  max: number;
  /** Per-colour limit: what the player holds. Omit when gaining from the supply. */
  have?: Counts;
}

export function IngredientPicker({ value, onChange, max, have }: Props) {
  const full = total(value) >= max;
  return (
    <div className="picker">
      {COLORS.map((c) => (
        <div className="picker__row" key={c}>
          <span>{c}{have && <small> (you have {have[c]})</small>}</span>
          <button aria-label={`less ${c}`} disabled={!value[c]} onClick={() => onChange({ ...value, [c]: value[c] - 1 })}>−</button>
          <b>{value[c]}</b>
          <button aria-label={`more ${c}`} disabled={full || (!!have && value[c] >= have[c])} onClick={() => onChange({ ...value, [c]: value[c] + 1 })}>+</button>
        </div>
      ))}
    </div>
  );
}
