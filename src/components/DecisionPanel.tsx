import { useState } from "react";
import {
  actingSeats, BUYS, COLORS, effectOptions, GAIN, isFreeGain, score, shelfStatus, total, ZERO,
  type Action, type Color, type Counts, type EffectParams, type PlayerView, type PublicPhase, type RoleId,
} from "../engine/index.ts";
import { ROLES, SPELLS } from "../data/roles";
import { IngredientPicker } from "./IngredientPicker";

const colorText = (c: Counts) => COLORS.filter((k) => c[k]).map((k) => `${c[k]} ${k}`).join(", ") || "nothing";

interface Props {
  view: PlayerView;
  picked: RoleId[];
  onSend: (action: Action) => void;
}

export function DecisionPanel({ view, picked, onSend }: Props) {
  const { phase, seat, players } = view;
  const me = players[seat];
  const acting = actingSeats(phase, view.leader);
  const chosen = picked[0];

  if (phase.type === "gameOver") {
    return <>
      <strong>{phase.winners.map((i) => players[i].name).join(" & ")} won</strong>
      {players.map((p, i) => <p key={i}>{p.name}: {score(p)} VP</p>)}
    </>;
  }
  if (!acting.includes(seat)) {
    return <>
      <strong>Waiting</strong>
      <p>{acting.map((i) => players[i].name).join(", ")} {acting.length > 1 ? "are" : "is"} deciding.</p>
    </>;
  }

  if (phase.type === "select") {
    return <>
      <strong>Choose 5 roles</strong>
      <p>{picked.length} of 5 picked. Others cannot see your picks.</p>
      <button className="confirm-button" disabled={picked.length !== 5} onClick={() => onSend({ type: "select", roles: picked })}>Lock in roles</button>
    </>;
  }
  if (phase.type === "lead") {
    return <>
      <strong>Your lead</strong>
      {chosen ? <p>{ROLES[chosen].action}</p> : <p>Select a card from your hand.</p>}
      <button className="confirm-button" disabled={!chosen} onClick={() => onSend({ type: "lead", role: chosen })}>
        {chosen ? `Lead the ${ROLES[chosen].name}` : "Lead"}
      </button>
    </>;
  }
  if (phase.type === "respond") {
    const role = ROLES[phase.role];
    if (!view.hand.includes(phase.role)) {
      return <>
        <strong>{role.name} was led</strong>
        <p>You do not have this card.</p>
        <button className="confirm-button" onClick={() => onSend({ type: "respond", choice: "pass" })}>Skip</button>
      </>;
    }
    return <>
      <strong>{role.name}: claim or favor?</strong>
      <p>Claim: {role.action} (only if nobody claims after you)</p>
      <button className="confirm-button" onClick={() => onSend({ type: "respond", choice: "claim" })}>Claim</button>
      <p>Favor: {role.favor}</p>
      <button className="confirm-button" onClick={() => onSend({ type: "respond", choice: "favor" })}>Take favor</button>
    </>;
  }
  // Keyed by version so picker selections reset after every move.
  if (phase.type === "favor" || phase.type === "action") return <Effect key={view.version} view={view} phase={phase} onSend={onSend} />;
  if (phase.type === "lose") return <Lose key={view.version} view={view} amount={phase.queue[0].amount} onSend={onSend} />;
  return <Contribute key={view.version} view={view} phase={phase} onSend={onSend} />;
}

