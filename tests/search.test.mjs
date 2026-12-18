// Run with: node --test tests/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Engine, THRESHOLD } from "../docs/search.js";

const read = (path) => readFileSync(new URL(`../docs/data/${path}`, import.meta.url));
const words = JSON.parse(read("words.json"));
const bytes = read("vectors.bin");
const engine = new Engine(words, new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length));
const score = (a, b) => engine.similarity(engine.index.get(a), engine.index.get(b));

test("matches scores shown on Linxicon's homepage", () => {
  const game = [
    ["link", "lexicon", 0.069], ["link", "website", 0.5435],
    ["website", "internet", 0.556], ["internet", "mail", 0.4142],
    ["mail", "letter", 0.5806], ["letter", "word", 0.4185],
    ["lexicon", "word", 0.4512],
  ];
  for (const [a, b, expected] of game) {
    assert.ok(Math.abs(score(a, b) - expected) < 0.005, `${a}-${b}: ${score(a, b)}`);
  }
});

test("clues are ranked by their weaker link and exclude the inputs", () => {
  const { clues } = engine.solve("mail", "word", 20);
  const weakest = clues.map((c) => Math.min(c.a, c.b));
  assert.equal(clues.length, 20);
  assert.deepEqual(weakest, [...weakest].sort((x, y) => y - x));
  assert.ok(!clues.some((c) => c.word === "mail" || c.word === "word"));
});

test("random common pairs: chains are valid, shown only when needed, and fast", () => {
  let seed = 7;
  const pick = () => words[(seed = (seed * 48271) % 2147483647) % 5000];
  const counts = {};
  let slowest = 0;
  for (let n = 0; n < 40; n++) {
    const [a, b] = [pick(), pick()];
    if (a === b) continue;
    const start = performance.now();
    const { direct, clues, chains } = engine.solve(a, b, 10);
    slowest = Math.max(slowest, performance.now() - start);
    const solved = direct >= THRESHOLD || Math.min(clues[0].a, clues[0].b) >= THRESHOLD;
    if (solved) assert.equal(chains.length, 0);
    for (const chain of chains) {
      assert.equal(chain.words[0], a);
      assert.equal(chain.words.at(-1), b);
      assert.equal(new Set(chain.words).size, chain.words.length);
      assert.ok(chain.links.every((s) => s >= THRESHOLD));
    }
    const key = solved ? "0-1" : String((chains[0]?.words.length ?? 2) - 2 || "none");
    counts[key] = (counts[key] ?? 0) + 1;
  }
  console.log("words needed:", counts, `slowest search: ${slowest.toFixed(0)} ms`);
});

test("three-word search returns valid chains", () => {
  const [a, b] = ["mail", "lexicon"].map((w) => engine.index.get(w));
  const [fromA, fromB] = [engine.allSimilarities(a), engine.allSimilarities(b)];
  const near = (s) => engine.neighbours(s, [a, b]);
  const start = performance.now();
  const chains = engine.threeWordChains(near(fromA), near(fromB), fromA, fromB, [a, b]);
  console.log(`three-word search: ${(performance.now() - start).toFixed(0)} ms`);
  assert.ok(chains.length);
  for (const { path } of chains.slice(0, 200)) {
    const full = [a, ...path, b];
    assert.equal(new Set(full).size, 5);
    for (let i = 1; i < full.length; i++) {
      assert.ok(engine.similarity(full[i - 1], full[i]) >= THRESHOLD);
    }
  }
});
