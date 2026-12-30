# Guia de Publicação · GitHub Pages

O repositório está configurado para publicação contínua no **GitHub Pages** usando **GitHub Actions**, mantendo todas as rotas e funcionalidades da aplicação ativas sem servidor backend Node.js.

### 1. O que foi adaptado para o GitHub Pages

- **Build SPA estático (`vite.config.ts`):** quando `GITHUB_PAGES=true`, o TanStack Start gera a aplicação em modo SPA estático com `base` configurável via `VITE_BASE_PATH`.
- **Roteamento em subdiretório (`src/router.tsx`):** o `basepath` é derivado automaticamente de `import.meta.env.BASE_URL`, garantindo que links e navegação funcionem em `https://<usuario>.github.io/<repositorio>/`.
- **Fallback de rotas e ativos (`scripts/prepare-gh-pages.mjs`):** copia `index.html` para `404.html` (permitindo recarregar diretamente rotas como `/anual`, `/nfe` ou `/rateio-competencia`) e cria `.nojekyll`.
- **Pipeline automatizado (`.github/workflows/deploy-pages.yml`):** a cada `push` na branch `main`, executa `npm ci`, roda `npm run test`, compila com `npm run build:gh-pages` e publica o artefato oficial no GitHub Pages.

### 2. Passo a passo para publicar no GitHub

1. Crie ou abra o repositório no GitHub e envie os arquivos deste pacote para a branch `main`:
   ```sh
   git init
   git add .
   git commit -m "docs e feat: refatoração, GitHub Pages e banco de dados Google Sheets"
   git branch -M main
   git remote add origin https://github.com/<seu-usuario>/<seu-repositorio>.git
   git push -u origin main
   ```
2. No GitHub, acesse **Settings → Pages**.
3. Em **Build and deployment → Source**, selecione **GitHub Actions**.
4. (Recomendado) Em **Settings → Secrets and variables → Actions → Repository secrets**, adicione:
   - `VITE_GOOGLE_APPS_SCRIPT_URL`: URL do Web App publicada no Google Apps Script.
   - `VITE_GOOGLE_APPS_SCRIPT_TOKEN`: (opcional) mesmo valor de `SYNC_TOKEN` definido no Apps Script.
5. Acesse a aba **Actions** e acompanhe o workflow **Deploy RefeitórioPro no GitHub Pages**. Ao finalizar, o link publicado aparecerá no passo *deploy*.

### 3. Teste local simulando subdiretório do GitHub Pages

```sh
GITHUB_PAGES=true VITE_BASE_PATH=/Projeto_Camila_Gastos_restaurante/ npm run build:gh-pages
npm run preview
```
