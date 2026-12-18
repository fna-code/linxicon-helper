# Linxicon helper

Stuck on a [Linxicon](https://linxicon.com/) puzzle? Enter the two words and this
tool finds short chains of words that connect them.

**[Open the helper](https://fna-code.github.io/linxicon-helper/)**

## What is Linxicon?

Linxicon is a daily word game. You get two unrelated words and add words between
them until they connect. Two words link only if their meanings are close enough.

## What the helper does

- **Finds the shortest chains** it can between your two words, using a list of
  30,000 common words.
- **Ranks them by average score**, because the game rewards fewer words and
  stronger links.
- **Shows the score of every link**, so you can see which ones are safest.

You can show 5, 10, 20 or 50 results. Searches run in your browser, so the words
you enter aren't sent anywhere.

## How it works

Linxicon's FAQ says a link's score is the strongest of three signals:

| Signal | In this helper |
|---|---|
| Word vectors from ConceptNet Numberbatch | Yes |
| WordNet dictionary relationships, some with fixed scores | Partly: synonyms, direct "type of" pairs and related word forms |
| Shared WordNet topics, if the vectors are also similar | No, the formula isn't published |

Two words link at 39.95% or more. The helper works out every link in advance, so
the page only has to search for the shortest path.

Checked against 65 word pairs from one finished game, the formula matched 64 scores
exactly. The other pair appears to come from the topic signal. The fixed scores (100%
for synonyms, 60% for "type of" pairs) were read from that same game.

## Limits

- Some real links are missing, so a shorter chain may exist.
- A `+` after a score means the link comes from related word forms. The game's exact
  score for those is unknown and may be higher.
- The game may reject some suggestions, because its word list isn't public.
- The game can drop weaker links from a crowded board. The helper ignores this.

## For developers

The site is plain HTML, CSS and JavaScript in `docs/`, with no build step.

Run it locally, then open http://localhost:8123:

```
python -m http.server 8123 --directory docs
```

Run the tests (requires Node.js):

```
npm test
```

Rebuild the word data (Windows commands; downloads about 325 MB of word vectors):

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python scripts/build_data.py
```

## Credits

- [ConceptNet Numberbatch](https://github.com/commonsense/conceptnet-numberbatch) by
  Luminoso Technologies, licensed under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The link scores in
  `docs/data/graph.bin` are derived from it and shared under the same license.
- [WordNet](https://wordnet.princeton.edu/) by Princeton University.

This is an unofficial fan project, not affiliated with Linxicon or its developer.
