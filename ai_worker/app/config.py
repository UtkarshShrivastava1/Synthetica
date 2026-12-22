import os
from typing import List
from dotenv import load_dotenv

load_dotenv(override=True)

_primary_key: str = os.getenv("GEMINI_API_KEY", "").strip()
_raw_keys: List[str] = [
    k.strip()
    for k in os.getenv("GEMINI_API_KEYS", "").split(",")
    if k.strip()
]
GEMINI_API_KEYS: List[str] = list(dict.fromkeys(([_primary_key] if _primary_key else []) + _raw_keys))
GEMINI_API_KEY: str = GEMINI_API_KEYS[0] if GEMINI_API_KEYS else ""
DELIBERATION_MODEL: str = os.getenv("GEMINI_DELIBERATION_MODEL", "gemini-3-flash-preview")
REFLECTION_MODEL: str = os.getenv("GEMINI_REFLECTION_MODEL", "gemini-3-flash-preview")
EMBEDDING_MODEL: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")
