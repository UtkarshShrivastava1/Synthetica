from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class PerceivedEntityDTO(BaseModel):
    id: str
    kind: str  # 'nutrient' | 'hazard' | 'beacon' | 'artifact' | 'organism'
    name: str
    distance: float
    bearing_deg: float
    symbol: Optional[str] = None
    energy: Optional[float] = None
    trust_score: Optional[float] = None


class RecalledBeliefDTO(BaseModel):
    id: str
    text: str
    confidence: float
    source: str


class PredictionErrorDTO(BaseModel):
    metric: str
    expected_delta: float
    actual_delta: float
    error: float


class OrganismSnapshotDTO(BaseModel):
    id: str
    name: str
    generation: int = 1
    position: Dict[str, float]
    vitals: Dict[str, float]
    traits: Dict[str, float]
    core_premise: str = ""


class CognitionReflectRequest(BaseModel):
    organism: OrganismSnapshotDTO
    perceived_entities: List[PerceivedEntityDTO] = Field(default_factory=list)
    recalled_beliefs: List[RecalledBeliefDTO] = Field(default_factory=list)
    last_prediction_error: Optional[PredictionErrorDTO] = None
    prompt_mode: Literal["minimal", "guided"] = "guided"
    max_words: int = 60


class CognitionReflectResponse(BaseModel):
    observation: str
    prediction: Optional[Dict[str, Any]] = None
    belief_update: Dict[str, Any] = Field(
        default_factory=lambda: {"text": "", "action": "none", "target_belief_id": None}
    )
    world_action: Dict[str, Any] = Field(
        default_factory=lambda: {"type": "EXPLORE", "params": {}}
    )
    source: str = "gemini"


class CognitionUtterRequest(BaseModel):
    speaker: OrganismSnapshotDTO
    listener_id: str
    listener_name: str
    distance: float
    trust_to_listener: float = 0.0
    perceived_entities: List[PerceivedEntityDTO] = Field(default_factory=list)
    recalled_beliefs: List[RecalledBeliefDTO] = Field(default_factory=list)
    prompt_mode: Literal["minimal", "guided"] = "guided"
    signaling_mode: Literal["natural", "symbolic"] = "natural"
    symbolic_alphabet: List[str] = Field(default_factory=lambda: ["A0", "A1", "B0", "B1", "C0", "C1"])
    max_words: int = 50


class CognitionUtterResponse(BaseModel):
    message: str
    offered_belief_text: Optional[str] = None
    energy_offer: float = 0.0
    source: str = "gemini"


class CognitionRespondRequest(BaseModel):
    listener: OrganismSnapshotDTO
    speaker_id: str
    speaker_name: str
    incoming_message: str
    offered_belief_text: Optional[str] = None
    energy_offer: float = 0.0
    distance: float
    trust_to_speaker: float = 0.0
    perceived_entities: List[PerceivedEntityDTO] = Field(default_factory=list)
    recalled_beliefs: List[RecalledBeliefDTO] = Field(default_factory=list)
    prompt_mode: Literal["minimal", "guided"] = "guided"
    signaling_mode: Literal["natural", "symbolic"] = "natural"
    symbolic_alphabet: List[str] = Field(default_factory=lambda: ["A0", "A1", "B0", "B1", "C0", "C1"])
    max_words: int = 50


class CognitionRespondResponse(BaseModel):
    message: str
    accept_offered_belief: bool = False
    counter_belief_text: Optional[str] = None
    energy_offer: float = 0.0
    trust_delta: float = 0.0
    source: str = "gemini"
