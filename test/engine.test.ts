import { describe, expect, it } from "vitest";
import {
  actingSeats, applyAction, CARDS, combos, createGame, effectOptions, getCard, ROLE_IDS, ravenCount, isFreeGain, shelfStatus, total, viewFor, ZERO,
  type Action, type GameState, type RoleId,
} from "../src/engine/index.ts";

const names = ["A", "B", "C"];

/** A game where seat 0 leads and each seat holds the given roles. */
function rig(hands: RoleId[][], edit?: (s: GameState) => void): GameState {
  const s = createGame({ names: hands.map((_, i) => "ABCDE"[i]), seed: 1 });
  s.leader = 0;
  s.phase = { type: "lead" };
  hands.forEach((h, i) => { s.players[i].hand = [...h]; });
  edit?.(s);
  return s;
}
const run = (s: GameState, ...steps: [number, Action][]) => steps.reduce((acc, [seat, a]) => applyAction(acc, seat, a), s);
const lead = (role: RoleId): Action => ({ type: "lead", role });
const claim: Action = { type: "respond", choice: "claim" };
const favor: Action = { type: "respond", choice: "favor" };
const pass: Action = { type: "respond", choice: "pass" };
const use: Action = { type: "effect", params: { use: true } };

describe("setup", () => {
  it("deals starting resources and sorts stacks by VP", () => {
    const s = createGame({ names, seed: 7 });
    expect(s.players[0]).toMatchObject({ gold: 2, vials: 0, ingredients: { red: 1, white: 1, green: 1 } });
    for (const [id, stack] of Object.entries(s.stacks)) {
      expect(stack).toHaveLength(id === "gold" || id === "ingredient" ? 5 : 7);
      const vps = stack.map((c) => getCard(c).vp);
      expect(vps).toEqual([...vps].sort((a, b) => a - b));
    }
  });
  it("is deterministic for a seed", () => {
    expect(createGame({ names, seed: 9 })).toEqual(createGame({ names, seed: 9 }));
  });
  it("requires exactly five different roles", () => {
    const s = createGame({ names, seed: 1 });
    expect(() => applyAction(s, 0, { type: "select", roles: ROLE_IDS.slice(0, 4) })).toThrow();
    expect(() => applyAction(s, 0, { type: "select", roles: Array(5).fill("witch") })).toThrow();
  });
  it("bans roles in the variant", () => {
    const s = createGame({ names, seed: 1, variant: true });
    expect(s.banned).toHaveLength(2);
    expect(() => applyAction(s, 0, { type: "select", roles: [s.banned[0], ...ROLE_IDS.filter((r) => !s.banned.includes(r)).slice(0, 4)] })).toThrow();
  });
});

describe("claim and favor", () => {
  it("gives only the last claimant the full action, favors at once", () => {
    let s = rig([["wolfKeeper", "witch"], ["wolfKeeper"], ["wolfKeeper"]]);
    s = run(s, [0, lead("wolfKeeper")], [1, favor], [1, use]);
    expect(s.players[1].ingredients.red).toBe(2);
    s = run(s, [2, claim], [2, use]);
    expect(s.players.map((p) => p.ingredients.red)).toEqual([1, 2, 4]);
    // Seat 2 won but has no cards left, so the lead moves clockwise to seat 0.
    expect(s.leader).toBe(0);
  });
  it("makes players without the role pass themselves", () => {
    let s = run(rig([["wolfKeeper"], ["witch"], []]), [0, lead("wolfKeeper")]);
    expect(s.phase).toMatchObject({ type: "respond", turn: 1 });
    expect(() => applyAction(s, 1, claim)).toThrow();
    s = run(s, [1, pass]);
    expect(s.phase).toMatchObject({ type: "respond", turn: 2 });
    s = run(s, [2, pass]);
    expect(s.phase).toMatchObject({ type: "action", claimant: 0 });
  });
  it("does not let a holder pass, or a free gain be declined", () => {
    const s = run(rig([["wolfKeeper"], ["wolfKeeper"], []]), [0, lead("wolfKeeper")]);
    expect(() => applyAction(s, 1, pass)).toThrow();
    const f = run(s, [1, favor]);
    expect(() => applyAction(f, 1, { type: "effect", params: { use: false } })).toThrow();
  });
  it("rejects acting out of turn and cards not held", () => {
    const s = rig([["wolfKeeper"], ["wolfKeeper"], ["witch"]]);
    expect(() => applyAction(s, 1, lead("wolfKeeper"))).toThrow();
    expect(() => applyAction(s, 0, lead("witch"))).toThrow();
  });
});

