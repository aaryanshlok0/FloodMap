import base64
import io
import os
import time
import uuid
from typing import Any, Dict, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import sys
sys.path.insert(0, os.path.dirname(__file__))

try:
    from dotenv import load_dotenv
    load_dotenv(override=True)
except Exception:
    pass

from db import init_db, save_task, get_task, list_tasks, save_evaluation, get_evaluations, analytics
from flood_rescue.generator.map_generator import generate_scene
from flood_rescue.generator.paired_generator import generate_pair
from flood_rescue.graph.graph_builder import ground_truth
from flood_rescue.questions.question_generator import generate_question
from flood_rescue.renderer.map_renderer import render_to_bytes, render_to_file
from flood_rescue.evaluation.response_parser import parse_response
from flood_rescue.evaluation.scoring import score_prediction, paired_consistency
from flood_rescue.schemas.scene import Difficulty

DATA_DIR = os.environ.get("DATA_DIR", os.path.join(os.path.dirname(__file__), "data"))
IMAGES_DIR = os.path.join(DATA_DIR, "images")
os.makedirs(IMAGES_DIR, exist_ok=True)


def _env(*names, default=""):
    """Read the first non-empty environment variable from a list of names."""
    for name in names:
        value = os.environ.get(name)
        if value:
            return value
    return default


def llm_api_key() -> str:
    return _env("OPENROUTER_API_KEY", "OPENAI_API_KEY", "LLM_API_KEY")


def llm_base_url() -> str:
    return _env("OPENROUTER_BASE_URL", "OPENAI_BASE_URL", "LLM_BASE_URL", default="https://openrouter.ai/api/v1")


def llm_model(default: str = "google/gemma-4-31b-it:free") -> str:
    return _env("OPENROUTER_MODEL", "VISION_MODEL", "LLM_MODEL", default=default)


FALLBACK_MODELS = [
    "google/gemma-4-31b-it:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "google/gemma-4-26b-a4b-it:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
]


def model_candidates(requested: Optional[str] = None):
    if requested:
        return [requested]
    primary = llm_model()
    out = [primary]
    for model in FALLBACK_MODELS:
        if model not in out:
            out.append(model)
    return out
init_db()

app = FastAPI(title="FloodRescue API")
allowed_origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


class GenerateRequest(BaseModel):
    difficulty: str = "medium"
    seed: Optional[int] = None
    num_houses: Optional[int] = None
    num_bridges: Optional[int] = None
    num_flooded: Optional[int] = None
    rotation: int = 0
    label_density: Optional[str] = None
    grid_rows: Optional[int] = None
    grid_cols: Optional[int] = None
    question_type: str = "accessibility"
    map_width: int = 800
    map_height: int = 800


class PairedRequest(GenerateRequest):
    pass


class EvaluateRequest(BaseModel):
    task_id: str
    model_name: Optional[str] = None


def _seed(req_seed):
    if req_seed is None:
        return int(time.time() * 1000) % 1000000
    return int(req_seed)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/flood/generate")
def generate(req: GenerateRequest):
    if req.grid_rows is not None and req.grid_rows < 3:
        raise HTTPException(400, "Grid rows must be at least 3")
    if req.grid_cols is not None and req.grid_cols < 3:
        raise HTTPException(400, "Grid columns must be at least 3")
    seed = _seed(req.seed)
    scene = generate_scene(
        seed=seed,
        difficulty=req.difficulty,
        grid_rows=req.grid_rows,
        grid_cols=req.grid_cols,
        num_houses=req.num_houses,
        num_bridges=req.num_bridges,
        num_flooded=req.num_flooded,
        rotation=req.rotation,
        label_density=req.label_density,
        map_width=req.map_width,
        map_height=req.map_height,
        task_id=f"flood_{seed}",
    )
    gt = ground_truth(scene)
    q = generate_question(scene, req.question_type)
    scene.visual_config.rotation = req.rotation
    img_path = os.path.join(IMAGES_DIR, f"{scene.task_id}.png")
    render_to_file(scene, img_path)
    task = {
        "task_id": scene.task_id,
        "seed": seed,
        "difficulty": req.difficulty,
        "config": req.model_dump(),
        "scene": scene.model_dump(by_alias=True),
        "image_path": img_path,
        "question": q["question"],
        "question_type": q["question_type"],
        "ground_truth": gt,
    }
    save_task(task)
    return {
        "task_id": scene.task_id,
        "seed": seed,
        "difficulty": req.difficulty,
        "question": q["question"],
        "question_type": q["question_type"],
        "image_url": f"/api/flood/image/{scene.task_id}",
    }


