# Rotas da Aplicação (`src/routes/`)

O **RefeitórioPro** utiliza **TanStack Start / TanStack Router** com roteamento baseado em arquivos. Cada arquivo `.tsx` neste diretório define uma rota da aplicação, envolvida pelo layout raiz em `src/routes/__root.tsx` (que fornece `QueryClientProvider`, `AppProvider`, `AppShell` e `Toaster`).

## Mapa de Rotas Atuais

| Arquivo | Caminho | Tela / Responsabilidade |
| :--- | :--- | :--- |
| `__root.tsx` | Layout raiz | Shell HTML (`pt-BR`), barra lateral, cabeçalho com filtro de mês e sincronização Google Sheets, páginas 404/erro. |
| `index.tsx` | `/` | **Dashboard Geral:** KPIs do mês, Netfoods vs. Mantimentos e distribuição por categoria. |
| `anual.tsx` | `/anual` | **Visão Anual (Consolidado):** comparativo dos 12 meses de 2026, fechamentos e parâmetros mensais. |
| `nfe.tsx` | `/nfe` | **Leitor de NF-e e Lançamentos:** upload de `.xml` (parser automático) e `.pdf` (cadastro assistido), CRUD de notas e Espelho de Rateio. |
| `precos.tsx` | `/precos` | **Gastos por Produto:** importação Excel/CSV (10 colunas), lançamento manual e histórico de preços por Macro + unidade. |
| `fornecedores.tsx` | `/fornecedores` | **Despesas por Fornecedor:** análise por fornecedor, aliases e importação/exportação com reconciliação delta. |
| `rateio-competencia.tsx` | `/rateio-competencia` | **Rateio por Competência:** efetivo por competência (`AAAA.MM`), cópia de quadro, recálculo controlado e exportação. |
| `centros-custo.tsx` | `/centros-custo` | **Setores & Centros de Custo:** gestão dos 20 centros de custo oficiais e tabela de rateio mensal. |

## Notas para GitHub Pages

- O roteador (`src/router.tsx`) aplica automaticamente `basepath` a partir de `import.meta.env.BASE_URL` (definido por `VITE_BASE_PATH` no build do GitHub Pages).
- Sempre utilize `<Link to="...">` do `@tanstack/react-router` em vez de `<a href="/...">` para preservar o prefixo do subdiretório no GitHub Pages.
- O arquivo `src/routeTree.gen.ts` é gerado automaticamente pelo plugin do TanStack Router; não edite manualmente.
