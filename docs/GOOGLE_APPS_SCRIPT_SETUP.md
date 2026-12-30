# Guia de Integração · Google Sheets como Banco de Dados (Google Apps Script)

Este guia documenta a integração ativa entre a aplicação **RefeitórioPro** (rodando no GitHub Pages ou localmente) e a planilha banco de dados criada no Google Drive.

### 1. Recursos já provisionados e vinculados

- **Planilha banco de dados:** [RefeitórioPro — Banco de Dados (Gestão de Restaurante Corporativo 2026)](https://docs.google.com/spreadsheets/d/1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E/edit)
- **ID da planilha:** `1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E`
- **Web App (Google Apps Script) ativo:** `https://script.google.com/macros/s/AKfycbz7i4cIg8mzUCpT-FVToh487JOCPfxNGYzSAJdhdJD1AyeGT4VP3jeAkTzwSs0Qc7ifjQ/exec`

A URL acima já está configurada como padrão em `src/lib/google-sheets-sync.ts` (`DEFAULT_WEB_APP_URL`) e em `.env.example`, portanto a aplicação publicada no GitHub Pages já inicia conectada à planilha automaticamente.

### 2. Como atualizar o script no futuro (se necessário)

1. Abra a planilha no Google Drive e acesse **Extensões → Apps Script**.
2. Edite `Código.gs` com base em [`google-apps-script/Code.gs`](../google-apps-script/Code.gs) e salve (`Ctrl + S`).
3. Para atualizar a mesma URL sem quebrá-la, use **Implantar → Gerenciar implantações → Editar (ícone de lápis) → Nova versão → Implantar**.
4. (Opcional — recomendado para restringir escrita) Em **Configurações do Projeto → Propriedades do script**, adicione:
   - **Propriedade:** `SYNC_TOKEN`
   - **Valor:** uma chave secreta de sua escolha (informe a mesma chave no modal **Google Sheets** da aplicação ou no Secret `VITE_GOOGLE_APPS_SCRIPT_TOKEN` do GitHub).

### 3. Como funciona a sincronização no dia a dia

- **Ao abrir a aplicação:** o `AppProvider` carrega o cache local (`localStorage`) instantaneamente e consulta `GET ?action=load` na planilha para restaurar a versão mais recente salva, permitindo continuar o trabalho de qualquer navegador ou dispositivo.
- **Ao editar qualquer dado:** lançamentos de NF-e (XML, PDF ou manual), efetivo mensal, snapshots de rateio, fechamentos, produtos, aliases ou importações de fornecedores são salvos automaticamente após 1,2 segundo (`POST` em `text/plain`), atualizando `Estado_JSON` e todas as abas legíveis da planilha.
- **Controles manuais:** clique no botão **Sincronizado / Sheets** no cabeçalho superior para testar a conexão, forçar **Carregar do Drive**, acionar **Salvar na planilha** (recomendado no primeiro acesso para enviar as 595 notas iniciais de 2026) ou trocar a URL/token em tempo de execução.

### 4. Contrato da API (`Code.gs`)

| Método | Endpoint / Payload | Retorno |
| :--- | :--- | :--- |
| `GET` | `?action=ping&token=...` | `{ ok, schemaVersion, spreadsheetId, spreadsheetName, updatedAt, totalChunks }` |
| `GET` | `?action=load&token=...` | `{ ok, empty, updatedAt, state }` |
| `POST` | `Content-Type: text/plain;charset=utf-8` com `{ action: "save", token?, source, state }` | `{ ok, updatedAt, counts }` |

> **Por que `text/plain` no `POST`?** O navegador envia `OPTIONS` (preflight CORS) quando recebe `application/json`, e o Google Apps Script não responde a `OPTIONS`. Usar `text/plain;charset=utf-8` com JSON no corpo elimina o preflight e garante funcionamento estável no GitHub Pages.
