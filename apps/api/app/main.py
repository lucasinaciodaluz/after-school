import os

from dotenv import load_dotenv

if os.getenv("VERCEL") is None:
    load_dotenv(".env.local")

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import agents, curriculum, health, prova

app = FastAPI(title="after-school-api")

origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["content-type"],
)

app.include_router(health.router)
app.include_router(agents.router)
app.include_router(curriculum.router)
app.include_router(prova.router)
