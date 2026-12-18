import { THRESHOLD } from "./search.js";

const $ = (id) => document.getElementById(id);
const [form, submit, status, results] = ["form", "submit", "status", "results"].map($);
const worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" });
let known = new Set();
let latest = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Floor, so a link just under the threshold never reads as if it passed.
const format = (score) => (Math.floor(score * 1000) / 1000).toFixed(3);

function chainRow(words, links) {
  const row = element("li", "chain");
  words.forEach((word, i) => {
    const isInput = i === 0 || i === words.length - 1;
    row.append(element("span", isInput ? "word input" : "word", word));
    if (i < links.length) {
      const linked = links[i] >= THRESHOLD;
      const link = element("span", linked ? "link" : "link weak");
      link.style.setProperty("--weight", `${Math.max(1, links[i] * 9).toFixed(1)}px`);
      link.append(element("span", "score", format(links[i])));
      link.title = linked ? "Links in the game" : "Too weak to link";
      row.append(link);
    }
  });
  return row;
}

function section(title, note, rows) {
  const node = element("section");
  node.append(element("h2", "", title), element("p", "note", note));
  const list = element("ol");
  list.append(...rows);
  node.append(list);
  return node;
}

function render({ a, b, result }) {
  const { direct, clues, chains } = result;
  const rows = clues.map((c) => chainRow([a, c.word, b], [c.a, c.b]));
  const passing = clues.filter((c) => Math.min(c.a, c.b) >= THRESHOLD).length;
  const sections = [];

  if (direct >= THRESHOLD) {
    status.textContent = `“${a}” and “${b}” already link directly (${format(direct)}).`;
  } else if (passing) {
    status.textContent = `One word is enough. “${a}” and “${b}” score ${format(direct)} on their own.`;
  } else if (chains.length) {
    const count = chains[0].words.length - 2;
    status.textContent = `No single word links both, but ${count} words can.`;
    sections.push(section(
      `Chains of ${count} words`,
      "Every link passes. Chains with the strongest weakest link come first.",
      chains.map((c) => chainRow(c.words, c.links)),
    ));
  } else {
    status.textContent = "No chain of up to three words found. Try a clue below as a stepping stone.";
  }

  sections.push(section(
    passing ? "Linking words" : "Closest single words",
    passing
      ? "Ranked by the weaker of the two links. Solid lines link in the game; dashed lines don’t."
      : "None of these link to both words, but they sit closest to the middle.",
    rows,
  ));
  results.replaceChildren(...sections);
}

worker.onmessage = ({ data }) => {
  if (data.type === "ready") {
    known = new Set(data.words);
    submit.disabled = false;
    submit.textContent = "Find links";
    status.textContent = `Ready, with ${known.size.toLocaleString("en")} words.`;
  } else if (data.type === "error") {
    submit.textContent = "Unavailable";
    status.textContent = `Couldn’t load the word data (${data.message}). Reload the page to try again.`;
  } else if (data.id === latest) {
    render(data);
  }
};
worker.onerror = () => {
  status.textContent = "The search stopped working. Reload the page to try again.";
};

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const [a, b] = ["a", "b"].map((id) => $(id).value.trim().toLowerCase());
  const missing = [a, b].filter((word) => !known.has(word));
  latest += 1;
  results.replaceChildren();
  if (missing.length) {
    status.textContent = `Not in the word list: ${missing.map((w) => `“${w}”`).join(" and ")}. Check the spelling or try a close synonym.`;
  } else if (a === b) {
    status.textContent = "Enter two different words.";
  } else {
    status.textContent = "Searching…";
    worker.postMessage({ id: latest, a, b, k: Number($("k").value) });
  }
});
