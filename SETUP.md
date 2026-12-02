# FloodRescue — Install and Run Guide

FloodRescue is a full-stack visual reasoning benchmark. The backend generates synthetic flood-rescue maps, derives ground truth with NetworkX, renders images, and evaluates vision models. The frontend provides an interactive UI for generation, preview, evaluation, paired comparison, and analytics.

## AI Model Used for Question Answering

FloodRescue does **not** answer benchmark questions itself. It sends each generated map image and question to an OpenAI-compatible vision model configured by environment variables:

- `OPENROUTER_MODEL` (or legacy `VISION_MODEL`) — model name. Default: `nvidia/nemotron-3.5-super-vl:free`.
- `OPENROUTER_BASE_URL` (or legacy `OPENAI_BASE_URL`) — API base URL. Default: `https://openrouter.ai/api/v1`.
- `OPENROUTER_API_KEY` (or legacy `OPENAI_API_KEY`) — API key. Optional.

If `OPENAI_API_KEY` is missing, evaluation returns an honest `unavailable` status. It does not fabricate answers, metrics, or latency.

During development, this repository's automated checks did not call a vision model. They validated deterministic generation, graph ground truth, parsing, scoring, rendering, image integrity, and sample-task consistency.

## Prerequisites

- Python 3.10 or newer
- Node.js 18 or newer
- npm
- Git (optional)

## 1. Backend Setup

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- Windows (Git Bash): `source .venv/Scripts/activate`
- macOS/Linux: `source .venv/bin/activate`

Install dependencies:

```bash
pip install -r requirements.txt
```

Create a `.env` file in `backend/` if you want model evaluation:

```env
OPENROUTER_API_KEY=your_api_key_here
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=google/gemma-4-31b-it:free
```

`OPENAI_API_KEY` is optional. Without it, generation, rendering, ground truth, and tests still work; only model evaluation is unavailable.

Start the backend:

```bash
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Health check:

```bash
curl http://127.0.0.1:8000/health
```

## 2. Frontend Setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

The Vite dev server proxies `/api` requests to `http://localhost:8000`.

## 3. Run Tests

```bash
cd backend
python -m pytest -q
```

Expected result:

```text
17 passed
```

## 4. Use the Application

1. Open the frontend.
2. Configure difficulty, seed, houses, bridges, flooded roads, rotation, and label density.
3. Click **Generate Map**.
4. Review the map, question, and task ID.
5. Use **Task Preview** to load a task by ID and reveal ground truth in development mode.
6. Use **Evaluate** to run a configured vision model against a task.
7. Use **Paired** to compare a base map with a one-road counterfactual.
8. Use **Analytics** to inspect aggregate metrics.

## Free Evaluation Option

For a no-cost evaluation setup, create a free OpenRouter account and API key at `https://openrouter.ai/keys`, then set:

```env
OPENROUTER_API_KEY=sk-or-v1-your-key-here
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=google/gemma-4-31b-it:free
```

`google/gemma-4-31b-it:free` supports image input and does not require a paid subscription. Other free vision-capable models include `nvidia/nemotron-3.5-super-vl:free` and `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`.

Legacy `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `VISION_MODEL` variables are still supported for compatibility, but OpenRouter-specific variables are preferred.

## 5. Generate Submission Samples

From the project root:

```bash
python submission/build_samples.py
python submission/validate_samples.py
```

This creates and validates four task bundles under `submission/sample_tasks/`.

## 6. Pre-Generated Images

The `flood_maps/` folder contains 150 generated PNG maps. They were validated for file integrity, dimensions, and non-blank content.

## Troubleshooting

- **Port already in use:** Stop the existing process or choose another port. If changing the backend port, update the Vite proxy in `frontend/vite.config.js`.
- **Model evaluation unavailable:** Set `OPENROUTER_API_KEY` (or legacy `OPENAI_API_KEY`) in `backend/.env`, then restart the backend.
- **Frontend cannot reach backend:** Ensure the backend is running on port 8000 and Vite is proxying `/api`.
- **Tests fail after dependency changes:** Reinstall backend dependencies in a fresh virtual environment.

## Deploy on Render

This repository includes `render.yaml` for a two-service Render deployment.

### 1. Backend Web Service

- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`
- Environment variables:
  - `OPENROUTER_API_KEY` (secret)
  - `OPENROUTER_BASE_URL=https://openrouter.ai/api/v1`
  - `OPENROUTER_MODEL=google/gemma-4-31b-it:free`
  - `ALLOWED_ORIGINS=https://your-frontend-name.onrender.com`
  - `DATA_DIR=/data`
