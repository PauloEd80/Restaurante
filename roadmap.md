# Roadmap & Histórico de Entregas — RefeitórioPro

## Entregas Concluídas

### v1.0 · Rateio oficial e base histórica 2026
- [x] Substituir os setores pelos 20 centros de custo oficiais e vincular quadros ao mês.
- [x] Permitir editar colaboradores e dias úteis por mês e exibir resumo e tabela ordenada.
- [x] Exibir rateio no detalhe das notas fiscais existentes.
- [x] Substituir histórico, fornecedores e quadros pelos registros da planilha real (`src/lib/restaurante-2026.json`).
- [x] Exibir notas da planilha sem inventar produtos e evitar duplicação ao enriquecer com XMLs.
- [x] Testar fórmulas, quadros oficiais, divergências da origem e fluxo nas telas.

### v1.1 · Controle de gastos por produto e gestão integrada de lançamentos
- [x] Importar Excel/CSV de produtos com prévia, validação e controle de duplicidade.
- [x] Disponibilizar modelo de dez colunas e lançamento manual de múltiplos itens.
- [x] Agrupar preços por Macro e unidade, preservando o isolamento em relação ao razão financeiro.
- [x] Centralizar notas da planilha, XML, PDF (cadastro assistido) e manuais com persistência local e restauração da origem.
- [x] Criar inclusão, edição e exclusão com confirmação, recalculando dashboard, consolidado, fornecedores, rateio e produtos.
- [x] Disponibilizar lançamentos e parâmetros mensais no Dashboard e na Visão Anual.

### v1.2 · Competência, histórico por nota e Espelho de Rateio
- [x] Importar/mesclar e exportar a aba *Gasto por fornecedor*, com prévia e histórico de importações.
- [x] Tornar competência obrigatória (`AAAA.MM`) e usar exclusivamente seu mês nos cálculos.
- [x] Criar Rateio por Competência, novos meses, cópia de efetivo e escolha explícita de recálculo.
- [x] Gravar *snapshot* de rateio por NF, exibir detalhes e exportar competência.
- [x] Criar Espelho de Rateio da Nota Fiscal com cabeçalho, quatro colunas, total e resumo contábil.
- [x] Abrir o espelho após lançamentos (manual, XML e PDF) e pelo histórico de notas, com impressão/PDF, cópia para ERP e edição de natureza sem alterar o histórico.
- [x] Validar regras de competência, espelho e fluxos integrados via testes automatizados (`src/test/`).

### v1.3 · Compatibilidade GitHub Pages e Banco de Dados Google Sheets
- [x] Configurar build SPA estático, `basepath` dinâmico, `404.html`, `.nojekyll` e workflow `.github/workflows/deploy-pages.yml`.
- [x] Criar planilha banco de dados no Google Drive com 9 abas estruturadas e fórmulas dinâmicas.
- [x] Implementar e publicar backend em Google Apps Script (`google-apps-script/Code.gs`) com leitura (`GET`) e gravação atômica (`POST`) vinculado à aplicação.
- [x] Integrar sincronização automática e manual no `AppProvider` (`src/lib/store.tsx`) e modal de configuração no cabeçalho (`GoogleSheetsSyncDialog`).
- [x] Refatorar toda a documentação (`README.md`, `AGENTS.md`, `src/routes/README.md` e guias em `docs/`).

## Próximos Passos (Backlog)

- [ ] Avaliar suporte a leitura automática de texto em DANFE `.pdf` (atualmente o upload de PDF opera como cadastro assistido).
- [ ] Adicionar controle de conflito otimista (aviso caso dois usuários editem a planilha simultaneamente em abas diferentes).
