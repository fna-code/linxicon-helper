"""Compare candidate embedding models with the scores in Linxicon's homepage demo.

Usage: python scripts/identify_model.py [model ...]
"""
import sys

import numpy as np
from sentence_transformers import SentenceTransformer

THRESHOLD = 0.3995
WORDS = ["link", "lexicon", "website", "internet", "mail", "letter", "word"]
# Upper triangle of the pairwise score matrix, rounded to 4 decimals.
KNOWN = [
    [0.0690, 0.5435, 0.3146, 0.1849, 0.2049, 0.2797],
    [0.2248, 0.2830, 0.2064, 0.2572, 0.4512],
    [0.5560, 0.2684, 0.2177, 0.2984],
    [0.4142, 0.3122, 0.2562],
    [0.5806, 0.2680],
    [0.4185],
]
DEFAULT_MODELS = [
    "sentence-transformers/all-MiniLM-L6-v2",
    "sentence-transformers/all-mpnet-base-v2",
]

rows, cols = np.triu_indices(len(WORDS), 1)
known = np.array([score for row in KNOWN for score in row])

for name in sys.argv[1:] or DEFAULT_MODELS:
    vectors = SentenceTransformer(name, device="cpu").encode(
        WORDS, normalize_embeddings=True
    )
    scores = (vectors @ vectors.T)[rows, cols]
    error = np.abs(scores - known)
    agree = ((scores >= THRESHOLD) == (known >= THRESHOLD)).sum()
    print(f"\n{name} (dim {vectors.shape[1]})")
    print(
        f"  mean error {error.mean():.5f} | max error {error.max():.5f} | "
        f"correlation {np.corrcoef(scores, known)[0, 1]:.5f} | "
        f"same link decision {agree}/{len(known)}"
    )
    for i, j, s, k in zip(rows, cols, scores, known):
        print(f"  {WORDS[i]:>9} - {WORDS[j]:<9} model {s:.4f}  game {k:.4f}")
