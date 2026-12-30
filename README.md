# RefeitórioPro · Gestão Financeira de Restaurante Corporativo (v4 Multiano)

Aplicativo web de Gestão Financeira e Controle de Restaurante Corporativo com suporte **multiano (2026, 2027, 2028 e exercícios futuros)** e abertura automática no **mês/ano calendário atual**. O sistema processa notas fiscais eletrônicas (`.xml` de NF-e), registra lançamentos manuais e documentos `.pdf`, analisa despesas por fornecedor e por produto, gera o Espelho de Rateio contábil em Excel (`.xlsx`) por centro de custo e sincroniza todas as alterações em tempo real com uma planilha no Google Drive via Google Apps Script.

- **Planilha banco de dados (Google Drive):** [RefeitórioPro — Banco de Dados (Gestão de Restaurante Corporativo)](https://docs.google.com/spreadsheets/d/1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E/edit)
- **API Google Apps Script (Web App ativo):** `https://script.google.com/macros/s/AKfycbz7i4cIg8mzUCpT-FVToh487JOCPfxNGYzSAJdhdJD1AyeGT4VP3jeAkTzwSs0Qc7ifjQ/exec`
- **Publicação estática:** **GitHub Pages** (`https://pauloed80.github.io/Restaurante/`) via GitHub Actions (`.github/workflows/deploy-pages.yml`).
- **Métrica-guia:** notas fiscais (NF-e) importadas, validadas e rateadas entre os 20 centros de custo oficiais a cada competência (`AAAA.MM`).

## Novidades da Versão 4 (Multiano & Mês Atual Automático)

- **Abertura automática no mês atual:** ao abrir a aplicação, o seletor global inicia automaticamente no mês e ano correntes do calendário (substituindo o antigo padrão fixo em Outubro/2026).
- **Suporte completo a meses e anos futuros (2027, 2028+):**
  - Seletor global de **Mês + Ano** no cabeçalho de todas as telas, com opção **`+ Ano 2028` (e seguintes)** em 1 clique.
  - Botão **`+ Criar exercício`** na tela **Visão Anual (`/anual`)**, liberando todos os 12 meses de cada novo ano para preenchimento de efetivo, dias úteis, lançamentos e fechamento mensal.
  - Criação de qualquer competência futura (`AAAA.MM`) na tela **Rateio por Competência (`/rateio-competencia`)**, registrando automaticamente o novo exercício no seletor global e salvando no servidor.
  - Preservação integral dos dados históricos de 2026 (incluindo fechamentos Jan–Out/2026 e competências abertas Nov–Dez/2026).

## Funcionalidades Principais (v1 a v4)

### 1. Design, Navegação & Sincronização Segura
- **Stack:** React 19, TypeScript, TanStack Start / Router, Tailwind CSS v4, shadcn/ui (Radix UI), lucide-react, Recharts e SheetJS (`xlsx`).
- **Sincronização sempre ativa com proteção anti-sobrescrita:** conexão direta com o Google Sheets em nuvem (sem modo "Local" desconectado), controle otimista de concorrência (`expectedUpdatedAt` / `conflict: true`), mesclagem segura em caso de edição simultânea por múltiplos usuários e atualização automática ao retornar à aba (`visibilitychange`).
- **7 telas integradas:**
  1. **Dashboard Geral (`/`)** — KPIs do mês, evolução mensal Netfoods vs. Mantimentos do exercício selecionado e gráfico de categorias.
  2. **Visão Anual (`/anual`)** — Consolidado dos 12 meses do ano selecionado, criação de novos exercícios e controle de fechamento mensal.
  3. **Leitor de NF-e e Lançamentos (`/nfe`)** — Upload XML/PDF e cadastro manual com desconto na nota, desconto por item, observações, natureza contábil fixa `20401018` e **Espelho de Rateio (.xlsx)** no layout oficial (linhas 5 a 36) + cópia com tabulações para Excel.
  4. **Gastos por Produto (`/precos`)** — 16 unidades oficiais (`KG`, `Unidade`, `PCT`, `CX`, `Fardo`, `SC`, `BB`, `Pote`, `DUZ`, `BDJ`, `Balde`, `Grama`, `Litro`, `Sachê`, `Lata`, `Galão`), desconto por produto, campo de observação, escolha manual de categoria no cadastro, reclassificação rápida em 2 cliques na tabela e exportações avançadas em `.xlsx` (Gastos por Produto com filtros combináveis e Relatório de Variação de Preços em 3 abas ou filtro ativo).
  5. **Despesas por Fornecedor (`/fornecedores`)** — Ranking mensal e acumulado do exercício selecionado, gestão de aliases e importação/exportação idempotente.
  6. **Rateio por Competência (`/rateio-competencia`)** — Gestão de efetivo por competência (`AAAA.MM`), criação de meses futuros, cópia do efetivo do mês anterior, preservação ou recálculo de snapshots e exportação da competência em `.xlsx`.
  7. **Setores & Centros de Custo (`/centros-custo`)** — Cadastro dos 20 centros de custo oficiais e edição de colaboradores/dias úteis para o mês e ano ativos.

### 2. Integração com Google Sheets (`google-apps-script/Code.gs`)

| Aba da Planilha | Finalidade |
| :--- | :--- |
| `Config_Resumo` | Metadados de versão/sincronização e KPIs dinâmicos. |
| `Centros_Custo` | Cadastro oficial dos 20 centros de custo utilizados no rateio. |
| `Efetivo_Mensal` | Colaboradores por setor (`heads_json`), total mensal e dias úteis por competência (`AAAA.MM`). |
| `Lancamentos_NFe` | Notas fiscais, lançamentos manuais, desconto, natureza (`20401018`) e observações. |
| `Fechamentos` | Status de fechamento mensal multiano (`AAAA.MM`) e valores consolidados de Netfoods e Mantimentos. |
| `Produtos` | Compras detalhadas por item, Macro, categoria, unidade, desconto, valor líquido e observação. |
| `Aliases` | Padronização de nomes de fornecedores. |
| `Historico_Importacoes` | Auditoria das planilhas de fornecedores importadas. |
| `Estado_JSON` | Snapshot integral (incluindo `extraYears`, itens e snapshots de rateio) fatiado em blocos seguros. |

Consulte o guia completo em [`docs/GOOGLE_APPS_SCRIPT_SETUP.md`](docs/GOOGLE_APPS_SCRIPT_SETUP.md) e [`docs/GITHUB_PAGES_DEPLOY.md`](docs/GITHUB_PAGES_DEPLOY.md).

### 3. Desenvolvimento Local e Build

Requisitos: **Node.js 20+** e **npm**.

```sh
npm install
npm run dev          # servidor local
npm run test         # suíte Vitest
npm run build:gh-pages # build estático SPA para GitHub Pages
```
