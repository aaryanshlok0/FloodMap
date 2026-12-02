# Validation Evidence

## Automated Tests

Command:

```bash
cd backend
python -m pytest -q
```

Result:

```text
17 passed in 1.25s
```

Saved output: `submission/validation/pytest_output.txt`.

Coverage includes:

- Graph reachability.
- Bridge traversal rules.
- Deterministic generation.
- Unique IDs.
- Paired task generation.
- Response parsing.
- Scoring metrics.
- Rendering smoke test.

## Generated Image Folder

Folder: `flood_maps/`

Validation result:

- 150 PNG files.
- All files open successfully.
- Dimensions: 700x700 (38), 800x800 (38), 900x900 (37), 1000x1000 (37).
- All images have substantial pixel variety; none are blank.
- Images were visually inspected for map content, labels, legend, and title.

## Sample Task Validation

Command:

```bash
python submission/validate_samples.py
```

Result: all sample checks passed.

Validated tasks:

- `task_accessibility_easy`
- `task_destination_hard`
- `task_paired_counterfactual_A`
- `task_paired_counterfactual_B`

Checks per task:

- `task.json` parses as JSON.
- `image.png` opens and is non-empty.
- Question is present.
- Ground truth recomputes from the embedded scene.
- Recomputed ground truth exactly matches stored ground truth.
- Expected answer is consistent with ground truth.

Machine-readable result: `submission/validation/validation_results.json`.

## Paired Counterfactual Evidence

The paired sample tasks differ by exactly one flooded road. Their reachable house sets differ, confirming that the counterfactual change affects the ground truth.

## Provider Availability

The evaluation endpoint records `unavailable` when `OPENAI_API_KEY` is missing. It does not fabricate model responses or metrics. When configured, it performs a real vision-model call and stores latency, raw response, normalized response, and metrics.

## Known Limitation

Rotated maps currently rotate the entire rendered image, including text and legend. This keeps geometry consistent but can make labels vertical or upside-down. All included sample tasks use rotation 0, so this does not affect the submitted samples. Future work should rotate map geometry while keeping text upright.
