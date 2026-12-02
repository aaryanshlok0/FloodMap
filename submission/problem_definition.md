# Problem Definition

## Track

Innodata AI Hackathon, Track 2: Visual Task Factory.

## Task Family

FloodRescue generates synthetic flood-rescue map images and corresponding questions that require visual and logical reasoning. A model receives only the rendered map image and a natural-language question. It must infer which locations remain reachable from a hospital under flood and road-closure constraints.

## Image Domain

Top-down 2D road-network maps. Each image contains:

- A rectangular grid of intersections.
- Normal roads as dark gray lines.
- Flooded roads as blue lines.
- Rivers as horizontal or vertical blue bands.
- Bridges as brown connectors over rivers.
- Closed bridges as gray connectors marked with a red `X`.
- Houses as labeled tan squares.
- A hospital as a red square with a white cross.
- A legend identifying road and bridge states.
- A title and north arrow.

## Question Types

1. **Accessibility:** Which houses can the ambulance reach from the hospital?
2. **Inaccessibility:** Which houses are unreachable from the hospital?
3. **Destination:** Can the ambulance reach a specific named house?
4. **Paired counterfactual:** How does the reachable set change when one critical road is flooded?

## Answer Format

Answers are JSON objects. Examples:

```json
{"reachable_houses": ["A", "C"], "reasoning_summary": "..."}
{"unreachable_houses": ["B"], "reasoning_summary": "..."}
{"reachable": true, "reasoning_summary": "..."}
```

## Ground Truth

Ground truth is computed structurally with NetworkX over the generated scene graph. Blocked roads (`flooded` or `closed_bridge`) are excluded. The hospital access node is the source, and house access nodes are targets. Open bridges over water remain traversable unless explicitly closed or flooded.

Ground truth includes:

- Reachable house IDs.
- Unreachable house IDs.
- Counts.
- Shortest paths from hospital to each reachable house.

## Difficulty and Variation

Difficulty controls grid size, house count, bridge count, river count, flooded-road count, and label density. Additional variation comes from:

- Random seed.
- Grid dimensions.
- Rotation.
- Map dimensions.
- Paired single-road counterfactual changes.

## Determinism

Given the same seed and configuration, the generator produces the same scene and image. This supports reproducible benchmark tasks and regression testing.

## Validity Rules

A task is valid only when:

- The question and answer are verifiable from the visible image.
- House labels are visible.
- Road, flood, and bridge states are visually distinguishable.
- The legend explains the visual encoding.
- The ground truth is derived from the scene graph, not from a vision model.
- The model never receives scene JSON, graph data, or answers.

## Anti-Shortcut Considerations

- Questions use semantic labels rather than hidden coordinates.
- Paired tasks test whether a model responds to a single changed road.
- Ground truth is never exposed in the model-facing task payload.
- Evaluation records parse failures separately from reasoning failures.
