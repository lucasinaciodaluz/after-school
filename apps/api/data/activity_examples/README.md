# Atividades de referência (few-shot)

Pasta de atividades curadas que o agent de currículo usa como **few-shot** quando gera novos chapters e atividades extras. Cada arquivo é uma atividade exemplo + metadata pra recuperação por similaridade.

Existem duas formas de povoar essa pasta:

- **Manual**: edita JSON à mão seguindo o schema.
- **Automático**: roda `extract_pdf_examples.py` num PDF em `data/source_pdfs/`; a vision LLM extrai páginas e gera JSONs aqui.

## Schema

Um JSON por atividade. Schema completo em [`app/schemas.py:ActivityExample`](../../app/schemas.py).

```json
{
  "theme": "portugues",
  "ageRange": "4-5",
  "tags": ["rima", "consciencia-fonologica"],
  "notes": "Funcionou bem com crianças tímidas — o quiz é curto.",
  "source": {
    "kind": "manual",
    "book": "",
    "file": "",
    "page": null,
    "extractedBy": "",
    "extractedAt": ""
  },
  "activity": {
    "id": "quiz-rimas-iniciais",
    "type": "quiz",
    "title": "Quem rima com 'gato'?",
    "instructions": "...",
    "parentIntro": "...",
    "objective": "...",
    "items": [ ... ],
    "difficulty": "easy",
    "estimatedMinutes": 5
  }
}
```

### Campos do envelope

- `theme` — `portugues | matematica | mundo | arte` (mesmo enum do app).
- `ageRange` — string `"min-max"` em anos (ex: `"2-3"`, `"4-5"`).
- `tags` — habilidades/conceitos cobertos. Vão pro embedding.
- `notes` — observações da curadora.
- `source` — rastreabilidade. `kind="manual"` pra entradas humanas; `kind="pdf"` pra extrações automáticas (carrega `book`, `file`, `page`, `extractedBy`, `extractedAt`).
- `activity` — GeneratedActivity completa. Veja [`app/schemas.py:GeneratedActivity`](../../app/schemas.py) pras regras de `items` por tipo.

## Fluxo: PDFs → atividades

1. **Coloque o PDF** em [`data/source_pdfs/`](../source_pdfs/) (fora desta pasta — só JSON aqui).
2. **Dry-run** pra estimar custo (sem chamar LLM):
   ```sh
   cd apps/api && source .venv/bin/activate
   python scripts/extract_pdf_examples.py \
     --pdf "data/source_pdfs/Singapore Math 1A.pdf" \
     --book "Singapore Math 1A" \
     --age-range "6-7" \
     --pages 5-10 \
     --dry-run
   ```
3. **Extração real** — começa com poucas páginas pra validar qualidade:
   ```sh
   python scripts/extract_pdf_examples.py \
     --pdf "data/source_pdfs/Singapore Math 1A.pdf" \
     --book "Singapore Math 1A" \
     --age-range "6-7" \
     --pages 5-10 \
     --out-prefix singapore-1a
   ```
   Resultados: `singapore-1a-p005-<slug>.json`, etc. Re-rodar sobrescreve.
4. **Revise os JSONs** — atividades que dependem de imagem do livro (ex: "Quantas cenouras você vê?") tendem a sair defeituosas. Apague ou edite à mão.
5. **Roda full** se a amostra agradou:
   ```sh
   python scripts/extract_pdf_examples.py \
     --pdf "data/source_pdfs/Singapore Math 1A.pdf" \
     --book "Singapore Math 1A" \
     --age-range "6-7" \
     --out-prefix singapore-1a
   ```

### Flags úteis

- `--theme matematica` (default) — sobrescreva pra livros de outros temas.
- `--model gpt-4o-mini` (default) — barato e vision-capable. Use `gpt-5.4-mini` ou `gpt-4o` pra qualidade maior (mais caro).
- `--dpi 144` (default) — sobe pra 200+ se as páginas estiverem ilegíveis; aumenta custo.
- `--pages "5-10,15,20-22"` — combine ranges e páginas avulsas.

## Indexação no Qdrant

Depois de povoar a pasta (manual ou via PDF):

```sh
python scripts/ingest_examples.py        # idempotente
python scripts/ingest_examples.py --reset # recria collection do zero (limpa órfãos)
```

O script:
- Lê todos os `.json` desta pasta.
- Valida com o schema `ActivityExample`.
- Gera embedding (`text-embedding-3-small`) sobre `theme + ageRange + title + objective + parentIntro + tags + notes`.
- Faz upsert na collection `after-school-activities` do Qdrant. Payload inclui o **objeto inteiro**, com `source` — útil pra auditar de onde veio cada match.

## Como o agent usa

Em [`app/agents/curriculum.py`](../../app/agents/curriculum.py), antes de cada chamada OpenAI, [`retrieve_similar_activities(theme, age_months)`](../../app/rag.py) puxa os top-3 exemplos mais parecidos com o tema+idade da criança e injeta no prompt como bloco `## Atividades curadas de referência`. O modelo é instruído a usar como **padrão de estilo/qualidade, não copiar literalmente**.

## Boas práticas

- **1 atividade por arquivo** — fica fácil revisar/diff.
- Atividades visuais (depende de ilustração) **funcionam melhor reescritas** pra ficarem self-contained (ex: "tenho 6 cenouras, comi 2 — quantas sobram?" em vez de "quantas cenouras você vê?").
- Cubra os 7 tipos (`quiz`, `matching`, `ordering`, `fill_blank`, `tracing`, `drawing`, `letters`) pra o agent ter referência de cada formato.
- Misture dificuldades (`easy/medium/hard`) na mesma faixa etária.
