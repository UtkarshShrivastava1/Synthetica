import asyncio
import json
import logging
import re
from typing import Any, Dict, List, Optional

from ..config import GEMINI_API_KEY, REFLECTION_MODEL
from .prompts import build_reflect_prompt, build_respond_prompt, build_utter_prompt

logger = logging.getLogger("synthetica.cognition_service")

_client = None
if GEMINI_API_KEY:
    try:
        from google import genai
        _client = genai.Client(api_key=GEMINI_API_KEY)
    except Exception as e:
        logger.warning(f"Cognition client init failed: {e}")


def _parse_json_response(raw: str) -> Dict[str, Any]:
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw.strip())
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    return json.loads(cleaned)


async def _call_gemini_json(prompt: str) -> Optional[Dict[str, Any]]:
    if not _client:
        return None
    models = [REFLECTION_MODEL, "gemini-3.1-flash-lite-preview", "gemini-3-flash-preview"]
    for model_name in models:
        try:
            res = await asyncio.to_thread(_client.models.generate_content, model=model_name, contents=prompt)
            if res and res.text:
                return _parse_json_response(res.text)
        except Exception as e:
            logger.warning(f"Cognition call failed ({model_name}): {e}")
    return None


async def cognition_reflect(
    organism: Dict[str, Any],
    perceived_entities: List[Dict[str, Any]],
    recalled_beliefs: List[Dict[str, Any]],
    last_prediction_error: Optional[Dict[str, Any]] = None,
    prompt_mode: str = "guided",
    max_words: int = 60,
) -> Dict[str, Any]:
    prompt = build_reflect_prompt(
        organism, perceived_entities, recalled_beliefs, last_prediction_error, prompt_mode, max_words
    )
    data = await _call_gemini_json(prompt)
    if data:
        return {
            "observation": str(data.get("observation", "")),
            "prediction": data.get("prediction"),
            "belief_update": dict(data.get("belief_update") or {"text": "", "action": "none", "target_belief_id": None}),
            "world_action": dict(data.get("world_action") or {"type": "EXPLORE", "params": {}}),
            "source": "gemini",
        }

    # Deterministic fallback grounded in telemetry
    vitals = organism.get("vitals", {})
    energy = float(vitals.get("energy", 80))
    nutrient = next((e for e in perceived_entities if e.get("kind") == "nutrient"), None)
    hazard = next((e for e in perceived_entities if e.get("kind") == "hazard" and e.get("distance", 999) < 110), None)

    if hazard:
        action = {"type": "RETREAT", "params": {"targetEntityId": hazard.get("id")}}
        obs = f"Hazard {hazard.get('name')} within {hazard.get('distance', 0):.0f}px; retreating."
        pred = {"target_type": "action", "target_id": hazard.get("id"), "metric": "health", "expected_delta": 0.0}
        belief = {"text": f"Avoid {hazard.get('name')} within 110px to prevent health loss.", "action": "create", "target_belief_id": None}
    elif nutrient and energy < 85:
        action = {"type": "FORAGE", "params": {"targetEntityId": nutrient.get("id")}}
        obs = f"Energy={energy:.0f}. Nutrient {nutrient.get('name')} at {nutrient.get('distance', 0):.0f}px."
        pred = {"target_type": "entity", "target_id": nutrient.get("id"), "metric": "energy", "expected_delta": 25.0}
        belief = {"text": f"Foraging {nutrient.get('name')} restores metabolic energy.", "action": "create", "target_belief_id": None}
    else:
        action = {"type": "DROP_SIGNAL", "params": {"symbol": "A0", "radius": 180}} if energy > 75 else {"type": "EXPLORE", "params": {}}
        obs = f"Energy={energy:.0f}. Scanning sector."
        pred = {"target_type": "action", "target_id": None, "metric": "energy", "expected_delta": -3.0}
        belief = {"text": "", "action": "none", "target_belief_id": None}

    return {
        "observation": obs,
        "prediction": pred,
        "belief_update": belief,
        "world_action": action,
        "source": "fallback",
    }


