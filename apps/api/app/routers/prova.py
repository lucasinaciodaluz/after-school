from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.agents.prova import generate_prova
from app.pdf import render_prova_pdf
from app.schemas import GenerateProvaInput, Prova, ProvaPdfInput

router = APIRouter(prefix="/api/prova", tags=["prova"])


@router.post("/generate", response_model=Prova)
def prova(inp: GenerateProvaInput) -> Prova:
    try:
        return generate_prova(inp)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/pdf")
def prova_pdf(inp: ProvaPdfInput) -> Response:
    try:
        pdf_bytes = render_prova_pdf(inp.prova, with_answers=inp.withAnswers)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    safe_title = inp.prova.title.replace('"', "").replace("\n", " ").strip() or "prova"
    suffix = " (gabarito)" if inp.withAnswers else ""
    fname = f"{safe_title}{suffix}.pdf"
    # Content-Disposition é latin-1; manda um fallback ASCII + filename* UTF-8 (RFC 5987).
    ascii_name = fname.encode("ascii", "ignore").decode().strip() or "prova.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "content-disposition": (
                f'attachment; filename="{ascii_name}"; '
                f"filename*=UTF-8''{quote(fname)}"
            ),
        },
    )