@app.post("/api/flood/generate-paired")
def generate_paired(req: PairedRequest):
    if req.grid_rows is not None and req.grid_rows < 3:
        raise HTTPException(400, "Grid rows must be at least 3")
    if req.grid_cols is not None and req.grid_cols < 3:
        raise HTTPException(400, "Grid columns must be at least 3")
    seed = _seed(req.seed)
    scene_a, scene_b, edge_id, orig, mod, gt_a, gt_b = generate_pair(
        seed=seed,
        difficulty=req.difficulty,
        num_houses=req.num_houses,
        num_bridges=req.num_bridges,
        num_flooded=req.num_flooded,
        rotation=req.rotation,
        label_density=req.label_density,
        grid_rows=req.grid_rows,
        grid_cols=req.grid_cols,
        map_width=req.map_width,
        map_height=req.map_height,
    )
    # render both
    for s in (scene_a, scene_b):
        s.visual_config.rotation = req.rotation
        render_to_file(s, os.path.join(IMAGES_DIR, f"{s.task_id}.png"))
    q = generate_question(scene_a, "accessibility")
    for s, gt in ((scene_a, gt_a), (scene_b, gt_b)):
        task = {
            "task_id": s.task_id,
            "seed": seed,
            "difficulty": req.difficulty,
            "config": req.model_dump(),
            "scene": s.model_dump(by_alias=True),
            "image_path": os.path.join(IMAGES_DIR, f"{s.task_id}.png"),
            "question": q["question"],
            "question_type": "accessibility",
            "ground_truth": gt,
            "paired_task_id": scene_b.task_id if s is scene_a else scene_a.task_id,
            "changed_edge_id": edge_id,
            "original_status": orig,
            "modified_status": mod,
        }
        save_task(task)
    return {
        "pair_id": f"pair_{seed}",
        "task_a": scene_a.task_id,
        "task_b": scene_b.task_id,
        "changed_edge_id": edge_id,
        "original_status": orig,
        "modified_status": mod,
        "image_a_url": f"/api/flood/image/{scene_a.task_id}",
        "image_b_url": f"/api/flood/image/{scene_b.task_id}",
        "question": q["question"],
        "ground_truth_a": gt_a["reachable_houses"],
        "ground_truth_b": gt_b["reachable_houses"],
    }


@app.get("/api/flood/image/{task_id}")
def image(task_id: str):
    path = os.path.join(IMAGES_DIR, f"{task_id}.png")
    if not os.path.exists(path):
        raise HTTPException(404, "image not found")
    return FileResponse(path, media_type="image/png")


@app.get("/api/flood/tasks/{task_id}")
def get_task_endpoint(task_id: str, reveal: bool = False):
    t = get_task(task_id, include_ground_truth=reveal)
    if not t:
        raise HTTPException(404, "task not found")
    # strip scene? keep scene but maybe no ground truth
    if not reveal:
        t.pop("ground_truth", None)
        t.pop("ground_truth_json", None)
    return t


@app.get("/api/flood/tasks/{task_id}/ground-truth")
def reveal_gt(task_id: str):
    t = get_task(task_id, include_ground_truth=True)
    if not t:
        raise HTTPException(404, "task not found")
    return {"task_id": task_id, "ground_truth": t["ground_truth"]}


@app.get("/api/flood/tasks")
def list_tasks_endpoint():
    return {"tasks": list_tasks()}


@app.post("/api/flood/evaluate")
def evaluate(req: EvaluateRequest):
    t = get_task(req.task_id, include_ground_truth=True)
    if not t:
        raise HTTPException(404, "task not found")
    gt = t["ground_truth"]
    truth = gt["reachable_houses"]
    valid_ids = set(h["id"] for h in t["scene"].get("houses", []))
    # load image
    img_path = t["image_path"]
    with open(img_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode()
    api_key = llm_api_key()
    base_url = llm_base_url()
    candidates = model_candidates(req.model_name)
    model = candidates[0]
    if not api_key:
        ev = {
            "eval_id": str(uuid.uuid4()),
            "task_id": req.task_id,
            "model_name": model,
            "raw_response": "",
            "normalized": {},
            "metrics": {},
            "latency_ms": 0,
            "status": "unavailable",
            "error": "No vision model provider configured (OPENROUTER_API_KEY missing).",
        }
        save_evaluation(ev)
        return ev
    from openai import OpenAI
    client = OpenAI(api_key=api_key, base_url=base_url)
    last_error = None
    attempted = model
    for candidate in candidates:
        attempted = candidate
        try:
            start = time.time()
            resp = client.chat.completions.create(
                model=candidate,
                messages=[
                    {"role": "system", "content": "You are a vision assistant. Return only JSON."},
                    {"role": "user", "content": [
                        {"type": "text", "text": t["question"] + "\nReturn JSON with reachable_houses and reasoning_summary."},
                        {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}},
                    ]},
                ],
                max_tokens=1000,
                extra_body={"reasoning": {"effort": "none"}},
            )
            latency = (time.time() - start) * 1000
            raw = resp.choices[0].message.content or ""
            parsed = parse_response(raw, valid_ids)
            metrics = score_prediction(parsed["reachable_houses"], truth, valid_ids)
            ev = {
                "eval_id": str(uuid.uuid4()),
                "task_id": req.task_id,
                "model_name": candidate,
                "raw_response": raw,
                "normalized": parsed,
                "metrics": metrics,
                "latency_ms": latency,
                "status": "ok",
                "error": parsed.get("error"),
            }
            save_evaluation(ev)
            return ev
        except Exception as e:
            last_error = e
            continue
    ev = {
        "eval_id": str(uuid.uuid4()),
        "task_id": req.task_id,
        "model_name": attempted,
        "raw_response": "",
        "normalized": {},
        "metrics": {},
        "latency_ms": 0,
        "status": "error",
        "error": str(last_error),
    }
    save_evaluation(ev)
    return ev


@app.get("/api/flood/evaluations")
def evals(task_id: Optional[str] = None):
    return {"evaluations": get_evaluations(task_id)}


@app.get("/api/flood/analytics")
def analytics_endpoint():
    return analytics()


@app.get("/api/flood/models")
def models():
    api_key = llm_api_key()
    return {
        "configured": bool(api_key),
        "default_model": llm_model(),
        "base_url": llm_base_url(),
    }
