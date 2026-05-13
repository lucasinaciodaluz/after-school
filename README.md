# after-school

Monorepo do app **After School** — assistente pra mãe/tutora acompanhar a educação
em casa da criança, baseado em "A Mente Bem Treinada".

Stack: Next.js 16 (web) + FastAPI + Python 3.12 (api) + Expo (mobile, ainda esqueleto)
+ Drizzle/Postgres (db) + Qdrant Cloud (RAG sobre o livro) + OpenAI gpt-5.4-mini.

## Estrutura

```
apps/
  api/        FastAPI: suggest-activity, curriculum, extra-activity, activity-pdf
  web/        Next.js: onboarding, /home, /chapters/*, /atividades, /historico
  mobile/     Expo (esqueleto)
packages/
  core/       Tipos e utilitários compartilhados (chapters, library, milestones)
  types/      Schemas Zod compartilhados entre web e api
  db/         Drizzle + Postgres (scaffold)
qdrant-scripts/
              Pipeline RAG offline (test_agent, activities_agent, materials_agent,
              gen_chapters, gen_map_images)
```

## Rodar local

```sh
# Web (porta 3000)
pnpm --filter @after-school/web dev

# API (porta 8000)
cd apps/api
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env.local   # preenche ANTHROPIC_API_KEY, OPENAI_API_KEY, QDRANT_*
uvicorn app.main:app --reload --port 8000
```

Mais detalhes (deploy Vercel, gotchas, envs em prod) em [AGENTS.md](AGENTS.md).

---

## Versionamento

