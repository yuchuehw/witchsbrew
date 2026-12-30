import type { Role } from "../data/roles";
import { AssetImage } from "./AssetImage";
import { useZoom } from "./Zoom";

export function RoleCard({ role, selected, dimmed, onSelect }: { role: Role; selected: boolean; dimmed?: boolean; onSelect: () => void }) {
  const text = `Full: ${role.action} Favor: ${role.favor}`;
  const zoom = useZoom({ src: role.image, title: role.name, text });
  return (
    <button
      className={`role-card ${selected ? "role-card--selected" : ""} ${dimmed ? "role-card--dimmed" : ""}`}
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${role.name}. ${text}${dimmed ? " Banned this set." : ""}`}
      {...zoom}
    >
      <AssetImage src={role.image} alt="" fallbackLabel={role.group} className="role-card__art" />
      <span className="role-card__name">{role.name}</span>
    </button>
  );
}
