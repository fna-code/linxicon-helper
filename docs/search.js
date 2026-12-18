// Semantic search over int8 word vectors. No DOM access, so Node can test it.

export const DIM = 768;
export const THRESHOLD = 0.3995; // Linxicon's own link threshold

const MAX_PER_SIDE = 700; // two-word chains: neighbours considered per input
const HUBS_PER_SIDE = 60; // three-word chains: neighbours considered per input
const MAX_REUSE = 2; // how often one word may appear across the listed chains

export class Engine {
  constructor(words, vectors) {
    if (vectors.length !== words.length * DIM) {
      throw new Error("Word list and vector file do not match");
    }
    this.words = words;
    this.vectors = vectors;
    this.index = new Map(words.map((w, i) => [w, i]));
    this.inverseLength = new Float32Array(words.length);
    for (let i = 0; i < words.length; i++) {
      this.inverseLength[i] = 1 / Math.sqrt(this.dot(i, i));
    }
  }

  dot(a, b) {
    const v = this.vectors;
    let sum = 0;
    for (let i = a * DIM, j = b * DIM, end = i + DIM; i < end; i += 4, j += 4) {
      sum +=
        v[i] * v[j] +
        v[i + 1] * v[j + 1] +
        v[i + 2] * v[j + 2] +
        v[i + 3] * v[j + 3];
    }
    return sum;
  }

  similarity(a, b) {
    return this.dot(a, b) * this.inverseLength[a] * this.inverseLength[b];
  }

  allSimilarities(a) {
    const out = new Float32Array(this.words.length);
    for (let i = 0; i < out.length; i++) out[i] = this.similarity(a, i);
    return out;
  }

  // Returns the direct score, the top K bridge words, and, when no bridge word
  // links to both inputs, the top K shortest chains found.
  solve(wordA, wordB, k) {
    const a = this.index.get(wordA);
    const b = this.index.get(wordB);
    const fromA = this.allSimilarities(a);
    const fromB = this.allSimilarities(b);

    const clues = this.ranked((i) => Math.min(fromA[i], fromB[i]), [a, b])
      .slice(0, k)
      .map((i) => ({ word: this.words[i], a: fromA[i], b: fromB[i] }));

    const result = { direct: fromA[b], clues, chains: [] };
    const solved = clues.length && Math.min(clues[0].a, clues[0].b) >= THRESHOLD;
    if (result.direct >= THRESHOLD || solved) return result;

    const nearA = this.neighbours(fromA, [a, b]);
    const nearB = this.neighbours(fromB, [a, b]);
    let chains = this.twoWordChains(nearA, nearB, fromA, fromB);
    if (!chains.length) {
      chains = this.threeWordChains(nearA, nearB, fromA, fromB, [a, b]);
    }
    result.chains = this.varied(chains, k).map(({ path }) => {
      const full = [a, ...path, b];
      return {
        words: full.map((i) => this.words[i]),
        links: full.slice(1).map((i, n) => this.similarity(full[n], i)),
      };
    });
    return result;
  }

  ranked(score, exclude) {
    const scores = new Float32Array(this.words.length);
    for (let i = 0; i < scores.length; i++) scores[i] = score(i);
    return Array.from(scores.keys())
      .filter((i) => !exclude.includes(i))
      .sort((x, y) => scores[y] - scores[x]);
  }

  neighbours(similarities, exclude) {
    return Array.from(similarities.keys())
      .filter((i) => similarities[i] >= THRESHOLD && !exclude.includes(i))
      .sort((x, y) => similarities[y] - similarities[x]);
  }

  twoWordChains(nearA, nearB, fromA, fromB) {
    const right = nearB.slice(0, MAX_PER_SIDE);
    const chains = [];
    for (const x of nearA.slice(0, MAX_PER_SIDE)) {
      for (const y of right) {
        const middle = this.similarity(x, y);
        if (middle >= THRESHOLD) {
          chains.push({ path: [x, y], weakest: Math.min(fromA[x], middle, fromB[y]) });
        }
      }
    }
    return chains;
  }

  threeWordChains(nearA, nearB, fromA, fromB, exclude) {
    const left = nearA.slice(0, HUBS_PER_SIDE);
    const right = nearB.slice(0, HUBS_PER_SIDE);
    const chains = [];
    const best = (hubs, fromInput, middle) => {
      let found = { weakest: 0 };
      for (const hub of hubs) {
        const weakest = Math.min(fromInput[hub], this.similarity(hub, middle));
        if (weakest > found.weakest) found = { hub, weakest };
      }
      return found;
    };
    for (let m = 0; m < this.words.length; m++) {
      if (exclude.includes(m)) continue;
      const l = best(left, fromA, m);
      if (l.weakest < THRESHOLD) continue;
      const r = best(right, fromB, m);
      if (r.weakest < THRESHOLD) continue;
      if (l.hub === m || r.hub === m) continue;
      chains.push({ path: [l.hub, m, r.hub], weakest: Math.min(l.weakest, r.weakest) });
    }
    return chains;
  }

  // Best chains first, without letting one word fill the whole list.
  varied(chains, k) {
    const used = new Map();
    const picked = [];
    for (const chain of chains.sort((x, y) => y.weakest - x.weakest)) {
      if (chain.path.some((i) => (used.get(i) ?? 0) >= MAX_REUSE)) continue;
      for (const i of chain.path) used.set(i, (used.get(i) ?? 0) + 1);
      picked.push(chain);
      if (picked.length === k) break;
    }
    return picked;
  }
}