- Add a persistent disk:
  - Name: `floodrescue-data`
  - Mount path: `/data`
  - Size: 1 GB or more

The disk stores SQLite (`floodrescue.db`) and generated images. Without it, data is lost on redeploy/restart.

### 2. Frontend Static Site

- Root directory: `frontend`
- Build command: `npm ci && npm run build`
- Publish directory: `dist`
- Environment variable at build time:
  - `VITE_API_BASE=https://your-backend-name.onrender.com`

### 3. Deploy Steps

1. Push this repository to GitHub/GitLab.
2. In Render, choose **New → Blueprint** and select the repository.
3. Render will create both services from `render.yaml`.
4. After the frontend URL is known, update `ALLOWED_ORIGINS` on the backend to the exact frontend URL.
5. Redeploy the backend if you changed `ALLOWED_ORIGINS`.
6. Test:
   - `https://your-backend-name.onrender.com/health`
   - Open the frontend URL and generate a map.

### Notes

- Render free web services sleep when idle; first requests may be slow.
- Persistent disks require a paid Render plan.
- Evaluation requires a valid OpenRouter/OpenAI-compatible key. If the key is missing, evaluation returns `unavailable` instead of faking results.

## Question Types

Each generated task stores one question. The generator supports four fixed question families:

1. `accessibility` — Which houses can the ambulance reach?
2. `inaccessibility` — Which houses are completely inaccessible?
3. `bridge` — Is the bridge still usable?
4. `destination` — Can the ambulance reach House `{house}`? (`{house}` is substituted, for example `A`, `B`, or `C`)

Each question asks for JSON with `reachable_houses` / `unreachable_houses` / `bridge_usable` / `reachable` plus `reasoning_summary`. The answer is always scored against the NetworkX ground truth, never against the model.

## Checking the AI Answer

After running evaluation in the **Evaluate** tab, the UI shows:

- Status: `ok`, `error`, or `unavailable`
- Verdict: **Exact match**, **Partial match**, or **Incorrect**
- Metrics: exact set accuracy, precision, recall, F1, true positives, false positives, false negatives
- Side-by-side **Model answer** vs **Ground truth** chips
- Per-house table with ✅/❌
- Raw model response and normalized parsed output in a collapsible section

For manual comparison:

1. Load the same task in **Task Preview**.
2. Click **Reveal ground truth (dev)**.
3. Compare `reachable_houses` with the model’s normalized answer.

API equivalents:

- `POST /api/flood/evaluate` — run evaluation
- `GET /api/flood/tasks/{task_id}/ground-truth` — reveal ground truth
- `GET /api/flood/evaluations?task_id=...` — list past evaluations

If the model returns invalid JSON, evaluation is recorded as `invalid_json` with zero metrics. If no provider key is configured, evaluation is recorded as `unavailable`.

## UI Tabs

- **Generate**: choose difficulty, rotation, label density, and optional paired generation.
- **Task Preview**: searchable task list, load task, view image/question, reveal ground truth for development.
- **Evaluate**: choose or leave default model, run evaluation, inspect metrics/verdict/answer comparison.
- **Paired**: compare version A and version B, changed road, and reachable-house diff.
- **Analytics**: total maps, evaluations, average accuracy/precision/recall.

## Data and Storage

- SQLite database: `backend/data/floodrescue.db` (or `DATA_DIR/floodrescue.db`)
- Generated images: `backend/data/images` (or `DATA_DIR/images`)
- `DATA_DIR` can be overridden for persistent disks (for example `/data` on Render)
- Evaluation history is stored in SQLite.

## Evaluation Provider

- Provider: OpenRouter (OpenAI-compatible API)
- Preferred variables: `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`
- Legacy variables still supported: `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `VISION_MODEL`
- Default model: `google/gemma-4-31b-it:free`
- Free models can be rate-limited; evaluation tries fallback free vision models automatically.
- The API key is stored only in `backend/.env` (ignored by git) or host secrets.

## Project Layout

- `backend/` — FastAPI app, generation, graph, rendering, evaluation, tests.
- `frontend/` — React + Vite UI.
- `submission/` — Track 2 problem definition, pipeline, samples, and validation evidence.
- `flood_maps/` — 150 generated map images.
- `SETUP.md` — this guide.
