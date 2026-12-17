import os
from dotenv import load_dotenv

load_dotenv(override=True)

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
DELIBERATION_MODEL: str = os.getenv("GEMINI_DELIBERATION_MODEL", "gemini-3-flash-preview")
REFLECTION_MODEL: str = os.getenv("GEMINI_REFLECTION_MODEL", "gemini-3-flash-preview")
EMBEDDING_MODEL: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")
