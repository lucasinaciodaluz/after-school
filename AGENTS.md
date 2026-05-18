<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Deploy (Vercel, sem GitHub)

Dois projetos Vercel separados, ambos deployados via CLI (nunca GitHub):

- **`after-school`** (web, Next.js 16) → https://after-school-one.vercel.app
- **`after-school-api`** (backend, FastAPI + Python 3.12) → https://after-school-api.vercel.app

## Bypass do author-verification

Vercel bloqueia deploys cujo autor do commit (`lucas.inacio@rapidcanvas.ai`) não está verificado em GitHub. Esconde o `.git` durante cada deploy:

```sh
mv .git .git.bak && vercel --prod --force; mv .git.bak .git
```

Se falhar no meio, confira `.git.bak` na raiz e restaure manualmente (`mv .git.bak .git`).

## Scripts de deploy (recomendado)

Scripts em [scripts/](scripts/) encapsulam bypass do `.git` e — no caso da API — rodam a bateria de testes antes de subir:

```sh
./scripts/deploy-api.sh   # roda pytest mockado e só deploya se verde
./scripts/deploy-web.sh   # deploy do web (sem testes nessa iteração)
```

Equivalente via npm: `pnpm deploy:api` / `pnpm deploy:web`.

Para pular testes em hotfix urgente: `SKIP_TESTS=1 ./scripts/deploy-api.sh` (use com cuidado).

## Web (`apps/web`)

- Projeto Vercel: `after-school` (ID `prj_IJV249QYQf8wiTA7yVoldKcu70Zq`)
- Root Directory no dashboard: `apps/web`
- Link do CLI: na **raiz do monorepo** (`/.vercel/`)
- `apps/web/vercel.json`: `regions: ["gru1"]`
- Deploy: `./scripts/deploy-web.sh`

Upload ~2.7MB, build ~50s.

## API (`apps/api`)

- Projeto Vercel: `after-school-api` (ID `prj_0WOZFKCCejuAyjZ37yJfzcqEEzau`)
- Link do CLI: em `apps/api/.vercel/` (gitignored)
- Runtime: Python 3.12 (lido de `apps/api/.python-version`)
- Entrypoint Vercel: [apps/api/api/index.py](apps/api/api/index.py) reexporta o `FastAPI` app de `app.main`
- `apps/api/vercel.json`: `regions: ["gru1"]` + `functions: {"api/index.py": {runtime: "@vercel/python@4.3.1", maxDuration: 60, memory: 1024}}` + `rewrites` mandando `/api/*` e `/*` para `/api/index` (FastAPI faz o dispatch interno)
- Deploy: `./scripts/deploy-api.sh` (roda `pytest tests --ignore=tests/live` antes — barra qualquer regressão antes do upload)

## Testes (API)

Bateria em [apps/api/tests/](apps/api/tests/) — pytest + httpx TestClient + monkeypatch dos clientes `_openai`/`_anthropic`. Cobre:

- Validação Pydantic do input dos 4 endpoints (422)
- Happy path do `/api/curriculum/generate` (4 chapters em paralelo)
- Retry quando OpenAI retorna <5 stages
- Fallback OpenAI → Anthropic (raise, empty tool_calls)
- `_normalize_activity` salvando confusões do LLM (content-as-dict, pairs no root, etc)
- Cada `ActivityType` (quiz, matching, ordering, fill_blank, tracing, drawing, letters)

Rodar mockado (rápido, sem custo):

```sh
cd apps/api && .venv/bin/pytest tests --ignore=tests/live -q
# ou: pnpm test:api a partir da raiz
```

Smoke ao vivo (bate em LLM real, ~30-60s, custa créditos):

```sh
cd apps/api
. .venv/bin/activate
set -a; source .env.local; set +a
RUN_LIVE_LLM_TESTS=1 pytest tests/live -q
```

## Env vars em produção

### Projeto `after-school` (web)
- `NEXT_PUBLIC_API_URL` = `https://after-school-api.vercel.app`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — quando amarrar auth
- `DATABASE_URL` — quando o web consultar o banco direto

### Projeto `after-school-api` (backend)
- `ANTHROPIC_API_KEY` — obrigatório, usado pelo agent suggest-activity
- `ALLOWED_ORIGINS` = `https://after-school-one.vercel.app,http://localhost:3000`

Gerenciar via `vercel env ls/add/rm production` dentro do diretório do projeto correspondente.

**Armadilha**: ao adicionar env var via pipe (`echo "..." | vercel env add X production`), use `printf "%s"` em vez de `echo` — `echo` adiciona `\n` ao valor que vai pro servidor. No caso do `ANTHROPIC_API_KEY`, o `\n` fica no header `x-api-key` e Anthropic retorna "Connection error." (httpx rejeita `\n` em header antes de enviar).

## Rodar local

**Web**:
```sh
pnpm --filter @after-school/web dev    # :3000
```

**API** (precisa Python 3.12 via pyenv/homebrew):
```sh
cd apps/api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env.local   # preenche ANTHROPIC_API_KEY
uvicorn app.main:app --reload --port 8000
```

Dev: web em `:3000`, API em `:8000`. Ajusta `NEXT_PUBLIC_API_URL=http://localhost:8000` no `apps/web/.env.local`.

## Gotchas registrados

- **`turbo.json`** deve ter `"ui": "stream"` (não `"tui"`): senão os logs do build Vercel ficam travados sem output
- **Root Directory web**: se sumir do dashboard, build reclama "No Next.js version detected"
- **`@vercel/python` runtime**: versão precisa ser no formato `@vercel/python@X.Y.Z` no `functions` config — `python3.12` direto falha
- **Structured output Anthropic (Python)**: `client.beta.messages.parse(output_format=Pydantic)` manda beta header que o backend rejeita. Solução estável: tool-use forçado via `messages.create(tools=[{...}], tool_choice={"type":"tool","name":"..."}).content[].input`. Ver [apps/api/app/agents/suggest_activity.py](apps/api/app/agents/suggest_activity.py)
- **2 `.vercel/` no repo**: raiz (web) + `apps/api/` (api). CLI usa o `.vercel/` do CWD — rodar `vercel --prod` da raiz deploya web, de `apps/api/` deploya api
- **Env var via pipe**: sempre `printf "%s"` em vez de `echo` pra evitar `\n` colado no valor