describe("cauldrons and spells", () => {
  it("charges cost plus 2 gold on a favor and allows the vial bonus", () => {
    let s = rig([["wizard", "witch"], ["wizard"], []], (g) => { g.players[1].ingredients = { red: 5, white: 5, green: 0 }; });
    const card = s.stacks.copper[0];
    s = run(s, [0, lead("wizard")], [1, favor], [1, { type: "effect", params: { use: true, extra: "red" } }]);
    expect(s.players[1]).toMatchObject({ gold: 0, vials: 1, cards: [card] });
  });
  it("lets MAGUS pay in any colors, without a vial", () => {
    let s = rig([["warlock"], [], []], (g) => { g.spellDeck = ["magus", "copia"]; g.players[0].ingredients = { red: 0, white: 0, green: 3 }; });
    s = run(s, [0, lead("warlock")], [1, pass], [2, pass]);
    s = run(s, [0, { type: "effect", params: { use: true, colors: { red: 0, white: 0, green: 1 } } }]);
    expect(s.players[0]).toMatchObject({ vials: 0, ingredients: { green: 2 } });
    expect(s.players[0].cards).toHaveLength(1);
  });
});

describe("potion shelves", () => {
  it("Cutpurse takes a third, one less from favor players, and keeps tokens until the threshold", () => {
    let s = rig([["cutpurse", "witch"], ["cutpurse"], ["witch"]], (g) => {
      g.players[1].gold = 6; g.players[2].gold = 2; g.players[0].gold = 0;
    });
    s = run(s, [0, lead("cutpurse")], [1, favor], [2, pass], [0, use]);
    expect(s.phase).toMatchObject({ type: "contribute", collected: [{ seat: 1, gold: 1 }, { seat: 2, gold: 0 }] });
    s = run(s, [0, { type: "contribute", gold: 0, colors: ZERO }]);
    expect(s.players[1].gold).toBe(5);
    expect(s.deposits.gold).toBe(1);
    expect(s.players[0].cards).toHaveLength(0);
  });
  it("Begging Monk lets victims choose colors, then awards the card", () => {
    let s = rig([["beggingMonk", "witch"], ["witch"], ["witch"]], (g) => {
      g.players[0].ingredients = { red: 3, white: 0, green: 0 };
      g.players[1].ingredients = { red: 2, white: 2, green: 0 };
      g.players[2].ingredients = { red: 8, white: 0, green: 0 };
    });
    s = run(s, [0, lead("beggingMonk")], [1, pass], [2, pass], [0, use], [1, { type: "lose", colors: { red: 0, white: 1, green: 0 } }]);
    expect(s.phase.type).toBe("contribute");
    // 1 white + 2 red already meets the threshold of 3, so nothing more may be added.
    expect(() => applyAction(s, 0, { type: "contribute", gold: 0, colors: { red: 1, white: 0, green: 0 } })).toThrow();
    s = run(s, [0, { type: "contribute", gold: 0, colors: ZERO }]);
    expect(s.players[0].cards).toHaveLength(1);
    expect(total(s.deposits.ingredient)).toBe(0);
  });
});

