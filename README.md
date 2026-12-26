# RefeitórioPro · Gestão Financeira de Restaurante Corporativo

Aplicativo web de Gestão Financeira e Controle de Restaurante Corporativo voltado ao acompanhamento do exercício de 2026. O sistema processa notas fiscais eletrônicas (arquivos `.xml` de NF-e), registra lançamentos manuais e documentos `.pdf`, analisa despesas por fornecedor e por produto, gera o Espelho de Rateio contábil por centro de custo e sincroniza todas as alterações com uma planilha no Google Drive via Google Apps Script.

- **Planilha banco de dados (Google Drive):** [RefeitórioPro — Banco de Dados (Gestão de Restaurante Corporativo 2026)](https://docs.google.com/spreadsheets/d/1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E/edit)
- **API Google Apps Script (Web App ativo):** `https://script.google.com/macros/s/AKfycbz7i4cIg8mzUCpT-FVToh487JOCPfxNGYzSAJdhdJD1AyeGT4VP3jeAkTzwSs0Qc7ifjQ/exec`
- **Publicação estática:** preparado para **GitHub Pages** via GitHub Actions (`.github/workflows/deploy-pages.yml`).
- **Métrica-guia:** notas fiscais (NF-e) importadas, validadas e rateadas entre os 20 centros de custo oficiais a cada competência.

### 1. Design & UI

- **Estilo:** Dashboard corporativo moderno, limpo e intuitivo (estilo SaaS B2B), construído com **React 19**, **TypeScript**, **TanStack Start / Router**, **Tailwind CSS v4**, componentes **shadcn/ui** (Radix UI), ícones **lucide-react** e gráficos interativos em **Recharts**.
- **Navegação:** Barra lateral fixa (Sidebar) com marca **RefeitórioPro**, indicador de mês ativo, seletor global de competência no cabeçalho, botão de status/configuração de sincronização com o **Google Sheets** e acesso às 7 telas:
  1. Dashboard Geral (`/`)
  2. Visão Anual — Consolidado (`/anual`)
  3. Leitor de NF-e e Lançamentos (`/nfe`)
  4. Gastos por Produto (`/precos`)
  5. Despesas por Fornecedor (`/fornecedores`)
  6. Rateio por Competência (`/rateio-competencia`)
  7. Setores & Centros de Custo (`/centros-custo`)

### 2. Estrutura e Funcionalidades das Telas

#### Tela 1: Dashboard Geral (`/`)
- Filtro superior global por mês (`Jan/2026` a `Dez/2026`) e atalho para lançamento manual de notas.
- 4 Cards de KPI no topo:
  - **Custo Total do Mês (R$)**
  - **Gasto com Netfoods (R$ e % do total)**
  - **Gasto com Mantimentos (R$ e % do total)**
  - **Custo por Colaborador/Dia (R$)** com total de colaboradores e dias úteis informados.
- Gráfico de barras comparando a evolução mês a mês de **Netfoods vs. Mantimentos**.
- Gráfico de rosca exibindo a distribuição percentual de gastos por categoria de insumo (`Carnes/Proteínas`, `Hortifrúti`, `Mercearia`, `Laticínios`, `Descartáveis/Embalagens`).

#### Tela 2: Visão Anual — Consolidado (`/anual`)
- Consolidação de todas as competências de 2026 com totais anuais de Netfoods, Mantimentos, custo total, colaboradores e dias úteis.
- Edição rápida de parâmetros mensais, fechamento de competências e acesso direto a lançamentos.

#### Tela 3: Leitor de NF-e e Lançamentos (`/nfe`)
- Área de upload (Drag & Drop) para múltiplos arquivos `.xml` e `.pdf`:
  - **Arquivos `.xml`:** parser nativo no navegador (`DOMParser`) que lê `<infNFe>`, extraindo cabeçalho (`<nNF>`, `<dhEmi>`, `<xNome>`, `<CNPJ>`, `<vNF>`) e itens (`<det>`: descrição `<xProd>`, quantidade `<qCom>`, unidade `<uCom>`, valor unitário `<vUnCom>` e valor total `<vProd>`).
  - **Arquivos `.pdf`:** cadastro assistido que cria o registro da nota com o nome do arquivo para preenchimento manual dos valores e competência (sem extração automática de texto).
- Inclusão, edição e exclusão com confirmação de lançamentos (planilha, XML, PDF ou manuais), com competência obrigatória (`AAAA.MM`) e abertura do **Espelho de Rateio da Nota Fiscal** (com impressão/PDF, cópia formatada para ERP e edição de natureza contábil sem alterar o histórico).

#### Tela 4: Gastos por Produto (`/precos`)
- Importação de planilhas **Excel (`.xlsx`) / CSV** no modelo de 10 colunas com prévia, validação e controle de duplicidade.
- Lançamento manual de múltiplos itens e agrupamento histórico de preços por **Macro + unidade**, mantendo a base de produtos isolada do razão financeiro de NF-e.

#### Tela 5: Despesas por Fornecedor (`/fornecedores`)
- Ranking e detalhamento de gastos por fornecedor, gestão de **aliases** (unificação de razões sociais) e importação/exportação da aba *Gasto por fornecedor* com reconciliação idempotente via lançamentos delta e histórico de importações.

#### Tela 6: Rateio por Competência (`/rateio-competencia`)
- Gestão de efetivo por competência (incluindo criação de novos meses, cópia de efetivo de mês anterior e escolha explícita entre recalcular ou preservar *snapshots* de notas já lançadas).
- Detalhamento do rateio gravado por nota fiscal e exportação da competência.

#### Tela 7: Setores & Centros de Custo (`/centros-custo`)
- Base oficial dos **20 centros de custo** da empresa, com edição de colaboradores por setor e dias úteis do mês.
- Cálculo automático do rateio proporcional ao efetivo, alocando eventual resíduo de arredondamento ao setor com maior número de colaboradores.

### 3. Regras de Negócio e Arquitetura de Dados

1. **Razão único derivado da base oficial:** os registros extraídos da planilha original residem em `src/lib/restaurante-2026.json` e são unificados no estado compartilhado (`src/lib/store.tsx`), de onde todas as telas derivam seus cálculos sem duplicação.
2. **Competência como eixo contábil:** todo cálculo mensal usa exclusivamente a competência normalizada (`AAAA.MM`), prevalecendo sobre data de emissão, vencimento ou aba da planilha de origem.
3. **Snapshots de rateio imutáveis por padrão:** cada nota grava o seu rateio no momento do lançamento; *snapshots* existentes só são recalculados mediante alteração do valor/competência da nota ou confirmação explícita de recálculo do efetivo.
4. **Efetivo mensal sem inferência:** o quadro de colaboradores é resolvido por competência; meses sem efetivo informado permanecem zerados até preenchimento manual.
5. **Reconciliação idempotente de fornecedores:** importações repetidas da planilha de fornecedores geram ajustes delta identificáveis sem duplicar notas existentes.
6. **Enriquecimento por XML sem dupla contagem:** ao importar o XML de uma nota já presente na planilha (mesmo fornecedor e número), o sistema anexa os itens fiscais preservando o valor, a competência e o rateio originais.
7. **Base de produtos independente:** compras detalhadas por produto são armazenadas separadamente do razão de notas fiscais e agrupadas por `Macro + unidade`.

### 4. Integração com Google Sheets (Banco de Dados no Drive)

A aplicação utiliza `localStorage` como cache local imediato e sincroniza o estado completo com a planilha [RefeitórioPro — Banco de Dados](https://docs.google.com/spreadsheets/d/1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E/edit) por meio de um Web App em **Google Apps Script** (`google-apps-script/Code.gs`):

- **Leitura automática ao abrir (`GET ?action=load`):** recupera o último estado salvo na planilha para que o usuário continue o trabalho em qualquer navegador ou dispositivo.
- **Gravação automática após alterações (`POST` em `text/plain`):** salva o snapshot integral sem perdas na aba `Estado_JSON` (fatiado em blocos seguros abaixo do limite de 50.000 caracteres/célula) e atualiza simultaneamente todas as abas legíveis para consulta direta no Google Drive.

| Aba da Planilha | Finalidade |
| :--- | :--- |
| `Config_Resumo` | Metadados de versão/sincronização e KPIs dinâmicos (`COUNTA`, `SUM`, `COUNTIF`). |
| `Centros_Custo` | Cadastro oficial dos 20 centros de custo utilizados no rateio. |
| `Efetivo_Mensal` | Colaboradores por setor (`heads_json`), total mensal e dias úteis por competência. |
| `Lancamentos_NFe` | Visão tabular de todas as notas fiscais, lançamentos manuais e ajustes delta. |
| `Fechamentos` | Status de fechamento mensal e valores consolidados de Netfoods e Mantimentos. |
| `Produtos` | Compras detalhadas por item, Macro, unidade e preço unitário. |
| `Aliases` | Mapeamento de padronização de nomes de fornecedores. |
| `Historico_Importacoes` | Auditoria das planilhas de fornecedores importadas. |
| `Estado_JSON` | Snapshot técnico completo (incluindo itens de NF-e e *snapshots* de rateio) para restauração fiel. |

Consulte o guia passo a passo completo em [`docs/GOOGLE_APPS_SCRIPT_SETUP.md`](docs/GOOGLE_APPS_SCRIPT_SETUP.md).

### 5. Publicação no GitHub Pages

O repositório já inclui modo SPA estático (`vite.config.ts`), roteamento com `basepath` dinâmico (`src/router.tsx`), script de pós-build (`scripts/prepare-gh-pages.mjs` para gerar `404.html` e `.nojekyll`) e workflow automatizado em `.github/workflows/deploy-pages.yml`.

Consulte o passo a passo de ativação e configuração dos *Secrets* em [`docs/GITHUB_PAGES_DEPLOY.md`](docs/GITHUB_PAGES_DEPLOY.md).

### 6. Desenvolvimento Local e Testes

Requisitos: **Node.js 20+** e **npm** (ou **Bun**).

```sh
git clone <url-do-repositorio>
cd <pasta-do-repositorio>
cp .env.example .env
npm install
npm run dev
```

Scripts disponíveis no `package.json`:

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento local com Vite. |
| `npm run test` | Executa toda a suíte de testes unitários e de roteamento com Vitest. |
| `npm run lint` | Executa verificação estática com ESLint. |
| `npm run build` | Gera o build padrão da aplicação. |
| `npm run build:gh-pages` | Gera o build estático SPA preparado para o GitHub Pages (`404.html` + `.nojekyll`). |

Arquivos de exemplo para testes locais estão disponíveis em `public/exemplos/nfe-exemplo.xml` e `public/exemplos/nfe-exemplo-2.xml`.
