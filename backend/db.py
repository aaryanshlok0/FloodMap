import json
import os
import sqlite3
import time
import uuid

DATA_DIR = os.environ.get("DATA_DIR", os.path.join(os.path.dirname(__file__), "data"))
DB_PATH = os.path.join(DATA_DIR, "floodrescue.db")
os.makedirs(DATA_DIR, exist_ok=True)


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_conn()
    cur = conn.cursor()
    cur.execute("""
    CREATE TABLE IF NOT EXISTS tasks (
        task_id TEXT PRIMARY KEY,
        seed INTEGER,
        difficulty TEXT,
        config_json TEXT,
        scene_json TEXT,
        image_path TEXT,
        question TEXT,
        question_type TEXT,
        ground_truth_json TEXT,
        paired_task_id TEXT,
        changed_edge_id TEXT,
        original_status TEXT,
        modified_status TEXT,
        created_at REAL
    )
    """)
    cur.execute("""
    CREATE TABLE IF NOT EXISTS evaluations (
        eval_id TEXT PRIMARY KEY,
        task_id TEXT,
        model_name TEXT,
        raw_response TEXT,
        normalized_json TEXT,
        metrics_json TEXT,
        latency_ms REAL,
        status TEXT,
        error TEXT,
        created_at REAL
    )
    """)
    conn.commit()
    conn.close()


def save_task(task: dict):
    conn = get_conn()
    conn.execute("""
    INSERT OR REPLACE INTO tasks
    (task_id, seed, difficulty, config_json, scene_json, image_path, question, question_type, ground_truth_json,
     paired_task_id, changed_edge_id, original_status, modified_status, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    """, (
        task["task_id"], task.get("seed"), task.get("difficulty"), json.dumps(task.get("config", {})),
        json.dumps(task.get("scene", {})), task.get("image_path"), task.get("question"),
        task.get("question_type"), json.dumps(task.get("ground_truth", {})),
        task.get("paired_task_id"), task.get("changed_edge_id"), task.get("original_status"),
        task.get("modified_status"), time.time(),
    ))
    conn.commit()
    conn.close()


def get_task(task_id: str, include_ground_truth: bool = False):
    conn = get_conn()
    row = conn.execute("SELECT * FROM tasks WHERE task_id=?", (task_id,)).fetchone()
    conn.close()
    if not row:
        return None
    t = dict(row)
    t["config"] = json.loads(t["config_json"] or "{}")
    t["scene"] = json.loads(t["scene_json"] or "{}")
    t["ground_truth"] = json.loads(t["ground_truth_json"] or "{}") if include_ground_truth else None
    if not include_ground_truth:
        t.pop("ground_truth_json", None)
    return t


def list_tasks(limit: int = 100):
    conn = get_conn()
    rows = conn.execute("SELECT task_id, seed, difficulty, image_path, question, question_type, paired_task_id, changed_edge_id, created_at FROM tasks ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def save_evaluation(ev: dict):
    conn = get_conn()
    conn.execute("""
    INSERT INTO evaluations (eval_id, task_id, model_name, raw_response, normalized_json, metrics_json, latency_ms, status, error, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)
    """, (
        ev["eval_id"], ev["task_id"], ev["model_name"], ev.get("raw_response", ""),
        json.dumps(ev.get("normalized", {})), json.dumps(ev.get("metrics", {})),
        ev.get("latency_ms", 0), ev.get("status", "ok"), ev.get("error"),
        time.time(),
    ))
    conn.commit()
    conn.close()


def get_evaluations(task_id: str = None):
    conn = get_conn()
    if task_id:
        rows = conn.execute("SELECT * FROM evaluations WHERE task_id=? ORDER BY created_at DESC", (task_id,)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM evaluations ORDER BY created_at DESC LIMIT 200").fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d["normalized"] = json.loads(d["normalized_json"] or "{}")
        d["metrics"] = json.loads(d["metrics_json"] or "{}")
        out.append(d)
    return out


def analytics():
    conn = get_conn()
    total_tasks = conn.execute("SELECT COUNT(*) c FROM tasks").fetchone()["c"]
    total_evals = conn.execute("SELECT COUNT(*) c FROM evaluations").fetchone()["c"]
    rows = conn.execute("SELECT metrics_json FROM evaluations").fetchall()
    conn.close()
    accs = []
    precisions = []
    recalls = []
    for r in rows:
        m = json.loads(r["metrics_json"] or "{}")
        accs.append(m.get("exact_set_accuracy", 0))
        precisions.append(m.get("precision", 0))
        recalls.append(m.get("recall", 0))
    def avg(x):
        return sum(x) / len(x) if x else 0.0
    return {
        "total_maps": total_tasks,
        "total_questions": total_tasks,
        "total_evaluations": total_evals,
        "avg_exact_set_accuracy": avg(accs),
        "avg_precision": avg(precisions),
        "avg_recall": avg(recalls),
    }
