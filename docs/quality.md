# Qualidade

## Linha de base (19/10/2026)
- `npm run lint:rules`: ok.
- `npm run lint`: 0 erros, 25 avisos.
- `npm run check:py`: ok.

| Regra | Avisos | Onde |
|---|---|---|
| no-unused-vars | 21 | app.js, sw.js, pub/ |
| no-useless-assignment | 3 | app.js:587, pub/entrar.js:12, sw.js:103 |
| quality/max-lines (350) | 1 | app.js (1.075 linhas) |

Promover uma regra para "error" quando a contagem dela zerar.

## Fila
- Quebrar `app.js` por área (lançamentos, plano, gamificação, sincronização, exportação), sem mudar comportamento.
- Sem testes automáticos ainda. Primeiro candidato: a mesclagem do servidor (`servidor/poupei-dados.py`, lançamentos por id, `apagados`, `perfilEm`).
