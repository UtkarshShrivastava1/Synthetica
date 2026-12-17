from typing import Any, Dict, List, Optional


def _fmt_entities(entities: List[Dict[str, Any]]) -> str:
    if not entities:
        return "(none in FOV)"
    lines = []
    for e in entities[:10]:
        extra = ""
        if e.get("symbol"):
            extra += f" symbol={e['symbol']}"
        if e.get("trust_score") is not None:
            extra += f" trust={e['trust_score']:+.2f}"
        lines.append(
            f"- [{e.get('kind')}] id={e.get('id')} name={e.get('name')} dist={e.get('distance', 0):.0f} bearing={e.get('bearing_deg', 0):.0f}deg{extra}"
        )
    return "\n".join(lines)


def _fmt_beliefs(beliefs: List[Dict[str, Any]]) -> str:
    if not beliefs:
        return "(none recalled)"
    return "\n".join(
        f"- ({b.get('id')}) [{b.get('source', 'observed')} conf={b.get('confidence', 0.6):.2f}] {b.get('text')}"
        for b in beliefs[:6]
    )


def build_reflect_prompt(
    organism: Dict[str, Any],
    perceived_entities: List[Dict[str, Any]],
    recalled_beliefs: List[Dict[str, Any]],
    last_prediction_error: Optional[Dict[str, Any]],
    prompt_mode: str,
    max_words: int,
) -> str:
    pos = organism.get("position", {})
    vitals = organism.get("vitals", {})
    err_block = (
        f"\nLast Prediction Error: metric={last_prediction_error.get('metric')} expected={last_prediction_error.get('expected_delta'):+.1f} actual={last_prediction_error.get('actual_delta'):+.1f} |err|={last_prediction_error.get('error'):.1f}"
        if last_prediction_error
        else ""
    )
    premise_line = (
        f"\nPremise: {organism.get('core_premise')}"
        if prompt_mode == "guided" and organism.get("core_premise")
        else ""
    )

    return f"""Agent: {organism.get('name')} (id={organism.get('id')}, gen={organism.get('generation', 1)})
Pos: ({pos.get('x', 0):.0f}, {pos.get('y', 0):.0f}) | Energy: {vitals.get('energy', 0):.1f} | Health: {vitals.get('health', 0):.1f}{premise_line}{err_block}

Perceived in FOV:
{_fmt_entities(perceived_entities)}

Own Recalled Beliefs:
{_fmt_beliefs(recalled_beliefs)}

Return strictly valid JSON (keep text under {max_words} words):
{{
  "observation": "Short factual note of state & FOV",
  "prediction": {{ "target_type": "entity|action", "target_id": "id or null", "metric": "energy|health", "expected_delta": 0.0 }},
  "belief_update": {{ "text": "Concise empirical rule or empty string", "action": "create|reinforce|challenge|none", "target_belief_id": null }},
  "world_action": {{ "type": "FORAGE|RETREAT|EXPLORE|DROP_SIGNAL|TRANSFER_ENERGY|IDLE_REST", "params": {{}} }}
}}"""


def build_utter_prompt(
    speaker: Dict[str, Any],
    listener_id: str,
    listener_name: str,
    distance: float,
    trust_to_listener: float,
    perceived_entities: List[Dict[str, Any]],
    recalled_beliefs: List[Dict[str, Any]],
    prompt_mode: str,
    signaling_mode: str,
    symbolic_alphabet: List[str],
    max_words: int,
) -> str:
    vitals = speaker.get("vitals", {})
    pos = speaker.get("position", {})
    mode_rule = (
        f"SYMBOLIC MODE: message MUST consist ONLY of 1-4 space-separated tokens from {symbolic_alphabet}."
        if signaling_mode == "symbolic"
        else f"Keep message concise (<= {max_words} words)."
    )
    tone = (
        "Share factual observations or coordinate survival based strictly on your own state and trust."
        if prompt_mode == "guided"
        else "Emit a signal based strictly on your own state."
    )

    return f"""Speaker: {speaker.get('name')} (id={speaker.get('id')})
Private State: Pos=({pos.get('x', 0):.0f}, {pos.get('y', 0):.0f}), Energy={vitals.get('energy', 0):.1f}, Health={vitals.get('health', 0):.1f}
Nearby Organism: {listener_name} (id={listener_id}) at {distance:.0f}px | Your Trust={trust_to_listener:+.2f}
FOV:
{_fmt_entities(perceived_entities)}
Own Beliefs:
{_fmt_beliefs(recalled_beliefs)}

{tone} {mode_rule}
Return strictly valid JSON:
{{
  "message": "string",
  "offered_belief_text": null,
  "energy_offer": 0.0
}}"""


def build_respond_prompt(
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
    prompt_mode: str,
    signaling_mode: str,
    symbolic_alphabet: List[str],
    max_words: int,
) -> str:
    vitals = listener.get("vitals", {})
    pos = listener.get("position", {})
    mode_rule = (
        f"SYMBOLIC MODE: message MUST consist ONLY of 1-4 space-separated tokens from {symbolic_alphabet}."
        if signaling_mode == "symbolic"
        else f"Keep message concise (<= {max_words} words)."
    )
    return f"""Listener: {listener.get('name')} (id={listener.get('id')})
Private State: Pos=({pos.get('x', 0):.0f}, {pos.get('y', 0):.0f}), Energy={vitals.get('energy', 0):.1f}, Health={vitals.get('health', 0):.1f}
Incoming from {speaker_name} (id={speaker_id}, dist={distance:.0f}px, Your Trust={trust_to_speaker:+.2f}):
Message: "{incoming_message}"
Offered Belief: {offered_belief_text or 'None'} | Energy Offer: {energy_offer}
FOV:
{_fmt_entities(perceived_entities)}
Own Beliefs:
{_fmt_beliefs(recalled_beliefs)}

Respond strictly from your own state and trust. {mode_rule}
Return strictly valid JSON:
{{
  "message": "string",
  "accept_offered_belief": true,
  "counter_belief_text": null,
  "energy_offer": 0.0,
  "trust_delta": 0.0
}}"""
