import os
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv(override=True)

from .schemas.embedding import EmbedRequest, EmbedResponse
from .schemas.deliberation import DeliberateRequest, DeliberateResponse
from .schemas.reflection import ReflectRequest, ReflectResponse
from .schemas.spatial import SpatialReflectRequest, SpatialReflectResponse, SpatialInteractRequest, SpatialInteractResponse
from .services.gemini_service import generate_embedding, deliberate, reflect, spatial_reflect, spatial_interact

app = FastAPI(
    title="Synthetica AI Inference Microservice",
    description="Dedicated microservice for Gemini multi-agent deliberation, metacognitive reflection, spatial awareness, and vector embedding",
    version="1.0.0"
)

# Enable CORS for local development and gateway connectivity
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
@app.get("/api/health")
async def health_check():
    gemini_key_configured = bool(os.getenv("GEMINI_API_KEY", "").strip())
    return {
        "status": "healthy",
        "service": "Synthetica AI Inference Microservice",
        "gemini_api_configured": gemini_key_configured,
        "deliberation_model": os.getenv("GEMINI_DELIBERATION_MODEL", "gemini-3.1-flash-lite-preview"),
        "reflection_model": os.getenv("GEMINI_REFLECTION_MODEL", "gemini-3.1-flash-lite-preview"),
        "embedding_model": os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001"),
    }


@app.post("/api/embed", response_model=EmbedResponse)
async def api_embed(request: EmbedRequest):
    try:
        vec = await generate_embedding(request.text)
        return EmbedResponse(embedding=vec)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Embedding generation failed: {str(e)}")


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
        )
        return DeliberateResponse(
            response=result["response"],
            source=result["source"],
            modelUsed=result["model_used"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Deliberation synthesis failed: {str(e)}")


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


if __name__ == "__main__":
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    uvicorn.run("app.main:app", host=host, port=port, reload=True)

