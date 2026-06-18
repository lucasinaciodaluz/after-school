from fastapi import APIRouter, HTTPException

from app.agents.suggest_activity import suggest_activity
from app.schemas import Activity, SuggestActivityInput

router = APIRouter(prefix="/api/agents", tags=["agents"])


@router.post("/suggest-activity", response_model=Activity)
def suggest(inp: SuggestActivityInput) -> Activity:
    try:
        return suggest_activity(inp)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
