from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, model_validator


class Difficulty(str, Enum):
    easy = "easy"
    medium = "medium"
    hard = "hard"


class RoadType(str, Enum):
    normal = "normal"
    flooded = "flooded"
    bridge = "bridge"
    closed_bridge = "closed_bridge"
    driveway = "driveway"


class RoadStatus(str, Enum):
    open = "open"
    flooded = "flooded"
    closed = "closed"


class GridSpec(BaseModel):
    rows: int = Field(ge=1)
    columns: int = Field(ge=1)


class RoadSegment(BaseModel):
    id: str
    from_node: str = Field(alias="from")
    to_node: str = Field(alias="to")
    type: RoadType
    status: RoadStatus = RoadStatus.open
    is_bridge: bool = False
    crosses_water: bool = False
    is_blocked: bool = False
    length: float = 1.0
    travel_time: float = 1.0

    model_config = {"populate_by_name": True}

    @model_validator(mode="after")
    def compute_blocked(self) -> "RoadSegment":
        if self.type in (RoadType.flooded, RoadType.closed_bridge):
            self.is_blocked = True
        if self.status in (RoadStatus.flooded, RoadStatus.closed):
            self.is_blocked = True
        return self


class HouseSpec(BaseModel):
    id: str
    access_node: str


class ShelterSpec(BaseModel):
    id: str
    access_node: str
    capacity: int = Field(ge=1)


class DistrictSpec(BaseModel):
    id: str
    name: str
    row_start: int
    row_end: int
    col_start: int
    col_end: int


class FloodZone(BaseModel):
    id: str
    level: str = "high"
    row_start: float
    row_end: float
    col_start: float
    col_end: float
    source: str = "flooded_road"


class VisualConfig(BaseModel):
    rotation: int = 0
    label_density: str = "normal"
    map_width: int = 800
    map_height: int = 800


class Scene(BaseModel):
    task_id: str
    seed: int
    difficulty: Difficulty
    grid: GridSpec
    hospital: Dict[str, Any]
    houses: List[HouseSpec]
    roads: List[RoadSegment]
    nodes: List[str] = []
    flood_zones: List[FloodZone] = []
    rivers: List[Dict[str, Any]] = []
    bridges: List[str] = []
    shelters: List[ShelterSpec] = []
    districts: List[DistrictSpec] = []
    visual_config: VisualConfig = VisualConfig()
    paired: Optional[Dict[str, Any]] = None
    metadata: Dict[str, Any] = {}


class TaskQuestion(BaseModel):
    task_id: str
    question_type: str = "accessibility"
    question: str
    expected_format: str = '{"reachable_houses": ["A", "B"], "reasoning_summary": "..."}'


class GroundTruth(BaseModel):
    task_id: str
    reachable_houses: List[str]
    unreachable_houses: List[str]
    reachable_house_count: int
    unreachable_house_count: int
    shortest_paths: Dict[str, List[str]] = {}
    changed_edge_id: Optional[str] = None


class EvaluationResult(BaseModel):
    task_id: str
    model_name: str
    raw_response: str
    normalized_response: Optional[Dict[str, Any]] = None
    reachable_houses: List[str] = []
    exact_set_accuracy: float = 0.0
    precision: float = 0.0
    recall: float = 0.0
    f1: float = 0.0
    per_house: Dict[str, bool] = {}
    paired_consistency: Optional[float] = None
    latency_ms: float = 0.0
    status: str = "ok"
    error: Optional[str] = None
