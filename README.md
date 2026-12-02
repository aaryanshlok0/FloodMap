# FloodRescue — Visual Reasoning Benchmark

## Backend
```
cd backend
pip install -r requirements.txt  # or install deps manually
python -m uvicorn app:app --host 127.0.0.1 --port 8000
```
Required env: OPENAI_API_KEY (optional, for model eval), OPENAI_BASE_URL, VISION_MODEL.

## Frontend
```
cd frontend
npm install
npm run dev
```
Opens at http://localhost:5173, proxies /api to backend.

## Tests
```
cd backend
python -m pytest -q
```
