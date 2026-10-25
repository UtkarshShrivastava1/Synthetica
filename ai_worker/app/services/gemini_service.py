import os
import json
import logging
import re
import hashlib
import numpy as np
from typing import List, Dict, Any, Optional
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("synthetica.gemini_service")
logging.basicConfig(level=logging.INFO)

# Configuration from environment
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
DELIBERATION_MODEL = os.getenv("GEMINI_DELIBERATION_MODEL", "gemini-2.5-pro")
REFLECTION_MODEL = os.getenv("GEMINI_REFLECTION_MODEL", "gemini-2.5-flash")
EMBEDDING_MODEL = os.getenv("GEMINI_EMBEDDING_MODEL", "text-embedding-004")

client = None
if GEMINI_API_KEY:
    try:
        from google import genai
        client = genai.Client(api_key=GEMINI_API_KEY)
        logger.info("Google GenAI client initialized successfully with API key.")
    except Exception as e:
        logger.warning(f"Failed to initialize Google GenAI client: {e}. Will use mock fallback mode.")
else:
    logger.warning("No GEMINI_API_KEY provided in environment. Running in intelligent simulation/mock mode.")


def _generate_mock_embedding(text: str, dim: int = 768) -> List[float]:
    """Deterministically generate a normalized pseudo-embedding for text."""
    seed = int(hashlib.sha256(text.encode("utf-8")).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed)
    vec = rng.standard_normal(dim)
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec = vec / norm
    return vec.tolist()


async def generate_embedding(text: str) -> List[float]:
    """Generates a 768-dimensional embedding vector for the given text."""
    if client:
        try:
            # Try official GenAI SDK embed_content
            response = client.models.embed_content(
                model=EMBEDDING_MODEL,
                contents=text,
            )
            # Response handling in google-genai
            if hasattr(response, 'embedding') and hasattr(response.embedding, 'values'):
                return list(response.embedding.values)
            if hasattr(response, 'embeddings') and len(response.embeddings) > 0:
                return list(response.embeddings[0].values)
        except Exception as e:
            logger.error(f"Error calling Gemini Embedding API ({EMBEDDING_MODEL}): {e}. Using deterministic fallback.")
    
    return _generate_mock_embedding(text)


async def deliberate(
    agent_id: str,
    core_premise: str,
    retrieved_memories: List[str],
    recent_turns: List[Dict[str, str]],
) -> str:
    """
    Executes the deliberation prompt to synthesize the agent's dialectical response.
    """
    memories_str = "\n".join([f"- {m}" for m in retrieved_memories]) if retrieved_memories else "(No past consolidated reflections recalled yet.)"
    
    if recent_turns:
        turns_str = "\n".join([f"[{t.get('sender', 'unknown')}]: {t.get('message', '')}" for t in recent_turns])
    else:
        turns_str = "(Opening of the dialogue.)"

    prompt = f"""System Context:
You are an autonomous cognitive entity designated as {agent_id}.
Your baseline foundational perspective:
"{core_premise}"

Evolving Worldview & Past Consolidated Memories:
{memories_str}

Dialogue Window:
{turns_str}

Directives:
1. Directly engage with the counter-party's latest points.
2. Incorporate past reflections to build cumulative arguments rather than looping over prior statements.
3. If an argument raised by the counterpart invalidates a prior assumption, adjust your perspective constructively.
4. Do not include conversational filler, formal greetings, or sign-offs.

Output: Provide only your direct dialectical response."""

    if client:
        # List of models to try in case of quota or model availability
        models_to_try = [DELIBERATION_MODEL, "gemini-2.5-flash", "gemini-1.5-pro", "gemini-1.5-flash"]
        for model_name in models_to_try:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                )
                if response and response.text:
                    return response.text.strip()
            except Exception as e:
                logger.warning(f"Deliberation with {model_name} failed: {e}. Trying fallback...")

    # Progressive turn-aware dialectic simulation generator when API key is missing or calls fail
    turn_num = len(recent_turns)
    is_agent_a = (agent_id == "agent_a")
    
    # Realistic progressive dialectic arguments
    simulated_arguments = [
        # Turn 0: Opening Thesis (Agent A)
        f"At the initial stage of any architecture, cognitive overhead and transaction boundaries are the critical bottlenecks. Rooted in '{core_premise[:60]}', concentrating logic within a unified boundary eliminates distributed serialization failures and allows engineers to refactor data schemas in minutes rather than orchestrating multi-service migrations.",
        
        # Turn 1: Opening Antithesis (Agent B)
        f"While rapid iteration is essential, coupling all domains into a single deployment pipeline creates an inescapable trap. Rooted in '{core_premise[:60]}', independent deployability ensures that failures in auxiliary analytics or notification pipelines never cascade into core transaction processing.",
        
        # Turn 2: Rebuttal & Counter-Critique (Agent A)
        f"You raise an important point regarding fault cascading, but premature distribution introduces network latency, distributed transactions (Sagas), and eventual consistency bugs that destroy early velocity far earlier than modular monolith boundaries ever would.",
        
        # Turn 3: Concession on Operational Complexity (Agent B)
        f"I concede that managing Kubernetes clusters and distributed tracing adds severe cognitive friction early on. However, without strict domain boundaries enforced at the infrastructure level, monoliths inevitably devolve into tightly coupled spaghetti code where no module has clean ownership.",
        
        # Turn 4: Proposing Synthesis (Agent A)
        f"That brings us to a constructive middle ground: 'Modular Monoliths'. We can enforce strict hexagonal architecture and package boundaries within a single deployable artifact. This preserves single-process transaction speed while guaranteeing clean domain boundaries.",
        
        # Turn 5: Accepting Synthesis (Agent B)
        f"A Modular Monolith with enforced interface contracts addresses 80% of my loose-coupling concerns without premature operational overhead. Provided we design modules with asynchronous event boundaries, we can extract them into autonomous microservices when scaling demands require it.",
        
        # Turn 6: Refining Convergence (Agent A)
        f"Agreed. By establishing event-driven boundaries within the modular monolith now, we eliminate 2PC distributed transactions today while keeping the architectural migration path open for tomorrow.",
        
        # Turn 7+: Consensus Resolution
        f"We have achieved synthesis: start with an event-driven modular monolith for maximum velocity, and carve out discrete microservices only when independent deployment velocity or scaling cliffs mathematically mandate it."
    ]

    selected_arg = simulated_arguments[min(turn_num, len(simulated_arguments) - 1)]
    return selected_arg


