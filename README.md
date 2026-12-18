# Linxicon helper

Stuck on a [Linxicon](https://linxicon.com/) puzzle? Enter the two words and this
tool suggests words that connect them.

**[Open the helper](https://fna-code.github.io/linxicon-helper/)**

## What is Linxicon?

Linxicon is a daily word game. You get two unrelated words and build a chain of
words between them. Two words link only if their meanings are close enough.

## What the helper does

- **Finds linking words.** It lists the words that best connect both of yours.
  For `river` and `money`, it suggests `water`.
- **Finds chains.** If no single word connects them, it looks for chains of two
  or three words. For `volcano` and `violin`, one answer is `balloon`, then `kite`.
- **Shows every score.** Solid lines are links that should work in the game.
  Dashed lines are too weak.

You can show 5, 10, 20 or 50 results. Searches run in your browser, so the words
you enter aren't sent anywhere. The first visit downloads about 23 MB of word data.

## How it works

Each of the 30,000 words in the list is stored as a set of numbers that represents
its meaning, called an embedding. The closer two embeddings are, the higher the
similarity score.

The embeddings come from the `all-mpnet-base-v2` language model, which reproduces
all 21 scores in the demo on Linxicon's homepage. Words link at 0.3995 or more, the
cutoff in the game's public page code.

A linking word is only as good as its weaker side, so results are ranked by the
lower of their two scores. Chains are ranked by their weakest link.

## Limits

- The game may reject some suggestions, because its word list isn't public.
- Scores within about 0.003 of the cutoff may go the other way in the game.
- Names, two-letter words and rare words aren't in the list.
- Three-word chains come from a quicker, partial search, so a better one may exist.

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

Rebuild the word data (Windows commands; downloads the language model, about 420 MB):

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python scripts/build_data.py
```

| Script | Purpose |
|---|---|
| `scripts/build_data.py` | Builds the word list and embeddings in `docs/data/` |
| `scripts/check_data.py` | Measures compression accuracy and typical chain length |
| `scripts/identify_model.py` | Compares language models with the game's scores |

---

This is an unofficial fan project, not affiliated with Linxicon or its developer.
