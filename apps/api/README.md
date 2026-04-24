# after-school-api

Backend Python/FastAPI do After School. Deployado separado do web como projeto Vercel Python (`after-school-api`, região `gru1`).

## Endpoints

- `GET  /api/health` → `{"ok": true}`
- `POST /api/agents/suggest-activity` → `Activity` (structured output via Anthropic)

## Local

```sh
cd apps/api
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env.local   # preenche ANTHROPIC_API_KEY e ALLOWED_ORIGINS
uvicorn app.main:app --reload --port 8000
```

Smoke:

```sh
curl http://localhost:8000/api/health
curl -X POST http://localhost:8000/api/agents/suggest-activity \
  -H 'content-type: application/json' \
  -d '{"children":[{"id":"c1","name":"Ana","birthDate":"2021-03-15","interests":["historias"],"level":"explorando"}],"timePerDay":"15-30","bestMoments":["antes-dormir"],"goal":"norte","multiChildMode":"1a1"}'
```

## Deploy

Ver seção Deploy em [AGENTS.md](../../AGENTS.md) na raiz do monorepo.
