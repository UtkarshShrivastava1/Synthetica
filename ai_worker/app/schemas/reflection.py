from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List

class ReflectRequest(BaseModel):
    agent_id: str = Field(..., description="Active speaking agent identifier")
    core_premise: str = Field(..., description="Baseline foundational premise")
    incoming_message: str = Field(..., description="Counterpart's statement this turn")
    agent_response: str = Field(..., description="Agent's generated response this turn")
    epistemic_rules: Optional[Dict[str, Any]] = Field(default=None, description="Active epistemic constraints to referee against")
    active_axioms: Optional[List[Dict[str, Any]]] = Field(default=None, description="Existing axioms eligible for adversarial challenge/deprecation")

class AxiomChallenge(BaseModel):
    targetTurnIndex: int
    action: str = Field(..., description="challenge | deprecate | none")
    reason: str = ""

class ReflectResponse(BaseModel):
    insight: str = Field(..., description="1-2 sentences stating the specific logical argument or concession adopted")
    deltaStance: str = Field(..., description="Description of how the current stance differs from the baseline premise")
    convergenceScore: float = Field(..., ge=0.0, le=1.0, description="Consensus metric between 0.0 and 1.0")
    noveltyScore: float = Field(default=0.7, ge=0.0, le=1.0, description="Automated referee novelty score")
    rigorScore: float = Field(default=0.7, ge=0.0, le=1.0, description="Automated referee logical rigor score")
    ruleCompliance: bool = Field(default=True, description="Whether the response satisfied active epistemic rules")
    refereeCritique: str = Field(default="", description="Brief automated referee note on quality and rule adherence")
    axiomChallenge: Optional[AxiomChallenge] = Field(default=None, description="Optional adversarial challenge to an earlier axiom")
