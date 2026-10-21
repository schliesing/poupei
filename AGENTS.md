# PouPei

Painel de finanças pessoais gamificado (PWA). HTML + JavaScript puro, sem build. Dados no aparelho (localStorage) e sincronizados por conta no VPS.
Produto e regras de visual: `PRODUCT.md`. Como montar e checar: `docs/setup.md`. Dívida e contagens: `docs/quality.md`.

## Mapa
- `index.html`, `app.js`, `styles.css`: o app (casca estática pública; `/api/` e `/admin/` exigem login).
- `sw.js`: service worker. Toda publicação sobe `VERSAO` (`poupei-vN`).
- `pub/`: páginas públicas (entrar, instalar). `icons/`, `vendor/` (xlsx, não editar).
- `servidor/`: `poupei-dados.py` (API + Stripe + SQLite) e `poupei-avisos.py` (lembretes push). Rodam no VPS em `/opt/poupei/`; não vão pela publicação da casca.
- `arte/`: material de design (fora da publicação; logs de geração ficam fora do git).

## Comandos
- `npm run check`: autoteste das regras de lint + lint + checagem do Python.
- `npm run lint`: só o lint (tudo em aviso por enquanto).
- Ver no navegador: `python3 -m http.server 8080` na pasta e abrir `http://localhost:8080` (sem login e sem `/api/`, o app cai no modo do aparelho).

## Regras que não se negociam
- **Publicar só com pedido do Rafa**, e só pelo `./publicar.sh` (ele exclui docs, git, lint e servidor). Nunca o rsync antigo sem exclusões: ele mandaria `.git`, `docs` e `node_modules` para o site público.
- Chaves (Stripe, VAPID, Logto) só no cofre do VPS (`/root/bin/cofre`). Nunca em arquivo do repositório, nem de exemplo.
- Pagamento segue em modo **teste** (`/etc/poupei/modo`). Ir para o real só com ok do Rafa.
- Visual claro e fosco, cartões pastel, ícones 3D, verde de destaque. Nada de gradiente roxo nem "cara de IA".
- Interface e textos em português do Brasil.
- Arquivos novos com até 350 linhas; `app.js` (1.075) está na fila para quebrar, sem pressa.