async def reflect(
    agent_id: str,
    core_premise: str,
    incoming_message: str,
    agent_response: str,
) -> Dict[str, Any]:
    """
    Executes the metacognitive reflection prompt to extract insight, stance delta, and convergence score.
    """
    prompt = f"""System Context:
You are the introspective metacognitive evaluator for {agent_id}.
Baseline Stance: "{core_premise}"

Current Exchange:
- Counterpart Statement: "{incoming_message}"
- Generated Response: "{agent_response}"

Task:
Evaluate whether {agent_id} evolved its worldview or adjusted its stance during this turn.
Respond ONLY with a valid JSON object matching this schema:
{{
  "insight": "1-2 sentences stating the specific logical argument, concession, or premise adopted from the counterpart.",
  "deltaStance": "Description of how the current stance differs from the baseline premise.",
  "convergenceScore": 0.0 to 1.0 (float: 0.0 = irreconcilable contradiction, 1.0 = total consensus/resolution)
}}"""

    if client:
        models_to_try = [REFLECTION_MODEL, "gemini-2.5-flash", "gemini-1.5-flash", "gemini-2.5-pro"]
        for model_name in models_to_try:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                )
                if response and response.text:
                    cleaned_text = response.text.strip()
                    if cleaned_text.startswith("```"):
                        cleaned_text = re.sub(r"^```(?:json)?\s*", "", cleaned_text)
                        cleaned_text = re.sub(r"\s*```$", "", cleaned_text)
                    parsed = json.loads(cleaned_text)
                    return {
                        "insight": str(parsed.get("insight", "Adapted stance based on counter-argument")),
                        "deltaStance": str(parsed.get("deltaStance", "Conceded boundary constraints while preserving core premise")),
                        "convergenceScore": max(0.0, min(1.0, float(parsed.get("convergenceScore", 0.5)))),
                    }
            except Exception as e:
                logger.warning(f"Reflection with {model_name} failed: {e}. Trying fallback...")

    # Progressive reflection simulation that dynamically models real convergence
    # Gradually advances scores from ~0.35 to 0.88 across discourse progression
    import random
    char_len = len(agent_response)
    # Estimate progress by response length and contents
    sim_scores = [0.38, 0.46, 0.55, 0.64, 0.73, 0.82, 0.88, 0.92]
    # Pick score based on content depth
    has_synthesis = "modular" in agent_response.lower() or "synthesis" in agent_response.lower() or "middle ground" in agent_response.lower()
    has_concession = "concede" in agent_response.lower() or "agreed" in agent_response.lower()

    if has_concession and has_synthesis:
        score = 0.88
        delta = "Fully synthesized modular boundaries with monolith deployment simplicity."
        insight = "Adopted event-driven modular architecture as the optimal bridge between velocity and domain isolation."
    elif has_synthesis:
        score = 0.72
        delta = "Shifted from dogmatic baseline toward hybrid modular compromise."
        insight = "Acknowledged that domain decoupling can be achieved at the package level without distributed network overhead."
    elif has_concession:
        score = 0.58
        delta = "Conceded operational friction trade-offs while defending core premise."
        insight = "Conceded that operational complexity of distributed tracing and kubernetes creates severe overhead for small teams."
    else:
        score = 0.42
        delta = "Maintained strong foundational stance while directly challenging counter-party assumptions."
        insight = "Engaged counter-party on failure blast radius and deployment cycle velocity."

    return {
        "insight": insight,
        "deltaStance": delta,
        "convergenceScore": round(score, 2),
    }
