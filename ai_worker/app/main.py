import os
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv(override=True)

from .config import GEMINI_API_KEY, DELIBERATION_MODEL, REFLECTION_MODEL, EMBEDDING_MODEL
from .schemas.embedding import EmbedRequest, EmbedResponse
from .schemas.deliberation import (
    DeliberateRequest,
    DeliberateResponse,
    ArenaBidRequest,
    ArenaBidResponse,
    SessionAnalysisRequest,
    GenerateScenarioRequest,
    GenerateLoreRequest,
    ValidateMechanicRequest,
)
from .schemas.reflection import ReflectRequest, ReflectResponse
from .schemas.spatial import (
    SpatialReflectRequest,
    SpatialReflectResponse,
    SpatialInteractRequest,
    SpatialInteractResponse,
    SpatialUtterRequest,
    SpatialUtterResponse,
    SpatialRespondRequest,
    SpatialRespondResponse,
)
from .schemas.cognition import (
    CognitionReflectRequest,
    CognitionReflectResponse,
    CognitionUtterRequest,
    CognitionUtterResponse,
    CognitionRespondRequest,
    CognitionRespondResponse,
)
from .services.gemini_service import (
    generate_embedding,
    deliberate,
    arena_bid,
    reflect,
    spatial_reflect,
    spatial_interact,
    spatial_utter,
    spatial_respond,
    analyze_session_story,
    generate_scenario_spec,
    generate_world_lore,
    validate_emergent_mechanic,
    get_model_health_status,
    set_runtime_default_model,
)
from .services.cognition_service import (
    cognition_reflect,
    cognition_utter,
    cognition_respond,
)

app = FastAPI(
    title="Synthetica AI Inference Microservice",
    description="Dedicated microservice for Gemini multi-agent deliberation, metacognitive reflection, spatial awareness, and vector embedding",
    version="1.0.0"
)

# Enable CORS for local development and gateway connectivity (explicit origins)
cors_origins = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5000,http://127.0.0.1:5000",
    ).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
@app.get("/api/health")
async def health_check():
    gemini_key_configured = bool(GEMINI_API_KEY)
    return {
        "status": "healthy",
        "service": "Synthetica AI Inference Microservice",
        "gemini_api_configured": gemini_key_configured,
        "deliberation_model": DELIBERATION_MODEL,
        "reflection_model": REFLECTION_MODEL,
        "embedding_model": EMBEDDING_MODEL,
    }


@app.get("/api/cognition/model-config")
async def api_get_model_config():
    return get_model_health_status()


@app.post("/api/cognition/model-config")
async def api_set_model_config(payload: dict):
    default_model = str(payload.get("defaultModel", "")).strip()
    return set_runtime_default_model(default_model)


@app.post("/api/embed", response_model=EmbedResponse)
async def api_embed(request: EmbedRequest):
    try:
        vec = await generate_embedding(request.text)
        return EmbedResponse(embedding=vec)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Embedding generation failed: {str(e)}")


@app.post("/api/arena-bid", response_model=ArenaBidResponse)
async def api_arena_bid(request: ArenaBidRequest):
    try:
        recent_turns_dict = [t.model_dump() for t in request.recent_turns]
        data = await arena_bid(
            agent_id=request.agent_id,
            core_premise=request.core_premise,
            private_brief=request.private_brief,
            public_world_state=request.public_world_state,
            recent_turns=recent_turns_dict,
            whispers=request.whispers,
            allowed_actions=request.allowed_actions,
            emergent_enabled=request.emergent_enabled,
        )
        return ArenaBidResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Arena bid failed: {str(e)}")


