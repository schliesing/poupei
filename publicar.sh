#!/usr/bin/env bash
# Publica a casca estática do PouPei no VPS. Só rodar com ok do Rafa.
# Envia apenas o que o navegador usa; ferramentas, documentos e servidor ficam no Mac.
# Lembrete: subir a versão do cache em sw.js (poupei-vN) antes de publicar.
set -euo pipefail
cd "$(dirname "$0")"
rsync -az --delete \
  --exclude '.git' --exclude '.gitignore' --exclude 'node_modules' --exclude 'package*.json' \
  --exclude 'eslint.config.mjs' --exclude 'eslint-rules' --exclude 'docs' --exclude 'graphify-out' \
  --exclude 'AGENTS.md' --exclude 'CLAUDE.md' --exclude 'PRODUCT.md' --exclude 'publicar.sh' \
  --exclude 'arte' --exclude 'servidor' --exclude '.DS_Store' \
  ./ driago:/var/www/poupei.licitatech.online/
