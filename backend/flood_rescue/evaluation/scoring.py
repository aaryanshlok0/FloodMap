from __future__ import annotations

from typing import Dict, List, Optional


def score_prediction(predicted: List[str], truth: List[str], valid_ids: Optional[set] = None) -> Dict[str, Any]:
    pred_set = set(predicted or [])
    truth_set = set(truth or [])
    if valid_ids is not None:
        pred_set = {p for p in pred_set if p in valid_ids}

    tp = len(pred_set & truth_set)
    fp = len(pred_set - truth_set)
    fn = len(truth_set - pred_set)

    precision = tp / (tp + fp) if (tp + fp) > 0 else (1.0 if not truth_set else 0.0)
    recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    exact = (pred_set == truth_set)

    per_house = {}
    all_ids = sorted(truth_set | pred_set)
    if valid_ids:
        all_ids = sorted(valid_ids)
    for hid in all_ids:
        per_house[hid] = (hid in pred_set) == (hid in truth_set)

    return {
        "exact_set_accuracy": 1.0 if exact else 0.0,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "true_positives": tp,
        "false_positives": fp,
        "false_negatives": fn,
        "per_house": per_house,
    }


def paired_consistency(score_a: Dict[str, Any], score_b: Dict[str, Any], changed_edge: str) -> float:
    # 1.0 if both exact, else 0.0 (simple); could be richer
    if score_a.get("exact_set_accuracy", 0) == 1.0 and score_b.get("exact_set_accuracy", 0) == 1.0:
        return 1.0
    return 0.0
