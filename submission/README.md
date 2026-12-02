# FloodRescue — Innodata Track 2 Visual Task Factory Submission

FloodRescue is a synthetic visual reasoning task family for flood-rescue logistics. Each task is a top-down map image plus a question whose answer is derived from graph reachability over unblocked roads.

## Package Contents

- `problem_definition.md` — task family, visual domain, validity rules, and answer format.
- `pipeline.md` — end-to-end generation pipeline and module map.
- `validation_evidence.md` — tests, image validation, and sample-task validation.
- `build_samples.py` — reproducible generator for the included sample tasks.
- `validate_samples.py` — validator for the included sample tasks.
- `sample_tasks/` — four complete task bundles.
- `validation/` — pytest output and machine-readable validation results.

## Sample Tasks

| Task | Type | Difficulty | Image Size |
|---|---|---:|---:|
| `task_accessibility_easy` | Accessibility set | easy | 800x800 |
| `task_destination_hard` | Single-destination boolean | hard | 900x900 |
| `task_paired_counterfactual_A` | Paired counterfactual (base) | medium | 800x800 |
| `task_paired_counterfactual_B` | Paired counterfactual (modified) | medium | 800x800 |

Each task bundle contains `image.png` and `task.json`. The JSON includes the question, expected answer, ground truth, full scene metadata, and generation parameters.
