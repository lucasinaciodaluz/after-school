# Primeiros Passos — setup

Complemento educacional com IA para pré-alfabetização.

Monorepo pnpm + Turborepo com:

- `apps/web` — Next.js 16 (App Router) + Tailwind v4 + shadcn/ui + Supabase (frontend puro)
- `apps/api` — FastAPI (Python 3.12) + Anthropic SDK (backend, deploy Vercel Python)
- `apps/mobile` — Expo SDK 55 + Expo Router (iOS/Android/Web)
- `packages/core` — domínio (onboarding, milestones, chapters)
- `packages/db` — Drizzle schema + client
- `packages/types` — Zod schemas compartilhados entre web e mobile

## 1. Rodando local

Pré-requisitos: Node 20+, pnpm 10+, Python 3.12 (via pyenv ou brew), CLI do Vercel (opcional), Expo CLI (opcional).

**Web + mobile**:

```bash
pnpm install          # instala tudo do monorepo JS
pnpm --filter @after-school/web dev      # :3000
pnpm --filter @after-school/mobile start # expo
```

**API Python**:

```bash
cd apps/api
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env.local     # preenche ANTHROPIC_API_KEY
uvicorn app.main:app --reload --port 8000    # :8000
```

Web aponta pra API via `NEXT_PUBLIC_API_URL` em `apps/web/.env.local` (default `http://localhost:8000` no `.env.example`).

## 2. Variáveis de ambiente

### `apps/web/.env.local`

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
DATABASE_URL=
```

### `apps/api/.env.local`

```env
ANTHROPIC_API_KEY=sk-ant-...
ALLOWED_ORIGINS=http://localhost:3000
```

### `apps/mobile/.env.local`

```env
EXPO_PUBLIC_API_URL=http://localhost:8000
# Android Emulator: http://10.0.2.2:8000
# Device físico: IP da máquina
```

## 3. Supabase (auth + banco)

1. Cria projeto em https://supabase.com
2. Copia URL, anon key e connection string (modo *Session pooler*)
3. Cola em `apps/web/.env.local`

## 4. Migrações do banco

```bash
pnpm --filter @after-school/db db:generate   # cria migration a partir do schema
pnpm --filter @after-school/db db:push       # aplica no Supabase
pnpm --filter @after-school/db db:studio     # abre UI
```

## 5. Deploy (Vercel via CLI)

Dois projetos Vercel — **web** (`after-school`) e **api** (`after-school-api`) — cada um com Root Directory diferente. Sem GitHub integration.

### 5.1. Configuração inicial (só na primeira vez)

**Projeto web (`after-school`, já existe)**:

- Dashboard → Settings → General → **Root Directory**: `apps/web`
- Settings → Environment Variables:
  - `NEXT_PUBLIC_API_URL` = `https://after-school-api.vercel.app`
- Link do CLI na **raiz do monorepo**:
  ```bash
  cd /Users/lucasinaciodaluz/projects/after-school
  vercel link --yes --project after-school
  ```

**Projeto api (`after-school-api`)**:

```bash
cd apps/api
vercel link --yes --project after-school-api  # cria/linka o projeto
printf "%s" "<sk-ant-...>" | vercel env add ANTHROPIC_API_KEY production
printf "%s" "https://after-school-one.vercel.app,http://localhost:3000" | vercel env add ALLOWED_ORIGINS production
```

> **IMPORTANTE**: sempre use `printf "%s"` (não `echo`) ao fazer pipe pra `vercel env add`. `echo` adiciona `\n` ao valor, e a chave Anthropic com `\n` no final vira "Connection error." no httpx quando tenta mandar no header `x-api-key`.

### 5.2. Deploy

Ambos usam o bypass `mv .git .git.bak` (autor dos commits não está verificado em GitHub).

**API** (deploya primeiro se houver mudança):
```bash
cd apps/api
mv ../../.git ../../.git.bak
vercel --prod --force
mv ../../.git.bak ../../.git
```

**Web**:
```bash
cd /Users/lucasinaciodaluz/projects/after-school
mv .git .git.bak
vercel --prod --force
mv .git.bak .git
```

Smoke test:
```bash
curl https://after-school-api.vercel.app/api/health   # {"ok":true}
curl https://after-school-one.vercel.app/home          # HTML da home
```

### 5.3. Env vars obrigatórias em prod

**apps/web (`after-school`)**:
- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (quando auth)

**apps/api (`after-school-api`)**:
- `ANTHROPIC_API_KEY`
- `ALLOWED_ORIGINS`

### 5.4. Gerenciamento de env vars

```bash
cd <diretório do projeto linkado>
vercel env ls                                    # lista
printf "%s" "<valor>" | vercel env add <NOME> production   # adiciona (pipe sem \n)
vercel env rm <NOME> production --yes            # remove
vercel env pull .env.local                       # puxa do Vercel pro local
```

## 6. Região e performance

Ambos em `gru1` (São Paulo) via `vercel.json` de cada app.

- Web (Next): auto-detect Node.js, Fluid Compute habilitado
- API (FastAPI): runtime `@vercel/python@4.3.1`, `maxDuration: 60`, `memory: 1024`

Cold start Python esperado: 600-900ms em prod; Fluid Compute mantém warm ~5min entre requests.

## 7. Segurança

- Nunca cole API keys em chats, PRs ou arquivos versionados. Se expôs, rotaciona em https://console.anthropic.com/settings/keys.
- `.env.local` de cada app está no `.gitignore` da raiz (pattern `.env*` com exceção de `.env.example`).
- Feedbacks/dados sensíveis: usa `feedbacks/` (já ignorado).

## 8. Próximos passos pedagógicos/produto

- [ ] RAG real em `packages/core/src/chapters/retriever.ts` substituindo MockRetriever (Qdrant em `sa-east-1` via `apps/api`)
- [ ] Ingestão de livros no `apps/api` (reaproveita `qdrant-scripts/`)
- [ ] Amarrar o formulário de onboarding a `INSERT` em `children` via endpoint FastAPI
- [ ] Magic link auth (Supabase Auth) no submit do onboarding
- [ ] Tela `/atividades` listando sugestões salvas
- [ ] Feedback do pai ("funcionou", "pulei") gravado para refinar prompt
- [ ] Onboarding por áudio (transcrição + extração via IA)
- [ ] Chapters com mapa de caça ao tesouro (stages visuais estilo Duolingo)
- [ ] Port das telas pro `apps/mobile` (já lê `EXPO_PUBLIC_API_URL`)
- [ ] Rate limit no endpoint (Upstash Redis via Marketplace)
- [ ] Observability: drains pra Sentry/Axiom
- [ ] LGPD: termo de consentimento + política de privacidade (dados de criança, art. 14)
