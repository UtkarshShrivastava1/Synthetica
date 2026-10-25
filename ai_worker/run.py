import os
import uvicorn
from dotenv import load_dotenv

load_dotenv(override=True)

if __name__ == "__main__":
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "127.0.0.1")
    print(f"Starting Synthetica AI Worker on http://{host}:{port}...")
    uvicorn.run("app.main:app", host=host, port=port, reload=True)
