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

// Same rounding as the game. "+" means the game's score may be higher.
const format = ({ score, minimum }) => `${(Math.round(score * 1000) / 10).toFixed(1)}%${minimum ? "+" : ""}`;

function chainRow({ words, links }) {
  const row = element("li", "chain");
  words.forEach((word, i) => {
    const isInput = i === 0 || i === words.length - 1;
    row.append(element("span", isInput ? "word input" : "word", word));
    if (i < links.length) {
      const link = element("span", "link");
      link.style.setProperty("--weight", `${(links[i].score * 8).toFixed(1)}px`);
      link.append(element("span", "score", format(links[i])));
      if (links[i].minimum) link.title = "Related word forms: the game's score may be higher";
      row.append(link);
    }
  });
  return row;
}

function render({ a, b, result: { direct, chains } }) {
  const linked = direct ? `“${a}” and “${b}” already link directly (${format(direct)}). ` : "";
  if (!chains.length) {
    status.textContent = linked || `No chain found between “${a}” and “${b}”. Try a close synonym.`;
    return;
  }
  const count = chains[0].words.length - 2;
  const needed = count === 1 ? "One word" : `${count} words`;
  status.textContent = linked || `${needed} can connect “${a}” and “${b}”.`;

  const section = element("section");
  const list = element("ol");
  list.append(...chains.map(chainRow));
  section.append(
    element("h2", "", count === 1 ? "Linking words" : `Chains of ${count} words`),
    element("p", "note", "Shortest chains, with the highest average score first."),
    list,
  );
  results.replaceChildren(section);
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
