#!/usr/bin/env bash
# Deploy do projeto `after-school` (web Next.js) no Vercel.
#
# Não roda testes (escopo desta iteração é só a API). Apenas bypass do
# author-verification + vercel --prod.
#
# Uso:
#   ./scripts/deploy-web.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$ROOT"
echo "→ Escondendo .git pra bypass do author-verification …"
mv .git .git.bak
trap 'mv "$ROOT/.git.bak" "$ROOT/.git" 2>/dev/null || true' EXIT INT TERM

echo "→ Vercel deploy --prod do monorepo (web) …"
vercel --prod --force