Seguimos [SemVer](https://semver.org/lang/pt-BR/) — `MAJOR.MINOR.PATCH`.
Enquanto o produto ainda não foi shipado pra produção, ficamos em `0.x.y`:
cada **minor** novo é uma release com features fechadas e estáveis.

Convenções:
- **Patch** (`0.x.Y`): correção de bug ou ajuste pequeno.
- **Minor** (`0.X.0`): nova feature ou conjunto coeso de features.
- **Major** (`X.0.0`): reservado pro v1.0 quando o app entrar em produção.

Cada versão é uma tag git: `git tag v0.4.0 && git push --tags`. Para
recuperar uma release: `git checkout v0.4.0`.

### v0.6.0 — 2026-05-13 · _Sugestão pela trilha + refazer trilhas_ (`55077ce`)
**Added**
- Helper `findNextPendingActivity` em `curriculum-storage`: varre os
  chapters na ordem fixa e retorna a primeira atividade pendente.
- `NextStepCard` na home substitui a sugestão livre quando há atividade
  pendente na trilha. Botão "Começar atividade" linka direto pro player;
  "Ver sugestão livre" cai pro fluxo antigo.
- `clearCurriculumAndProgress(childId)`: apaga curriculum + progresso
  dos 4 chapters da criança. Fotos do registro são preservadas.
- Pílula "Refazer trilhas" no painel de cada filho, com confirmação +
  overlay fullscreen igual ao do onboarding.

**Changed**
- Home só chama `/api/agents/suggest-activity` quando NÃO há atividade
  pendente no curriculum (economiza chamada de LLM + dá mais coerência).

### v0.5.0 — 2026-05-13 · _Timestamps e ritmo da semana_ (`b692664`)
**Added**
- `progress.ts` agora persiste timestamp (unix ms) por stage e atividade.
- Página `/historico/[childId]` lista as atividades feitas em ordem
  cronológica com label relativa ("hoje" / "ontem" / "há 3 dias").
- `WeekGrid` na home conta atividades feitas por dia da semana atual.

**Changed**
- Formato antigo de progresso (Set de ids) migra automaticamente para
  o novo (Record id → timestamp). Sem ação manual.

### v0.4.0 — 2026-05-13 · _Foto de conclusão e histórico do aluno_ (`c276d2d`)
**Added**
- Captura de foto por atividade. No celular abre a câmera traseira
  (`capture=environment`); no desktop, file picker.
- Compressão client-side (1280px, JPEG 0.85) antes de salvar.
- Galeria com lightbox, apagar individual, persistência em IndexedDB.
- Página `/historico/[childId]`: stats agregados (atividades feitas,
  etapas concluídas, fotos no registro), progresso por trilha, galeria
  consolidada e lista de atividades feitas linkando de volta.
- Pílula "Histórico" no painel do filho na home.

**Privacy**
- Fotos ficam **só no dispositivo**. Nada vai pro servidor.

### v0.3.0 — 2026-05-13 · _Exportar PDF e paginação_ (`c2aa63d`)
**Added**
- Endpoint `POST /api/curriculum/activity-pdf` rendera a atividade como
  PDF estilo "educação clássica" (pergaminho + ornamentos) com weasyprint.
  Templates específicos para os 7 tipos de player.
- Botão "Imprimir" na página da atividade dispara o download.
- Paginação em `/atividades`: 24 itens por página, janela de 5 com ellipsis,
  reset automático ao trocar filtro.

### v0.2.0 — 2026-05-13 · _Curriculum personalizado e biblioteca_ (`96b56f8`)
**Added**
- Endpoint `POST /api/curriculum/generate`: gera curriculum completo da
  criança (4 chapters em paralelo, ~15s) com RAG sobre o livro.
- Endpoint `POST /api/curriculum/extra-activity`: gera 1 atividade extra
  sob demanda dentro de um stage existente (~5s).
- RAG no `suggest_activity` (`apps/api/app/rag.py`, dense-only).
- Onboarding dispara a geração ao final, com overlay de loading.
  Curriculum salvo em `localStorage` (uma chave por filho).
- Página da atividade `/chapters/[id]/stages/[sid]/[aid]` com 7 players
  interativos: quiz, matching, ordering, fill_blank, tracing, drawing,
  letters.
- Campos `parentIntro` (roteiro pra mãe/tutora) e `objective`
  (habilidade trabalhada) em cada atividade.
- Botões "Marcar como feita", "Gerar outra atividade desta etapa" e
  "Voltar à trilha". Stage auto-completa quando todas suas atividades
  estão marcadas.
- Catálogo `/atividades` com 119 atividades pré-geradas + filtros.
- 4 mapas das trilhas gerados via OpenAI Images (`gpt-image-1.5`).
- Pipeline offline em `qdrant-scripts` (`gen_chapters.py`, etc.) com
  gpt-5.4-mini. 24 stages.json (4 temas × 6 bandas) substituindo o
  `mock-data` hardcoded.

**Changed**
- `MockRetriever` agora consome `stages.json` gerado por RAG (em vez de
  estágios hardcoded).

**Fixed**
- `apps/api/main.py` carregava `.env.local` depois dos imports — Anthropic
  cliente era instanciado sem `ANTHROPIC_API_KEY`.
- `materials_agent.py` importava `parse_activities` do módulo errado.
- LLM ocasionalmente colocava `pairs`/`question`/`sentence` no root em
  vez de `items[0]` — normalização defensiva no `packages/core/library`
  e no curriculum agent.

### v0.1.0 — 2026-04-23 · _Initial commit_ (`d38caa5`)
**Added**
- Monorepo Turbo + pnpm: `apps/{web,api,mobile}` + `packages/{core,types,db}` +
  `qdrant-scripts`.
- Web: onboarding multi-step, `/home` com sugestão do dia, painel por filho
  e preview de chapters mockados.
- API: FastAPI com endpoint `/api/agents/suggest-activity` (Anthropic
  Claude + tool-use forçado).
- Chapters com retriever mockado (stages hardcoded por tema × banda etária).

---

### Unreleased (em andamento)
Roadmap próximo.

- **App mobile (Expo)**: trilhas + players + foto no celular.
- **Persistência em backend**: a critério; opções abertas (Supabase,
  Postgres direto, Firebase). Hoje tudo é local (localStorage +
  IndexedDB) e sem auth.
- **Editar perfil da criança**: hoje só dá pra "refazer com perfil
  atual". Ideal poder atualizar idade/nível/interesses e regerar.

---

## Convenções

- **Branches**: `main` é estável. Feature branches são bem-vindas mas o
  fluxo atual é commit direto em `main`.
- **Commit messages**: 1ª linha curta descrevendo a feature; corpo com
  bullets por área (Backend / Frontend / Mobile / etc.). Co-autoria com
  Claude no rodapé quando aplicável.
- **Push**: `git push origin main`. O remote é `lucasinaciodaluz/after-school`.
- **Deploy**: via Vercel CLI (web e api separados). Detalhes e bypass do
  author-verification em [AGENTS.md](AGENTS.md).
