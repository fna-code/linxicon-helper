"""Build the word list and link graph used by the site.

Usage: python scripts/build_data.py [word_count]

Linxicon's FAQ says a link's score is the strongest of three signals:
  1. ConceptNet Numberbatch vector similarity
  2. WordNet relationships, some with fixed scores
  3. shared WordNet topics, when the vectors are also somewhat similar
Signals 1 and 2 are reproduced here. The formula for signal 3 is unknown, so it
is left out: some real links are missing, and some scores are lower than in the
game. Fixed scores below were read from a finished game.

Writes docs/data/words.json and docs/data/graph.bin, little-endian uint16:
  [links to later words, per word] [ids of those words] [scores x 10000]
The top bit of a score marks a minimum whose exact value is unknown.
"""
import gzip
import json
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

import nltk
import numpy as np
from nltk.corpus import wordnet as wn
from wordfreq import top_n_list

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
DATA = ROOT / "docs" / "data"
VECTORS = CACHE / "numberbatch" / "en.txt.gz"
VECTORS_URL = (
    "https://conceptnet.s3.amazonaws.com/downloads/2019/numberbatch/"
    "numberbatch-en-19.08.txt.gz"
)
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 30_000

THRESHOLD = 0.3995
SYNONYM = 1.0
PARENT = 0.6  # one word is a direct "type of" the other
DERIVED = 0.4  # related word forms link, but their exact score is unknown
MINIMUM_FLAG = 0x8000
OFFENSIVE = {"ethnic_slur", "obscenity", "disparagement"}


def usage(synset):
    return {d.name().split(".")[0] for d in synset.usage_domains()}


def is_playable(word):
    """Apply the game's word rules: 3-15 letters, no names or profanity."""
    if not (word.isascii() and word.isalpha() and 3 <= len(word) <= 15):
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


def load_vectors(words):
    if not VECTORS.exists():
        VECTORS.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(VECTORS_URL, VECTORS)
    index = {w: i for i, w in enumerate(words)}
    vectors = np.zeros((len(words), 300), np.float32)
    with gzip.open(VECTORS, "rt", encoding="utf8") as lines:
        next(lines)
        for line in lines:
            word, _, values = line.partition(" ")
            if word in index:
                vectors[index[word]] = np.array(values.split(), np.float32)
    lengths = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.maximum(lengths, 1e-9)


def wordnet_links(words):
    """Return one {other word id: fixed score} dictionary per word."""
    senses = [set(wn.synsets(w)) for w in words]
    members = defaultdict(set)
    for i, synsets in enumerate(senses):
        for s in synsets:
            members[s].add(i)

    links = []
    for i, synsets in enumerate(senses):
        found = {}
        for s in synsets:
            derived = {
                d.synset() for l in s.lemmas() for d in l.derivationally_related_forms()
            }
            for score, related in (
                (SYNONYM, [s]),
                (PARENT, s.hypernyms() + s.hyponyms()),
                (DERIVED, derived),
            ):
                for other in related:
                    for j in members.get(other, ()):
                        if j != i:
                            found[j] = max(found.get(j, 0), score)
        links.append(found)
    # Relations should be symmetric; make sure of it.
    for i, found in enumerate(links):
        for j, score in list(found.items()):
            links[j][i] = max(links[j].get(i, 0), score)
    return links


def main():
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
    assert len(words) <= 0xFFFF, "word ids must fit in 16 bits"

    vectors = load_vectors(words)
    fixed = wordnet_links(words)
    degrees, ids, scores = [], [], []
    for start in range(0, len(words), 1000):
        block = vectors[start : start + 1000] @ vectors.T
        for i, row in enumerate(block, start):
            later = {j: s for j, s in fixed[i].items() if j > i}
            near = np.flatnonzero(row[i + 1 :] >= THRESHOLD) + i + 1
            linked = sorted({*near.tolist(), *later})
            for j in linked:
                value = round(max(float(row[j]), later.get(j, 0)) * 10_000)
                unknown = later.get(j) == DERIVED
                scores.append(min(value, 10_000) | (MINIMUM_FLAG if unknown else 0))
            degrees.append(len(linked))
            ids.extend(linked)

    np.array(degrees + ids + scores, dtype="<u2").tofile(DATA / "graph.bin")
    (DATA / "words.json").write_text(json.dumps(words, separators=(",", ":")))
    size = (DATA / "graph.bin").stat().st_size / 1e6
    print(f"{len(words)} words, {len(ids):,} links, graph.bin {size:.1f} MB")


if __name__ == "__main__":
    main()
