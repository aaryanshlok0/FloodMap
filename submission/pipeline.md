# Generation Pipeline

## Overview

```text
seed + config
  -> scene generation
  -> graph construction
  -> ground truth computation
  -> question generation
  -> image rendering
  -> task packaging
  -> optional model evaluation
  -> validation
```

## Steps

### 1. Scene Generation

Module: `backend/flood_rescue/generator/map_generator.py`

- Accepts seed, difficulty, grid size, counts, rotation, and visual dimensions.
- Creates rivers, grid roads, bridges, driveways, houses, hospital, and flooded roads.
- Uses deterministic Python `random.Random(seed)`.

### 2. Graph Construction

Module: `backend/flood_rescue/graph/graph_builder.py`

- Creates a NetworkX graph from scene nodes and roads.
- Excludes blocked roads unless explicitly requested.
- Adds house and hospital access nodes.

### 3. Ground Truth Computation

Module: `backend/flood_rescue/graph/graph_builder.py`

- Computes connected components from the hospital access node.
- Labels houses reachable or unreachable.
- Computes shortest paths to reachable houses.

### 4. Question Generation

Module: `backend/flood_rescue/questions/question_generator.py`

- Selects a question template by type.
- Supports accessibility, inaccessibility, destination, and paired counterfactual questions.

### 5. Image Rendering

Module: `backend/flood_rescue/renderer/map_renderer.py`

- Renders the scene with Pillow.
- Draws roads, rivers, bridges, houses, hospital, labels, legend, title, and north arrow.
- Applies optional rotation.

### 6. Task Packaging

Module: `backend/app.py`, `submission/build_samples.py`

- Stores task ID, seed, difficulty, configuration, question, ground truth, scene, and image.
- Model-facing payloads exclude ground truth.

### 7. Model Evaluation

Module: `backend/app.py`, `backend/flood_rescue/evaluation/*`

- Encodes the image as base64.
- Sends image plus question to an OpenAI-compatible vision model.
- Parses JSON responses.
- Scores exact-set accuracy, precision, recall, F1, and per-house correctness.
- Records unavailable provider status honestly instead of fabricating results.

### 8. Paired Counterfactual Generation

Module: `backend/flood_rescue/generator/paired_generator.py`

- Generates a base map.
- Finds one open road whose flooding changes the reachable house set.
- Produces two maps differing by that single road.
- Computes ground truth for both.

### 9. Validation

Modules: `backend/tests/`, `submission/validate_samples.py`

- Unit tests for graph logic, determinism, IDs, parsing, scoring, and rendering.
- Image validation for file integrity and non-blank content.
- Sample-task validation for JSON validity, image loading, ground-truth recomputation, and answer consistency.

## Key Files

- `backend/flood_rescue/generator/map_generator.py`
- `backend/flood_rescue/generator/paired_generator.py`
- `backend/flood_rescue/graph/graph_builder.py`
- `backend/flood_rescue/questions/question_generator.py`
- `backend/flood_rescue/renderer/map_renderer.py`
- `backend/flood_rescue/evaluation/response_parser.py`
- `backend/flood_rescue/evaluation/scoring.py`
- `backend/app.py`
- `backend/tests/`
