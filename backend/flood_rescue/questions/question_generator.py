from __future__ import annotations

from typing import Dict

TEMPLATES = {
    "accessibility": "An ambulance starts at the hospital. Which houses can it still reach using available roads without crossing flooded or closed road segments? Respond with JSON: {\"reachable_houses\": [...], \"reasoning_summary\": \"...\"}.",
    "inaccessibility": "Which houses are completely inaccessible from the hospital because of flooded or closed roads? Respond with JSON: {\"unreachable_houses\": [...], \"reasoning_summary\": \"...\"}.",
    "bridge": "Is the bridge connecting the road sections still usable? Respond with JSON: {\"bridge_usable\": true/false, \"reasoning_summary\": \"...\"}.",
    "destination": "Can the ambulance reach House {house} without crossing a blocked road? Respond with JSON: {\"reachable\": true/false, \"reasoning_summary\": \"...\"}.",
}


def generate_question(scene, question_type: str = "accessibility", house: str = "A") -> Dict[str, str]:
    if question_type == "destination":
        q = TEMPLATES["destination"].replace("{house}", house)
    else:
        q = TEMPLATES.get(question_type, TEMPLATES["accessibility"])
    return {"question_type": question_type, "question": q}
