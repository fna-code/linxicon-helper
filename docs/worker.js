import { Engine } from "./search.js";

async function load(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response;
}

const ready = (async () => {
  const [words, buffer] = await Promise.all([
    load("data/words.json").then((r) => r.json()),
    load("data/vectors.bin").then((r) => r.arrayBuffer()),
  ]);
  return new Engine(words, new Int8Array(buffer));
})();

ready.then(
  (engine) => postMessage({ type: "ready", words: engine.words }),
  (error) => postMessage({ type: "error", message: error.message }),
);

onmessage = async ({ data }) => {
  const engine = await ready;
  postMessage({ type: "result", ...data, result: engine.solve(data.a, data.b, data.k) });
};
