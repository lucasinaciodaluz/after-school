from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.agents.curriculum import (
    generate_chapter,
    generate_curriculum,
    generate_extra_activity,
)
from app.pdf import render_activity_pdf
from app.schemas import (
    ActivityPdfInput,
    Curriculum,
    GeneratedActivity,
    GeneratedChapter,
    GenerateChapterInput,
    GenerateCurriculumInput,
    GenerateExtraActivityInput,
)

router = APIRouter(prefix="/api/curriculum", tags=["curriculum"])


@router.post("/generate", response_model=Curriculum)
def curriculum(inp: GenerateCurriculumInput) -> Curriculum:
    try:
        return generate_curriculum(inp)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/chapter", response_model=GeneratedChapter)
def chapter(inp: GenerateChapterInput) -> GeneratedChapter:
    try:
        return generate_chapter(inp)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/extra-activity", response_model=GeneratedActivity)
def extra_activity(inp: GenerateExtraActivityInput) -> GeneratedActivity:
    try:
        return generate_extra_activity(inp)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/activity-pdf")
def activity_pdf(inp: ActivityPdfInput) -> Response:
    try:
        pdf_bytes = render_activity_pdf(
            inp.activity,
            chapter_title=inp.chapterTitle,
            stage_title=inp.stageTitle,
            child_name=inp.childName,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    safe_title = inp.activity.title.replace('"', "").replace("\n", " ").strip() or "atividade"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "content-disposition": f'attachment; filename="{safe_title}.pdf"',
        },
    )
