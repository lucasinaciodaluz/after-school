from pydantic import BaseModel, Field


class Child(BaseModel):
    id: str
    name: str
    birthDate: str
    interests: list[str] = []
    level: str = ""


class SuggestActivityInput(BaseModel):
    children: list[Child] = Field(min_length=1)
    timePerDay: str = ""
    bestMoments: list[str] = []
    goal: str = ""
    multiChildMode: str = ""


class Activity(BaseModel):
    title: str = Field(description="Título curto e convidativo, em português do Brasil.")
    why: str = Field(description="Por que essa atividade faz sentido: 1-2 frases curtas.")
    howTo: str = Field(description="Passo a passo: 3 a 5 frases em tom caloroso.")
    durationMinutes: int = Field(ge=5, le=30)
    materials: list[str] = Field(min_length=3, max_length=6)
    target: str = Field(description="Nome exato de UM filho OU 'family'.")
