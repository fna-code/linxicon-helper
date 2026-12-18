// Shortest-chain search over Linxicon's link graph. No DOM access, so Node can test it.

const MINIMUM_FLAG = 0x8000; // the real score is at least this value
const POOL = 60; // partial chains kept per word; must be at least the largest K
const MAX_REUSE = 2; // prefer lists where no word appears more often than this

export class Engine {
  // graph holds, per word, the number of links to later words, then the ids of
  // those words, then the scores.
  constructor(words, graph) {
    const n = words.length;
    const links = (graph.length - n) / 2;
    this.words = words;
    this.index = new Map(words.map((w, i) => [w, i]));

    const start = new Uint32Array(n + 1);
    for (let i = 0, at = n; i < n; i++) {
      for (let end = at + graph[i]; at < end; at++) {
        start[i + 1]++;
        start[graph[at] + 1]++;
      }
    }
    for (let i = 0; i < n; i++) start[i + 1] += start[i];
    if (start[n] !== links * 2) throw new Error("Word list and link data do not match");

    const next = start.slice();
    this.start = start;
    this.ids = new Uint16Array(links * 2);
    this.scores = new Uint16Array(links * 2);
    const add = (from, to, score) => {
      this.ids[next[from]] = to;
      this.scores[next[from]++] = score;
    };
    for (let i = 0, at = n; i < n; i++) {
      for (let end = at + graph[i]; at < end; at++) {
        add(i, graph[at], graph[at + links]);
        add(graph[at], i, graph[at + links]);
      }
    }
  }

  // Returns { score, minimum } for a link, or null when the words don't link.
  link(a, b) {
    for (let e = this.start[a]; e < this.start[a + 1]; e++) {
      if (this.ids[e] === b) return this.describe(this.scores[e]);
    }
    return null;
  }

  describe(raw) {
    return { score: (raw & ~MINIMUM_FLAG) / 10000, minimum: raw >= MINIMUM_FLAG };
  }

  // Number of links from every word to the target, ignoring the direct link
  // between the two inputs. Unreachable words get -1.
  distances(target, source) {
    const distance = new Int32Array(this.words.length).fill(-1);
    distance[target] = 0;
    const queue = [target];
    for (const word of queue) {
      for (let e = this.start[word]; e < this.start[word + 1]; e++) {
        const other = this.ids[e];
        if (distance[other] !== -1 || (word === target && other === source)) continue;
        distance[other] = distance[word] + 1;
        queue.push(other);
      }
    }
    return distance;
  }

  // Finds the direct link, if any, and the K best of the shortest chains that
  // use at least one extra word, ranked by average score.
  solve(wordA, wordB, k) {
    const a = this.index.get(wordA);
    const b = this.index.get(wordB);
    const distance = this.distances(b, a);
    const memo = new Map([[b, [{ word: b, total: 0, next: null }]]]);

    const bestFrom = (word) => {
      if (memo.has(word)) return memo.get(word);
      const options = [];
      for (let e = this.start[word]; e < this.start[word + 1]; e++) {
        const other = this.ids[e];
        if (distance[other] !== distance[word] - 1) continue;
        if (word === a && other === b) continue;
        const score = this.scores[e] & ~MINIMUM_FLAG;
        for (const rest of bestFrom(other)) {
          options.push({ word, total: score + rest.total, next: rest });
        }
      }
      options.sort((x, y) => y.total - x.total);
      // The start word keeps more, so the list can be varied.
      const best = options.slice(0, word === a ? POOL * 50 : POOL);
      memo.set(word, best);
      return best;
    };

    const paths = distance[a] === -1 ? [] : bestFrom(a).map((chain) => {
      const path = [];
      for (let step = chain; step; step = step.next) path.push(step.word);
      return path;
    });
    return {
      direct: this.link(a, b),
      chains: this.varied(paths, k).map((path) => ({
        words: path.map((i) => this.words[i]),
        links: path.slice(1).map((i, n) => this.link(path[n], i)),
      })),
    };
  }

  // Skips chains that repeat the same middle words, unless needed to reach K.
  // Forms such as "pay", "pays" and "paying" count as one word.
  varied(paths, k) {
    const stem = (i) => this.words[i].replace(/(?:ing|ed|es|s)$/, "").replace(/y$/, "i");
    const used = new Map();
    const seen = new Set();
    const picked = new Set();
    for (const path of paths) {
      if (picked.size === k) break;
      const middle = path.slice(1, -1).map(stem);
      const key = middle.join(" ");
      if (seen.has(key) || middle.some((w) => (used.get(w) ?? 0) >= MAX_REUSE)) continue;
      seen.add(key);
      for (const w of middle) used.set(w, (used.get(w) ?? 0) + 1);
      picked.add(path);
    }
    for (const path of paths) {
      if (picked.size === k) break;
      picked.add(path);
    }
    return paths.filter((path) => picked.has(path));
  }
}