async def cognition_utter(
    speaker: Dict[str, Any],
    listener_id: str,
    listener_name: str,
    distance: float,
    trust_to_listener: float,
    perceived_entities: List[Dict[str, Any]],
    recalled_beliefs: List[Dict[str, Any]],
    prompt_mode: str = "guided",
    signaling_mode: str = "natural",
    symbolic_alphabet: Optional[List[str]] = None,
    max_words: int = 50,
) -> Dict[str, Any]:
    alphabet = symbolic_alphabet or ["A0", "A1", "B0", "B1", "C0", "C1"]
    prompt = build_utter_prompt(
        speaker, listener_id, listener_name, distance, trust_to_listener,
        perceived_entities, recalled_beliefs, prompt_mode, signaling_mode, alphabet, max_words
    )
    data = await _call_gemini_json(prompt)
    if data and data.get("message"):
        return {
            "message": str(data.get("message")),
            "offered_belief_text": data.get("offered_belief_text"),
            "energy_offer": float(data.get("energy_offer", 0.0) or 0.0),
            "source": "gemini",
        }

    vitals = speaker.get("vitals", {})
    energy = float(vitals.get("energy", 80))
    nutrient = next((e for e in perceived_entities if e.get("kind") == "nutrient"), None)
    offered = recalled_beliefs[0]["text"] if (recalled_beliefs and trust_to_listener >= -0.2) else None

    if signaling_mode == "symbolic":
        msg = f"{alphabet[0]} {alphabet[2]}" if nutrient else f"{alphabet[1]} {alphabet[3]}"
    elif energy < 40:
        msg = f"My energy is low ({energy:.0f}). Seeking nutrients near ({speaker['position'].get('x', 0):.0f}, {speaker['position'].get('y', 0):.0f})."
    elif nutrient:
        msg = f"Spotted {nutrient.get('name')} {nutrient.get('distance', 0):.0f}px away."
    else:
        msg = f"Sector clear at ({speaker['position'].get('x', 0):.0f}, {speaker['position'].get('y', 0):.0f})."

    return {
        "message": msg,
        "offered_belief_text": offered,
        "energy_offer": 10.0 if (energy > 80 and trust_to_listener > 0.2) else 0.0,
        "source": "fallback",
    }


async def cognition_respond(
    listener: Dict[str, Any],
    speaker_id: str,
    speaker_name: str,
    incoming_message: str,
    offered_belief_text: Optional[str],
    energy_offer: float,
    distance: float,
    trust_to_speaker: float,
    perceived_entities: List[Dict[str, Any]],
    recalled_beliefs: List[Dict[str, Any]],
    prompt_mode: str = "guided",
    signaling_mode: str = "natural",
    symbolic_alphabet: Optional[List[str]] = None,
    max_words: int = 50,
) -> Dict[str, Any]:
    alphabet = symbolic_alphabet or ["A0", "A1", "B0", "B1", "C0", "C1"]
    prompt = build_respond_prompt(
        listener, speaker_id, speaker_name, incoming_message, offered_belief_text,
        energy_offer, distance, trust_to_speaker, perceived_entities, recalled_beliefs,
        prompt_mode, signaling_mode, alphabet, max_words
    )
    data = await _call_gemini_json(prompt)
    if data and data.get("message"):
        return {
            "message": str(data.get("message")),
            "accept_offered_belief": bool(data.get("accept_offered_belief", False)),
            "counter_belief_text": data.get("counter_belief_text"),
            "energy_offer": float(data.get("energy_offer", 0.0) or 0.0),
            "trust_delta": max(-0.2, min(0.2, float(data.get("trust_delta", 0.0) or 0.0))),
            "source": "gemini",
        }

    vitals = listener.get("vitals", {})
    energy = float(vitals.get("energy", 80))
    accept = bool(offered_belief_text) and trust_to_speaker >= -0.3
    counter = recalled_beliefs[0]["text"] if recalled_beliefs else None
    msg = (
        f"{alphabet[0]} {alphabet[4]}"
        if signaling_mode == "symbolic"
        else f"Acknowledged, {speaker_name}. My energy is {energy:.0f}; {'accepting tip' if accept else 'staying cautious'}."
    )
    return {
        "message": msg,
        "accept_offered_belief": accept,
        "counter_belief_text": counter,
        "energy_offer": 8.0 if (energy > 82 and energy_offer > 0) else 0.0,
        "trust_delta": 0.05 if energy_offer > 0 else 0.0,
        "source": "fallback",
    }
