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

class SpatialAgentContext(BaseModel):
    id: str
    name: str
    species: Optional[str] = "Organism"
    color_theme: Optional[str] = "#10b981"
    position: Dict[str, float] = Field(default_factory=lambda: {"x": 0.0, "y": 0.0})
    health: float = 100.0
    energy: float = 80.0
    sapience: float = 10.0
    curiosity: float = 0.8
    fear: float = 0.1
    stability: float = 0.9
    known_axioms: List[str] = Field(default_factory=list)
    discovered_entities: List[str] = Field(default_factory=list)
    intent: str = "FORAGING"
    core_premise: Optional[str] = "Living organism in cyber terrarium"

class SpatialInteractRequest(BaseModel):
    speaker: SpatialAgentContext
    listener: SpatialAgentContext
    distance: float = 100.0
    shared_entities: List[str] = Field(default_factory=list)
    recent_dialogue: List[Dict[str, str]] = Field(default_factory=list)

class SpatialInteractResponse(BaseModel):
    speaker_message: str
    listener_response: str
    transferred_axioms: List[str] = Field(default_factory=list)
    shared_insight: str
    synergy_score: float = 0.85
    recommended_joint_action: Optional[str] = None

