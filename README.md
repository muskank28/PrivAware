# PrivAware

PrivAware is a web privacy risk scanner. You give it a website address and it returns a 0-100 risk score with an explanation. The score combines two things:

- **What the site does in a browser**: cookies, third-party trackers and permission requests, observed with an automated browser.
- **What the site's privacy policy says**: the policy is found, split into segments, classified with a fine-tuned language model, and checked for concerning practices and missing sections.

It runs as a website and as a Chrome extension, both backed by one FastAPI server.

Final year project, Bahria University Karachi Campus.

## How a scan works

1. **Behavioral scan.** Playwright opens the site in headless Chromium and records cookies, network requests and permission prompts. Each cookie and request domain is checked against the DuckDuckGo Tracker Radar data.
2. **Policy scraping.** In parallel, the privacy policy is located (footer link first, then fallback URLs) and its text is extracted.
3. **Classification.** The policy is split into segments, and each segment is labelled with OPP-115 categories by Qwen3-8B fine-tuned with QLoRA. Decoding is greedy, so the same policy gives the same labels every time.
4. **Summary and stance-check.** The base Qwen3-8B model (adapter disabled, also greedy) writes a plain-English summary and answers five yes/no checks for concerning practices. On the backend, a keyword guard removes flags whose own evidence text contradicts the flag.
5. **Scoring.** The behavioral and policy scores are combined (see below).
6. **Caching.** Complete results are cached in SQLite per domain (30 days by default). Results from a scan where the policy model failed are not cached.

## Scoring

- **Behavioral score (0-100).** Tracker signals are grouped into four dimensions: identification (fingerprinting), cross-site tracking, permissions, and volume. Each dimension is dampened with `1 - e^(-k*x)` so many cheap signals cannot outweigh one severe one. Dimension weights are 0.35, 0.40, 0.20 and 0.05.
- **Policy score (0-100).** Two pools: flags for OPP-115 categories that are missing from the policy, and concerning practices found by the stance-check. The disclosed-practice pool counts for 0.6 and the missing-section pool for 0.4.
- **Final score.** `0.6 x behavioral + 0.4 x policy`, plus an anti-dilution penalty of `0.3 x (worse axis - 75)` when either score is above 75, so one very bad axis cannot be hidden by a mediocre one.
- **Bands.** 0-35 Low, 36-65 Moderate, 66-100 High.
- **Fallbacks.** If the policy cannot be analyzed, the score is behavioral only and the dashboard says so. If the site blocks the automated browser, the score is policy only.

## Example results

Scans run on 15 November 2026. Scores depend on what a site serves at scan time, so treat them as indicative.

| Site | Behavioral | Policy | Final | Band |
|---|---|---|---|---|
| wikipedia.org | 0 | 0 | 0 | Low |
| duckduckgo.com | 0 | 12 | 5 | Low |
| nytimes.com | 80 | 0 | 50 | Moderate |
| instagram.com | 52 | 56 | 53 | Moderate |
| bbc.com | 80 | 12 | 54 | Moderate |
| amazon.com | 80 | 12 | 54 | Moderate |
| airbnb.com | 79 | 48 | 68 | High |

## Repository layout

```
api/                FastAPI backend (endpoints, cache, serializer)
automation/         Playwright scan, cookie and network classification
nlp/                Policy scraping, preprocessing, classifier and summarizer clients
inference_server/   Model server that runs on a GPU machine (Qwen3-8B + LoRA adapter)
frontend/           React website
extension/          Chrome extension
tests/              Unit tests
risk_scorer.py      Scoring engine
run_full_scan.py    Runs the full pipeline for one URL
data/               Put the Tracker Radar data here (not included)
output/             Local scan output (ignored by git)
```

## Setup

You need Python 3, Node.js, and a GPU machine for the model server (we used a rented RunPod pod).

### 1. Backend

```
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
playwright install chromium
```

Create a `.env` file in the project root (see Configuration below), then start the server:

```
python -m uvicorn api.main:app --host 0.0.0.0 --port 8000
```

Run one server process only. Background scan jobs for the extension are kept in memory.

### 2. Tracker Radar data

Download the DuckDuckGo Tracker Radar data and place it in `data/tracker-radar/`. Check the licence terms of that dataset before redistributing it. The folder is ignored by git because it contains tens of thousands of files.
Source: https://github.com/duckduckgo/tracker-radar (licensed CC BY-NC-SA 4.0)

### 3. Model server

Copy `inference_server/main.py` to a GPU machine and run it with uvicorn. It needs `torch`, `transformers`, `peft`, `bitsandbytes`, `accelerate`, `fastapi` and `uvicorn`. It downloads `Qwen/Qwen3-8B` and the LoRA adapter `muskank28/qwen3-opp115-fyp-final` from Hugging Face on first start and loads the model in 4-bit. Wait for "Model fully loaded and ready!", then open `/health` to confirm. Put the server's public address in the backend `.env`. If the machine restarts, the address usually changes, so update `.env` and restart the backend.

### 4. Website

```
cd frontend
npm install
npm run dev
```

### 5. Chrome extension

```
cd extension
npm install
npm run build
```

Open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and select `extension/dist`.

## Configuration

Root `.env`:

| Variable | Purpose |
|---|---|
| `CLASSIFY_URL` | Address of the model server, used for policy classification |
| `SUMMARIZE_URL` | Address of the model server, used for summaries and the stance-check |
| `FRONTEND_ORIGIN` | Website address allowed by CORS (default `http://localhost:5173`) |
| `RATE_LIMIT` | Scan rate limit per IP (default `10/hour`) |
| `CACHE_DB_PATH` | SQLite cache file (default `cache/privaware_cache.db`) |
| `CACHE_TTL_DAYS` | Cache lifetime in days (default 30) |
| `DISABLE_DOCS` | Set to `true` to turn off the `/docs` page |

`extension/.env`:

| Variable | Purpose |
|---|---|
| `VITE_API_BASE` | Backend address the extension calls |
| `VITE_DASHBOARD_URL` | Website address the extension links to for the full report |

## Tests

Unit tests are in `tests/` (install `pytest` first and run `python -m pytest tests`). `test_nlp_pipeline.py` is a manual integration script: it needs the model server running and writes to `output/`.

## Limitations

- The scan sees what a logged-out visitor's browser sees on the homepage. Server-side data practices are not observable.
- The behavioral score levels off around 80 when a site makes no sensitive permission requests, because the permissions dimension then contributes nothing. It separates trackers from non-trackers well, but not heavy trackers from each other.
- First-party identifier cookies (for example Instagram's) cannot be told apart from functional cookies by domain lookup. A first-party cookie counts as a tracker only when the site's own domain is tagged as advertising or tracking in Tracker Radar.
- The stance-check is a generative step and less reliable than the classifier. It only sees the first three segments of each category (trimmed to 300 characters), so on long policies an empty result means nothing was found in that sample. The backend guard covers three of the five flag types.
- The score is an indicator, not a legal assessment.

## Team

- **Muskan Khan:** Qwen3-8B QLoRA fine-tuning, React frontend, pipeline integration, Chrome extension
- **Rafia Haider:** FastAPI backend, Playwright automation, model inference server
- **Mahrukh Fatima:** OPP-115 preprocessing, NLP pipeline scaffolding, stance classification

Supervisor: Dr. Raheel Siddiqi