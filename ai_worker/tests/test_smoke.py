import unittest
import math

from app.schemas.deliberation import DeliberateRequest, DeliberateResponse
from app.schemas.reflection import ReflectRequest, ReflectResponse
from app.services.gemini_service import (
    _generate_mock_embedding,
    _evaluate_rule_compliance,
    _finalize_reflection_result,
)


class SmokeTests(unittest.TestCase):
    def test_schemas_validate(self):
        req = DeliberateRequest(agent_id="agent_a", core_premise="Test premise")
        self.assertEqual(req.agent_id, "agent_a")
        resp = DeliberateResponse(response="Hello", source="fallback", modelUsed="scripted-fallback")
        self.assertEqual(resp.source, "fallback")

        r_req = ReflectRequest(
            agent_id="agent_a",
            core_premise="Test",
            incoming_message="In",
            agent_response="Out?",
        )
        self.assertEqual(r_req.agent_id, "agent_a")
        r_resp = ReflectResponse(insight="i", deltaStance="d", convergenceScore=0.5)
        self.assertAlmostEqual(r_resp.convergenceScore, 0.5)

    def test_mock_embedding_normalized(self):
        vec = _generate_mock_embedding("synthetica test")
        self.assertEqual(len(vec), 768)
        norm = math.sqrt(sum(x * x for x in vec))
        self.assertAlmostEqual(norm, 1.0, places=5)

    def test_rule_compliance_socratic_and_word_cap(self):
        ok, _ = _evaluate_rule_compliance("What do you think?", {"socraticOnly": True, "maxWords": 10})
        self.assertTrue(ok)

        bad_socratic, note = _evaluate_rule_compliance("No question here.", {"socraticOnly": True})
        self.assertFalse(bad_socratic)
        self.assertIn("Socratic", note)

        bad_words, note_w = _evaluate_rule_compliance("one two three four five", {"maxWords": 3})
        self.assertFalse(bad_words)
        self.assertIn("word cap", note_w)

    def test_finalize_reflection_result(self):
        res = _finalize_reflection_result(
            {"insight": "A", "deltaStance": "B", "convergenceScore": 1.5},
            "Statement without question.",
            {"socraticOnly": True},
        )
        self.assertEqual(res["convergenceScore"], 1.0)
        self.assertFalse(res["ruleCompliance"])


if __name__ == "__main__":
    unittest.main()
