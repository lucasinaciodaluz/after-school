# Débito técnico

Itens identificados mas não priorizados. Cada um tem contexto suficiente pra retomada sem refazer a investigação. Quando começar um, mova pra branch e remova daqui no commit que fecha.

---

## SSE streaming para geração de curriculum

**Identificado**: 2026-05-18.
**Status**: não implementado.
**Prioridade**: alta — depende do produto atingir famílias com 3+ filhos (cenário esperado como comum).

### Problema

Hoje o frontend chama `/api/curriculum/generate` **1 vez por filho cadastrado** no onboarding. Com famílias de 3+ filhos, três coisas pioram juntas:

1. **Rate limit dos providers**: cada criança já dispara 4 LLM calls em paralelo no servidor (`ThreadPoolExecutor(max_workers=4)` em [apps/api/app/agents/curriculum.py:449](apps/api/app/agents/curriculum.py#L449)). 3 filhos do browser ao mesmo tempo = 12 LLM calls concorrentes → 429 vira realidade em horário de pico.
2. **UX frágil**: browser segura N conexões longas em paralelo (~30s cada). Hiccup de rede no meio deixa um filho com curriculum incompleto sem feedback claro.
3. **Tempo percebido**: sem progresso real, espera de 30-60s parece travamento.

### Solução proposta

Endpoint único `POST /api/curriculum/generate-stream` aceitando `children: Child[]` e devolvendo `text/event-stream`.

**Backend** (FastAPI):
- `StreamingResponse` + `asyncio.as_completed` em ThreadPool — manda eventos na ordem em que terminam, não na ordem em que foram disparados.
- `Semaphore(8)` cap de concorrência LLM (previne 429 mesmo com muitos filhos).
- Cancelamento via `asyncio.CancelledError` quando o cliente desconecta — cancelar tasks pendentes pra não queimar crédito de LLM.

**Frontend**:
- `fetch` com leitura manual de `ReadableStream` (EventSource padrão não suporta POST).
- Parser de frames SSE (`\n\n` separa, prefixo `data: `) — ~30 linhas em `apps/web/src/lib/api.ts`.
- UI de progresso por filho na onboarding ("Lucas: 2/4 trilhas").

**Forma dos eventos**:
- `{ type: "chapter_done", childId, theme, chapter }` — chapter individual pronto
- `{ type: "chapter_error", childId, theme, message }` — falha isolada por chapter
- `{ type: "complete" }` — fim do stream

### Por que SSE e não batch

Um endpoint **batch síncrono** (1 request, 1 response no fim) resolveria rate limit e duplicação de calls, mas mantém o "spinner genérico" durante a espera. Pra 3+ filhos, o que faz diferença:
- Barra de progresso real ("Lucas: 2/4, Maria: 3/4")
- Curriculum **parcial usável** — filhos prontos viram navegáveis enquanto outros geram
- Falha por chapter aparece **na hora**, não no fim de tudo

### Pegadinhas conhecidas

- **Buffering em intermediários**: header `X-Accel-Buffering: no` previne. Vercel Fluid Compute suporta streaming nativo (validado nos docs), mas vale conferir o primeiro deploy.
- **Heartbeat**: emitir `: ping\n\n` a cada ~15s previne intermediários fecharem conexão idle. Importante porque chapters individuais podem demorar 30s.
- **Cancelamento server-side**: cliente fechou aba → cancelar tasks pendentes (rodar `task.cancel()` no `finally` do generator).
- **Testes**: mockar streams no pytest é mais chato que `TestClient` síncrono — provavelmente fixture nova que consome o ReadableStream e acumula eventos.
- **CORS preflight**: o `OPTIONS` segue igual; só muda o `Content-Type` da resposta do POST.

### Arquivos afetados (estimativa)

- [apps/api/app/agents/curriculum.py](apps/api/app/agents/curriculum.py) — função `generate_curriculum_stream` (async generator) que reusa `_generate_chapter` via `run_in_executor`
- [apps/api/app/main.py](apps/api/app/main.py) — novo endpoint com `StreamingResponse`
- [apps/api/app/schemas.py](apps/api/app/schemas.py) — `GenerateCurriculumBatchInput { children: list[Child] }`
- `apps/api/tests/test_curriculum_stream.py` — novo arquivo
- [apps/web/src/lib/api.ts](apps/web/src/lib/api.ts) — método `generateCurriculumStream(children, onEvent)` com callback
- [apps/web/src/app/onboarding/page.tsx](apps/web/src/app/onboarding/page.tsx) — substituir o loop de N requests por uma chamada streamada + UI de progresso por filho

### Esforço & quando atacar

**Estimativa**: ~1 dia (backend + frontend + testes).
**Trigger**: quando 3+ filhos virar regra OU quando aparecerem reclamações de espera no onboarding.

O contrato final no app não muda — segue sendo `Curriculum` por `childId` salvo em localStorage. Só muda a forma como chega.

**Referência de design**: discussão completa de tradeoffs e código de exemplo na conversa de 2026-05-18 (este arquivo originou-se dela).