@app.post("/api/deliberate", response_model=DeliberateResponse)
async def api_deliberate(request: DeliberateRequest):
    try:
        recent_turns_dict = [t.model_dump() for t in request.recent_turns]
        result = await deliberate(
            agent_id=request.agent_id,
            core_premise=request.core_premise,
            retrieved_memories=request.retrieved_memories,
            recent_turns=recent_turns_dict,
            turn_index=request.turn_index,
            private_brief=request.private_brief,
            epistemic_rules=request.epistemic_rules,
            roster=request.roster,
            active_axioms=request.active_axioms,
            model_name=request.model_name,
            temperature=request.temperature,
            prompt_mode=request.prompt_mode,
            intent=request.intent or "SPEAK",
            public_world_state=request.public_world_state,
            allowed_actions=request.allowed_actions,
            whispers=request.whispers,
            has_actions=request.has_actions,
            emergent_enabled=request.emergent_enabled,
            emergent_remaining=request.emergent_remaining,
        )
        return DeliberateResponse(
            response=result["response"],
            private_thought=result.get("private_thought", ""),
            action=result.get("action", "SPEAK"),
            target=result.get("target"),
            whisper=result.get("whisper"),
            action_proposal=result.get("action_proposal"),
            source=result["source"],
            modelUsed=result["model_used"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Deliberation synthesis failed: {str(e)}")


@app.post("/api/cognition/generate-scenario")
async def api_cognition_generate_scenario(request: GenerateScenarioRequest):
    try:
        return await generate_scenario_spec(
            user_prompt=request.prompt,
            num_agents=request.numAgents,
            max_turns=request.maxTurns,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Scenario generation failed: {str(e)}")


@app.post("/api/cognition/generate-lore")
async def api_cognition_generate_lore(request: GenerateLoreRequest):
    try:
        return await generate_world_lore(
            user_prompt=request.prompt,
            mode=request.mode,
            topic=request.topic,
            agent_a_name=request.agentAName,
            agent_b_name=request.agentBName,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lore generation failed: {str(e)}")


@app.post("/api/cognition/validate-mechanic")
async def api_cognition_validate_mechanic(request: ValidateMechanicRequest):
    try:
        return await validate_emergent_mechanic(
            scenario_title=request.scenarioTitle,
            scenario_premise=request.scenarioPremise,
            proposing_agent=request.proposingAgent,
            current_world_state=request.currentWorldState,
            existing_action_ids=request.existingActionIds,
            hidden_world_keys=request.hiddenWorldKeys,
            proposal=request.proposal,
            recent_transcript=request.recentTranscript,
        )
    except Exception as e:
        return {
            "verdict": "rejected",
            "arbiterNote": f"Physics Arbiter unavailable: {str(e)}",
            "costSummary": "Arbiter fallback",
            "patchedNewVars": {},
            "patchedActions": [],
            "hidden": False,
        }


@app.post("/api/cognition/session-analysis")
async def api_cognition_session_analysis(request: SessionAnalysisRequest):
    try:
        result = await analyze_session_story(
            topic=request.topic,
            status=request.status,
            agent_config=request.agentConfig,
            world_state=request.worldState,
            consequence_log=request.consequenceLog,
            turns=request.turns,
            reflections=request.reflections,
            deterministic_anomalies=request.deterministicAnomalies,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Session analysis failed: {str(e)}")


@app.post("/api/reflect", response_model=ReflectResponse)
async def api_reflect(request: ReflectRequest):
    try:
        reflection_data = await reflect(
            agent_id=request.agent_id,
            core_premise=request.core_premise,
            incoming_message=request.incoming_message,
            agent_response=request.agent_response,
            epistemic_rules=request.epistemic_rules,
            active_axioms=request.active_axioms,
        )
        return ReflectResponse(**reflection_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Reflection extraction failed: {str(e)}")


@app.post("/api/spatial-reflect", response_model=SpatialReflectResponse)
async def api_spatial_reflect(request: SpatialReflectRequest):
    try:
        data = await spatial_reflect(
            agent_id=request.agent_id,
            core_premise=request.core_premise,
            position=request.position,
            perceived_objects=[o.model_dump() for o in request.perceived_objects],
            internal_state=request.internal_state,
            recent_axioms=request.recent_axioms,
        )
        return SpatialReflectResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Spatial reflection failed: {str(e)}")


@app.post("/api/spatial-interact", response_model=SpatialInteractResponse)
async def api_spatial_interact(request: SpatialInteractRequest):
    try:
        data = await spatial_interact(
            speaker=request.speaker.model_dump(),
            listener=request.listener.model_dump(),
            distance=request.distance,
            shared_entities=request.shared_entities,
            recent_dialogue=request.recent_dialogue,
        )
        return SpatialInteractResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Spatial interaction failed: {str(e)}")


@app.post("/api/spatial-utter", response_model=SpatialUtterResponse)
async def api_spatial_utter(request: SpatialUtterRequest):
    try:
        data = await spatial_utter(
            speaker=request.speaker.model_dump(),
            distance=request.distance,
            shared_entities=request.shared_entities,
            recent_dialogue=request.recent_dialogue,
        )
        return SpatialUtterResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Spatial utter failed: {str(e)}")


@app.post("/api/spatial-respond", response_model=SpatialRespondResponse)
async def api_spatial_respond(request: SpatialRespondRequest):
    try:
        data = await spatial_respond(
            listener=request.listener.model_dump(),
            speaker_name=request.speaker_name,
            incoming_message=request.incoming_message,
            offered_axiom=request.offered_axiom,
            distance=request.distance,
            shared_entities=request.shared_entities,
        )
        return SpatialRespondResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Spatial respond failed: {str(e)}")


@app.post("/api/spatial-signal")
async def api_spatial_signal(payload: dict):
    """Low-Bandwidth Signaling Mode (B8): map entity type/state to 1-4 discrete tokens from [A0..F5]."""
    alphabet = ["A0", "B1", "C2", "D3", "E4", "F5"]
    entity_type = str(payload.get("entity_type", "unknown")).lower()
    energy = float(payload.get("energy", 80))
    tokens = []
    if "nutrient" in entity_type:
        tokens.append(alphabet[0])
    elif "anomaly" in entity_type:
        tokens.append(alphabet[1])
    elif "beacon" in entity_type:
        tokens.append(alphabet[2])
    else:
        tokens.append(alphabet[3])
    tokens.append(alphabet[4] if energy < 40 else alphabet[5])
    return {"tokens": tokens[:4], "alphabet": alphabet}


@app.post("/api/cognition/reflect", response_model=CognitionReflectResponse)
async def api_cognition_reflect(request: CognitionReflectRequest):
    try:
        data = await cognition_reflect(
            organism=request.organism.model_dump(),
            perceived_entities=[e.model_dump() for e in request.perceived_entities],
            recalled_beliefs=[b.model_dump() for b in request.recalled_beliefs],
            last_prediction_error=request.last_prediction_error.model_dump() if request.last_prediction_error else None,
            prompt_mode=request.prompt_mode,
            max_words=request.max_words,
        )
        return CognitionReflectResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Cognition reflect failed: {str(e)}")


@app.post("/api/cognition/utter", response_model=CognitionUtterResponse)
async def api_cognition_utter(request: CognitionUtterRequest):
    try:
        data = await cognition_utter(
            speaker=request.speaker.model_dump(),
            listener_id=request.listener_id,
            listener_name=request.listener_name,
            distance=request.distance,
            trust_to_listener=request.trust_to_listener,
            perceived_entities=[e.model_dump() for e in request.perceived_entities],
            recalled_beliefs=[b.model_dump() for b in request.recalled_beliefs],
            prompt_mode=request.prompt_mode,
            signaling_mode=request.signaling_mode,
            symbolic_alphabet=request.symbolic_alphabet,
            max_words=request.max_words,
        )
        return CognitionUtterResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Cognition utter failed: {str(e)}")


@app.post("/api/cognition/respond", response_model=CognitionRespondResponse)
async def api_cognition_respond(request: CognitionRespondRequest):
    try:
        data = await cognition_respond(
            listener=request.listener.model_dump(),
            speaker_id=request.speaker_id,
            speaker_name=request.speaker_name,
            incoming_message=request.incoming_message,
            offered_belief_text=request.offered_belief_text,
            energy_offer=request.energy_offer,
            distance=request.distance,
            trust_to_speaker=request.trust_to_speaker,
            perceived_entities=[e.model_dump() for e in request.perceived_entities],
            recalled_beliefs=[b.model_dump() for b in request.recalled_beliefs],
            prompt_mode=request.prompt_mode,
            signaling_mode=request.signaling_mode,
            symbolic_alphabet=request.symbolic_alphabet,
            max_words=request.max_words,
        )
        return CognitionRespondResponse(**data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Cognition respond failed: {str(e)}")


if __name__ == "__main__":
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("app.main:app", host=host, port=port, reload=True)

