# Linxicon helper

A static page that finds words linking two [Linxicon](https://linxicon.com/) words.
It scores links with `all-mpnet-base-v2` and a cutoff of 0.3995. That model
reproduces the 21 scores in the game's homepage demo, and the cutoff comes from
the game's public page code.

- `docs/`: the site, which needs no build step
- `scripts/build_data.py`: builds the word list and vectors in `docs/data/`
- `scripts/check_data.py`: measures compression accuracy and typical chain length
- `scripts/identify_model.py`: compares embedding models with the game's scores

## Run locally

```
python -m http.server 8123 --directory docs
```

Open http://localhost:8123. Opening `index.html` directly won't work, because
browsers block data loading from `file://` pages.

## Test

```
npm test
```

## Rebuild the word data

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python scripts/build_data.py
```

## Publish on GitHub Pages

1. Push this folder to a GitHub repository, including `docs/data/`.
2. In the repository, open Settings > Pages.
3. Choose "Deploy from a branch", then `main` and `/docs`.

The site appears at `https://<user>.github.io/<repository>/`.
