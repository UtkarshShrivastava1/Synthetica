from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional

class SpatialObjectInfo(BaseModel):
    id: str
    name: str
    type: str
    distance: float
    bearing: float
    signature: str

class SpatialReflectRequest(BaseModel):
    agent_id: str = Field(default="Observer-A", description="Active agent identifier")
    core_premise: str = Field(default="Primitive Foundational Awakening Instinct", description="Baseline instinct/premise")
    position: Dict[str, float] = Field(default_factory=lambda: {"x": 0.0, "y": 0.0}, description="Agent 2D coordinates")
    perceived_objects: List[SpatialObjectInfo] = Field(default_factory=list, description="Objects currently inside sensory FOV")
    internal_state: Dict[str, float] = Field(
        default_factory=lambda: {"curiosity": 0.8, "fear": 0.1, "stability": 0.9},
        description="Internal vital meters"
    )
    recent_axioms: List[str] = Field(default_factory=list, description="Previously discovered spatial axioms")

class SpatialReflectResponse(BaseModel):
    monologue: str = Field(..., description="Inner conscious voice reflecting on the 2D spatial surroundings")
    new_axiom: str = Field(..., description="A discovered fundamental truth or rule regarding this physical reality")
    delta_state: Dict[str, float] = Field(
        default_factory=lambda: {"curiosity": 0.0, "fear": 0.0, "stability": 0.0},
        description="Changes to internal drives"
    )
    recommended_action: Dict[str, Any] = Field(
        default_factory=lambda: {"action": "EXPLORE", "target_id": None, "reason": "Seeking new spatial boundaries"},
        description="Recommended motor intent"
    )