function Effect({ view, phase, onSend }: { view: PlayerView; phase: Extract<PublicPhase, { type: "favor" | "action" }>; onSend: (a: Action) => void }) {
  const me = view.players[view.seat];
  const mode = phase.type === "favor" ? "favor" : "full";
  const full = mode === "full";
  const role = ROLES[phase.role];
  const options = effectOptions({ stacks: view.stacks, spell: view.spell }, me, phase.role, mode);
  const casting = phase.role === "warlock" && full;
  const [colors, setColors] = useState<Counts>({ ...ZERO });
  const [extra, setExtra] = useState<Color | undefined>();

  const send = (params: EffectParams) => onSend({ type: "effect", params });
  const button = (label: string, params: EffectParams, disabled = false) => (
    <button className="confirm-button" key={label} disabled={disabled} onClick={() => send(params)}>{label}</button>
  );

  let controls;
  if (!options.length) {
    controls = <p>You cannot use this right now.</p>;
  } else if (GAIN[phase.role]) {
    controls = button(`Take ${full ? 3 : 1} ${GAIN[phase.role]}`, options[0]);
  } else if (BUYS[phase.role]) {
    const extras = options.flatMap((o) => (o.extra ? [o.extra] : []));
    controls = <>
      {extras.length > 0 && (
        <div className="vial-choice" role="radiogroup" aria-label="Trade one more ingredient for a vial">
          <span>Trade 1 more for a vial:</span>
          {[undefined, ...extras].map((c) => (
            <label key={c ?? "none"}><input type="radio" checked={extra === c} onChange={() => setExtra(c)} /> {c ?? "no"}</label>
          ))}
        </div>
      )}
      {button(full ? "Buy cauldron" : "Buy cauldron (+2 gold)", extra ? { use: true, extra } : { use: true })}
    </>;
  } else if (options[0].colors) {
    // Assistant, COPIA and the any-colour purchase spells.
    const need = total(options[0].colors);
    const paying = casting && view.spell !== "copia";
    controls = need === 1
      ? options.map((o) => button(`${paying ? "Pay" : "Take"} ${colorText(o.colors!)}`, o))
      : <>
        <p>{paying ? "Pay" : "Take"} {need}: {total(colors)} chosen.</p>
        <IngredientPicker value={colors} onChange={setColors} max={need} have={paying ? me.ingredients : undefined} />
        {button(paying ? "Buy cauldron" : "Take ingredients", { use: true, colors }, total(colors) !== need)}
      </>;
  } else if (phase.role === "alchemist") {
    controls = options.map((o) => button(`${o.color} → ${full ? 5 : 2} gold`, o));
  } else if (phase.role === "fortuneTeller") {
    controls = button(`1 gold → ${full ? 2 : 1} vial(s)`, options[0]);
  } else if (phase.role === "warlock") {
    controls = !full ? button("Take 1 gold", options[0])
      : options.map((o) => button(o.stack ? `Buy top ${o.stack}` : `Cast ${view.spell.toUpperCase()}`, o));
  } else {
    controls = button(phase.role === "cutpurse" ? "Steal gold" : "Beg for ingredients", options[0]);
  }

  return <>
    <strong>{role.name}{full ? "" : " favor"}</strong>
    <p>{casting ? `${view.spell.toUpperCase()}: ${SPELLS[view.spell].text}` : full ? role.action : role.favor}</p>
    <div className="option-list">
      {controls}
      {(!options.length || !isFreeGain(phase.role, mode)) && <button className="option-skip" onClick={() => send({ use: false })}>Skip</button>}
    </div>
  </>;
}

function Lose({ view, amount, onSend }: { view: PlayerView; amount: number; onSend: (a: Action) => void }) {
  const [colors, setColors] = useState<Counts>({ ...ZERO });
  return <>
    <strong>Give up {amount} ingredient{amount > 1 ? "s" : ""}</strong>
    <p>You choose the colors: {total(colors)} of {amount} chosen.</p>
    <IngredientPicker value={colors} onChange={setColors} max={amount} have={view.players[view.seat].ingredients} />
    <button className="confirm-button" disabled={total(colors) !== amount} onClick={() => onSend({ type: "lose", colors })}>Give these</button>
  </>;
}

function Contribute({ view, phase, onSend }: { view: PlayerView; phase: Extract<PublicPhase, { type: "contribute" }>; onSend: (a: Action) => void }) {
  const me = view.players[view.seat];
  const isGold = phase.role === "cutpurse";
  const { card, onCard, short } = shelfStatus(view.stacks, view.deposits, isGold ? "gold" : "ingredient");
  const [gold, setGold] = useState(0);
  const [colors, setColors] = useState<Counts>({ ...ZERO });
  const adding = isGold ? gold : total(colors);
  const canAdd = short > 0 && (isGold ? me.gold : total(me.ingredients)) > 0;
  const paid = phase.collected.filter((p) => p.gold || total(p.colors));

  return <>
    <strong>Collected</strong>
    <ul className="collected">
      {paid.map((p) => <li key={p.seat}>{view.players[p.seat].name}: {isGold ? `${p.gold} gold` : colorText(p.colors)}</li>)}
      {!paid.length && <li>Nobody paid anything.</li>}
    </ul>
    <p>On the card: {isGold ? `${onCard} gold` : colorText(view.deposits.ingredient)}. That is {onCard} of the {card?.threshold} needed for {card?.vp} VP.</p>
    {canAdd && (isGold
      ? <div className="picker"><div className="picker__row">
        <span>Gold <small>(you have {me.gold})</small></span>
        <button aria-label="less gold" disabled={!gold} onClick={() => setGold(gold - 1)}>−</button>
        <b>{gold}</b>
        <button aria-label="more gold" disabled={gold >= Math.min(me.gold, short)} onClick={() => setGold(gold + 1)}>+</button>
      </div></div>
      : <IngredientPicker value={colors} onChange={setColors} max={short} have={me.ingredients} />)}
    <button className="confirm-button" onClick={() => onSend({ type: "contribute", gold: isGold ? gold : 0, colors: isGold ? { ...ZERO } : colors })}>
      {adding >= short
        ? (adding ? `Add ${adding} and take the card` : "Take the card")
        : (adding ? `Add ${adding}; it stays on the card` : "Leave it on the card")}
    </button>
  </>;
}
