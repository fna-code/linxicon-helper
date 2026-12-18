"""Build the word list and int8 embedding file used by the site.

Usage: python scripts/build_data.py [word_count]

Writes docs/data/words.json and docs/data/vectors.bin (word_count x 768 int8).
Also saves float vectors to .cache/ so accuracy can be checked.
"""
import json
import sys
from pathlib import Path

import nltk
import numpy as np
from nltk.corpus import wordnet as wn
from sentence_transformers import SentenceTransformer
from wordfreq import top_n_list

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
DATA = ROOT / "docs" / "data"
MODEL = "sentence-transformers/all-mpnet-base-v2"
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 30_000
OFFENSIVE = {"ethnic_slur", "obscenity", "disparagement"}


def usage(synset):
    return {d.name().split(".")[0] for d in synset.usage_domains()}


def is_playable(word):
    """Keep dictionary words (and inflections); drop names, acronyms and slurs."""
    if not (word.isascii() and word.isalpha() and len(word) >= 3):
        return False
    # WordNet capitalises proper nouns, so an exact lowercase lemma is a real word.
    bases = {word, *(b for pos in "nvar" if (b := wn.morphy(word, pos)))}
    synsets = [s for b in bases for s in wn.synsets(b) if b in s.lemma_names()]
    if not synsets:
        return False
    return not (
        usage(synsets[0]) & OFFENSIVE
        or any("ethnic_slur" in usage(s) for s in synsets)
    )


CACHE.mkdir(exist_ok=True)
DATA.mkdir(parents=True, exist_ok=True)
nltk.data.path.insert(0, str(CACHE))
nltk.download("wordnet", download_dir=str(CACHE), quiet=True)

words = []
for candidate in top_n_list("en", 150_000):
    if is_playable(candidate):
        words.append(candidate)
        if len(words) == COUNT:
            break
print(f"{len(words)} words; rarest: {words[-8:]}", flush=True)

vectors = SentenceTransformer(MODEL, device="cpu").encode(
    words, batch_size=256, normalize_embeddings=True, show_progress_bar=False
).astype(np.float32)
np.save(CACHE / "vectors.npy", vectors)

# Scale each vector to the full int8 range. The browser divides by the length of
# the quantized vectors, so the scale does not need to be stored.
quantized = np.rint(vectors / np.abs(vectors).max(axis=1, keepdims=True) * 127)
quantized.astype(np.int8).tofile(DATA / "vectors.bin")
(DATA / "words.json").write_text(json.dumps(words, separators=(",", ":")))
print(f"vectors.bin: {(DATA / 'vectors.bin').stat().st_size / 1e6:.1f} MB")
