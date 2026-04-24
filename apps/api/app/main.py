import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.agents.suggest_activity import suggest_activity
from app.schemas import Activity, SuggestActivityInput

if os.getenv("VERCEL") is None:
    load_dotenv(".env.local")

app = FastAPI(title="after-school-api")

origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["content-type"],
)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.post("/api/agents/suggest-activity", response_model=Activity)
def suggest(inp: SuggestActivityInput) -> Activity:
    try:
        return suggest_activity(inp)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