describe("community pile", () => {
  it("keeps short payments for the next Cutpurse and never takes more than needed", () => {
    let s = rig([["cutpurse", "witch"], ["cutpurse"], ["witch"]], (g) => { g.players.forEach((p) => { p.gold = 3; }); g.players[0].gold = 0; });
    s = run(s, [0, lead("cutpurse")], [1, claim], [2, pass], [1, use]);
    expect(shelfStatus(s.stacks, s.deposits, "gold")).toMatchObject({ onCard: 1, short: 2 });
    expect(() => applyAction(s, 1, { type: "contribute", gold: 3, colors: ZERO })).toThrow();
    const left = run(s, [1, { type: "contribute", gold: 0, colors: ZERO }]);
    expect(left.deposits.gold).toBe(1);
    const taken = run(s, [1, { type: "contribute", gold: 2, colors: ZERO }]);
    expect(taken.players[1].cards).toHaveLength(1);
    expect(taken.deposits.gold).toBe(0);
  });
});

describe("hidden information", () => {
  it("never exposes the seed, other hands, other picks or spell order", () => {
    let s = createGame({ names, seed: 3 });
    s = applyAction(s, 1, { type: "select", roles: ROLE_IDS.slice(0, 5) });
    const json = JSON.stringify(viewFor(s, 0));
    for (const key of ["rng", "spellDeck", "variantDeck"]) expect(json).not.toContain(`"${key}"`);
    expect(json).not.toContain("wolfKeeper");
  });
});

/** Random legal move for whoever must act. */
function randomMove(s: GameState, rand: (n: number) => number): [number, Action] {
  const pick = <T,>(a: T[]) => a[rand(a.length)];
  const seat = pick(actingSeats(s.phase, s.leader));
  const me = s.players[seat];
  const p = s.phase;
  switch (p.type) {
    case "select": {
      const pool = ROLE_IDS.filter((r) => !s.banned.includes(r));
      return [seat, { type: "select", roles: Array.from({ length: 5 }, () => pool.splice(rand(pool.length), 1)[0]) }];
    }
    case "lead": return [seat, lead(pick(me.hand))];
    case "respond": return [seat, !me.hand.includes(p.role) ? pass : rand(2) ? claim : favor];
    case "favor":
    case "action": {
      const options = effectOptions({ stacks: s.stacks, spell: s.spellDeck[0] }, me, p.role, p.type === "favor" ? "favor" : "full");
      const decline = !options.length || (!isFreeGain(p.role, p.type === "favor" ? "favor" : "full") && !rand(8));
      return [seat, { type: "effect", params: decline ? { use: false } : pick(options) }];
    }
    case "lose": return [seat, { type: "lose", colors: pick(combos(p.queue[0].amount, me.ingredients)) }];
    case "contribute": {
      let left = shelfStatus(s.stacks, s.deposits, p.role === "cutpurse" ? "gold" : "ingredient").short;
      const take = (have: number) => { const n = rand(Math.min(have, left) + 1); left -= n; return n; };
      return [seat, p.role === "cutpurse"
        ? { type: "contribute", gold: take(me.gold), colors: ZERO }
        : { type: "contribute", gold: 0, colors: { red: take(me.ingredients.red), white: take(me.ingredients.white), green: take(me.ingredients.green) } }];
    }
    default: throw new Error("game is over");
  }
}

describe("random full games", () => {
  it("always finish and never break invariants", () => {
    let finished = 0;
    for (let game = 0; game < 300; game++) {
      let x = game + 1;
      const rand = (n: number) => { x = (x * 48271) % 2147483647; return x % n; };
      const count = 3 + (game % 3);
      let s = createGame({ names: ["A", "B", "C", "D", "E"].slice(0, count), seed: game, variant: count < 5 && game % 2 === 0 });
      for (let step = 0; step < 20000 && s.phase.type !== "gameOver"; step++) {
        const [seat, action] = randomMove(s, rand);
        s = applyAction(s, seat, action);
        for (const p of s.players) expect(Math.min(p.gold, p.vials, ...Object.values(p.ingredients))).toBeGreaterThanOrEqual(0);
        const owned = [...Object.values(s.stacks).flat(), ...s.players.flatMap((p) => p.cards)];
        expect(new Set(owned).size).toBe(CARDS.length);
      }
      if (s.phase.type === "gameOver") {
        finished++;
        expect(s.players.reduce((n, p) => n + ravenCount(p), 0)).toBeGreaterThanOrEqual(4);
      }
    }
    expect(finished).toBe(300);
  }, 120000);
});
