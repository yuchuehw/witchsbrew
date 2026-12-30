/** What one player is allowed to see. This is the only thing a client should receive. */
import type { GameState, Phase, PlayerState, RoleId, SpellId } from "./types.ts";

export type PublicPlayer = Omit<PlayerState, "hand"> & { handCount: number };
export type PublicPhase = Exclude<Phase, { type: "select" }> | { type: "select"; submitted: boolean[] };

export interface PlayerView
  extends Pick<GameState, "version" | "variant" | "stacks" | "deposits" | "leader" | "set" | "round" | "trick" | "banned" | "log"> {
  seat: number;
  players: PublicPlayer[];
  hand: RoleId[];
  /** Own submitted picks while others are still choosing. */
  selection: RoleId[] | null;
  spell: SpellId;
  spellCount: number;
  phase: PublicPhase;
}

export function viewFor(s: GameState, seat: number): PlayerView {
  const { version, variant, stacks, deposits, leader, set, round, trick, banned, log, phase } = s;
  return structuredClone({
    version, variant, stacks, deposits, leader, set, round, trick, banned, log, seat,
    players: s.players.map(({ hand, ...p }) => ({ ...p, handCount: hand.length })),
    hand: s.players[seat].hand,
    selection: phase.type === "select" ? phase.submitted[seat] : null,
    spell: s.spellDeck[0],
    spellCount: s.spellDeck.length,
    phase: phase.type === "select" ? { type: "select" as const, submitted: phase.submitted.map(Boolean) } : phase,
  });
}
