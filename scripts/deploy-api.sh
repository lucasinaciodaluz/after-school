#!/usr/bin/env bash
# Deploy do projeto `after-school-api` no Vercel, com bateria de testes
# antes pra barrar regressões.
#
# Fluxo:
#   1. Garante venv + deps de dev em apps/api/.venv
#   2. Roda pytest (mockado, sem live/) — falha aqui aborta o deploy
#   3. Esconde .git (bypass do author-verification — ver AGENTS.md)
#   4. vercel --prod --force no diretório apps/api/
#   5. Restaura .git mesmo em falha (trap)
#
# Uso:
#   ./scripts/deploy-api.sh
#
# Variáveis de ambiente:
#   SKIP_TESTS=1   pula a bateria (NÃO recomendado; use só em hotfix urgente)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
API_DIR="$ROOT/apps/api"

cd "$API_DIR"

# 1. venv + deps
if [ ! -d .venv ]; then
  echo "→ Criando venv em apps/api/.venv …"
  python3.12 -m venv .venv
fi
# shellcheck disable=SC1091
. .venv/bin/activate
echo "→ Instalando deps de dev …"
pip install -q -r requirements-dev.txt

# 2. pytest (excluindo live/)
if [ -z "${SKIP_TESTS:-}" ]; then
  echo "→ Rodando bateria de testes …"
  pytest tests --ignore=tests/live -x -q
else
  echo "⚠️  SKIP_TESTS=1 — testes pulados, deploy sem rede de segurança."
fi

# 3. bypass do author-verification + 4. deploy + 5. restore (trap)
cd "$ROOT"
echo "→ Escondendo .git pra bypass do author-verification …"
mv .git .git.bak
trap 'mv "$ROOT/.git.bak" "$ROOT/.git" 2>/dev/null || true' EXIT INT TERM

echo "→ Vercel deploy --prod do diretório apps/api/ …"
cd "$API_DIR"
vercel --prod --force
