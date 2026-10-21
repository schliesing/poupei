# Setup (19/10/2026, vibe-coding-toolkit 790a895)

## O que foi feito
- Repositório git criado (antes a pasta não tinha controle de versão). `.gitignore` deixa fora `node_modules`, `graphify-out`, caches do Python e os logs de geração de arte (`arte/log-*.txt`, até 3,9 MB cada).
- `AGENTS.md` (regras), `CLAUDE.md` (aponta para o AGENTS), `PRODUCT.md`, `docs/quality.md`.
- Lint: ESLint 10 com as regras de qualidade do toolkit em `eslint-rules/`. Tudo em aviso. `package.json` existe só para isso.
- `publicar.sh`: publicação segura (só a casca do app). **Não foi rodado.**
- Python: só `py_compile` (ruff não está instalado no Mac).
- Cópia da pasta antes do setup: `~/.claude/backups/painel-financas-antes-setup-20261019.tgz`.

## Montar do zero
1. Node 24 (`fnm use 24`) e `npm install`.
2. `npm run check`.

## Publicar (só com pedido do Rafa)
1. Subir `VERSAO` em `sw.js`.
2. `./publicar.sh`.
3. Mudança em `servidor/`: copiar para `/opt/poupei/` no VPS e reiniciar o serviço `poupei-dados` (fora deste script, de propósito).
