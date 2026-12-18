"""Measure int8 accuracy and how many words typical puzzles need.

Usage: python scripts/check_data.py   (run build_data.py first)
"""
import json
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
THRESHOLD = 0.3995
COMMON = 5_000  # puzzle words are assumed to be fairly common
PAIRS = 300

words = json.loads((ROOT / "docs/data/words.json").read_text())
exact = np.load(ROOT / ".cache/vectors.npy")
small = np.fromfile(ROOT / "docs/data/vectors.bin", dtype=np.int8)
small = small.reshape(len(words), -1).astype(np.float32)
small /= np.linalg.norm(small, axis=1, keepdims=True)
rng = np.random.default_rng(0)

sample = rng.choice(len(words), 500, replace=False)
a, b = exact[sample] @ exact.T, small[sample] @ small.T
flipped = (a >= THRESHOLD) != (b >= THRESHOLD)
print(f"int8 error: mean {np.abs(a - b).mean():.6f}, max {np.abs(a - b).max():.6f}")
print(f"link decisions changed: {flipped.sum()} of {a.size:,}; links: {(a >= THRESHOLD).sum():,}")
print(f"links per word: median {np.median((a >= THRESHOLD).sum(1) - 1):.0f}")

needed = Counter()
for x, y in (rng.choice(COMMON, 2, replace=False) for _ in range(PAIRS)):
    sx, sy = exact @ exact[x], exact @ exact[y]
    nx, ny = np.flatnonzero(sx >= THRESHOLD), np.flatnonzero(sy >= THRESHOLD)
    if sx[y] >= THRESHOLD:
        needed["0"] += 1
    elif np.intersect1d(nx, ny).size:
        needed["1"] += 1
    elif (exact[nx] @ exact[ny].T >= THRESHOLD).any():
        needed["2"] += 1
    else:
        needed["3+"] += 1
print(f"words needed across {PAIRS} random common pairs: {dict(sorted(needed.items()))}")
