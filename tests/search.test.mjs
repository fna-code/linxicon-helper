// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Engine } from "../docs/search.js";

const read = (path) => readFileSync(new URL(`../docs/data/${path}`, import.meta.url));
const words = JSON.parse(read("words.json"));
const bytes = read("graph.bin");
const engine = new Engine(words, new Uint16Array(new Uint8Array(bytes).buffer));
const link = (a, b) => engine.link(engine.index.get(a), engine.index.get(b));

test("matches scores read from a real Linxicon game", () => {
  const game = [
    ["realize", "acknowledge", 48.8], ["acknowledge", "notice", 100],
    ["notice", "attention", 60], ["curiosity", "excitement", 45.8],
    ["excitement", "passion", 54.3], ["passion", "desire", 60],
    ["desire", "hunger", 60], ["hunger", "food", 44.7], ["food", "bread", 42.2],
  ];
  for (const [a, b, expected] of game) {
    assert.equal(Math.round(link(a, b).score * 1000) / 10, expected, `${a}-${b}`);
  }
});

test("agrees with other links and gaps on that game's board", () => {
  for (const [a, b] of [["fruit", "pay"], ["enjoy", "passion"], ["figure", "motives"], ["caterer", "food"]]) {
    assert.ok(link(a, b), `${a}-${b} should link`);
  }
  const board = "fruit pay realize acknowledge discover notice learn attention concentration curiosity excitement boredom enjoyment enjoy passion dedication admiration motives figure desire ambition greed thirst hunger starvation bread food caterer aim goal target".split(" ");
  for (const alone of ["denial", "awareness", "enlightenment"]) {
    for (const other of board) assert.equal(link(alone, other), null, `${alone}-${other}`);
  }
});

test("links exactly the words the game links, across two words' full score lists", () => {
  // attention-curiosity (40.7) is left out: the game's topic rule for it is unknown.
  const lists = {
    attention: {
      notice: 60, concentration: 60, admiration: 36.3, awareness: 34.5, dedication:
      26.7, pay: 25.9, excitement: 22.1, passion: 19, realize: 15.7, desire: 15.2,
      learn: 14.6, enjoyment: 14.3, motives: 13.7, thirst: 12.9, hunger: 12.5,
      acknowledge: 10.7, enlightenment: 9.2, greed: 8.3, aim: 8, ambition: 7.9, target:
      7.7, food: 6.4, starvation: 6.2, figure: 3.7, boredom: 3.3, discover: 3.2, enjoy:
      3, goal: 2.8, caterer: 2.2,
    },
    curiosity: {
      excitement: 45.8, passion: 38.5, desire: 37.9, motives: 37, admiration: 36.5,
      ambition: 35, boredom: 32.7, thirst: 31.6, enjoyment: 30.8, greed: 30.2, discover:
      25.7, hunger: 25.6, awareness: 24.6, enlightenment: 20.2, dedication: 14.5, learn:
      12.2, concentration: 11, starvation: 9.7, notice: 9, enjoy: 7.4, goal: 7.1,
      realize: 4.2, food: 3.1, pay: 1.8, denial: 1, figure: 0.7, aim: 0.5, target: 0.2,
    },
  };
  for (const [a, scores] of Object.entries(lists)) {
    for (const [b, expected] of Object.entries(scores)) {
      const found = link(a, b);
      if (expected < 39.95) assert.equal(found, null, `${a}-${b} should not link`);
      else assert.equal(Math.round(found.score * 1000) / 10, expected, `${a}-${b}`);
    }
  }
});

test("links are the same in both directions and above the cutoff", () => {
  for (let a = 0; a < words.length; a += 97) {
    for (let e = engine.start[a]; e < engine.start[a + 1]; e++) {
      const b = engine.ids[e];
      assert.notEqual(a, b);
      const there = engine.describe(engine.scores[e]);
      assert.deepEqual(engine.link(b, a), there);
      assert.ok(there.score >= 0.3995 && there.score <= 1);
    }
  }
});

test("chains on a small graph are the shortest, best first", () => {
  // a-b 0.5, a-c 0.9, b-d 0.5, c-d 0.6, d-e 0.7; f has no links.
  const graph = Uint16Array.from([2, 1, 1, 1, 0, 0, 1, 2, 3, 3, 4, 5000, 9000, 5000, 6000, 7000]);
  const small = new Engine([..."abcdef"], graph);
  const chains = (a, b, k) => small.solve(a, b, k).chains.map((c) => c.words.join(""));
  assert.deepEqual(chains("a", "d", 5), ["acd", "abd"]);
  assert.deepEqual(chains("a", "e", 1), ["acde"]);
  assert.deepEqual(chains("a", "f", 5), []);
  assert.deepEqual(small.solve("a", "b", 5).direct, { score: 0.5, minimum: false });
  assert.deepEqual(chains("a", "b", 5), ["acdb"]);
});

test("random common pairs give valid, ordered chains quickly", () => {
  let seed = 7;
  const pick = () => words[(seed = (seed * 48271) % 2147483647) % 5000];
  const needed = {};
  let slowest = 0;
  for (let n = 0; n < 300; n++) {
    const [a, b] = [pick(), pick()];
    if (a === b) continue;
    const begin = performance.now();
    const { direct, chains } = engine.solve(a, b, 10);
    slowest = Math.max(slowest, performance.now() - begin);
    const averages = chains.map((c) => c.links.reduce((sum, l) => sum + l.score, 0) / c.links.length);
    for (const [i, chain] of chains.entries()) {
      assert.equal(chain.words[0], a);
      assert.equal(chain.words.at(-1), b);
      assert.equal(new Set(chain.words).size, chain.words.length);
      assert.equal(chain.words.length, chains[0].words.length);
      assert.ok(chain.links.every(Boolean));
      if (i) assert.ok(averages[i] <= averages[i - 1] + 1e-9);
    }
    const key = direct ? "direct" : chains.length ? chains[0].words.length - 2 : "none";
    needed[key] = (needed[key] ?? 0) + 1;
  }
  console.log("words needed:", JSON.stringify(needed), `slowest: ${slowest.toFixed(0)} ms`);
  for (const pair of [["realize", "bread"], ["river", "money"], ["volcano", "violin"]]) {
    for (const c of engine.solve(...pair, 4).chains) {
      console.log(c.words.join(" > "), c.links.map((l) => (l.score * 100).toFixed(1) + (l.minimum ? "+" : "")).join(" "));
    }
  }
});
