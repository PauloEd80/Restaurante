import * as XLSX from "xlsx";
import { FIXED_NATUREZA, noteDiscount, noteGrossValue, noteNatureza, type NFe } from "./nfe";
import { allocationMirrorTotals, formatDocumentDate, type AllocationMirrorRow } from "./espelho";
import type { ProdutoHistorico, PriceStatus } from "./precos";
import { productDate, productDiscount, type ProductPurchase } from "./produtos";

function safeFilename(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "export";
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Gera e baixa o Espelho de Rateio (.xlsx) exatamente na estrutura de células da planilha modelo:
 * - Linha 5: B5="Nota fiscal" | C5=[Número da NF]
 * - Linha 7: Cabeçalho em B7:E7
 * - Linhas 8..27: 20 centros de custo na ordem oficial
 * - Linha 28: TOTAL (com soma dinâmica de Valor Rateado e Qtd funcionários)
 * - Bloco Contábil a partir da linha 30
 */
export function exportAllocationMirrorXlsx(note: NFe, rows: AllocationMirrorRow[]): void {
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = {};
  const totals = allocationMirrorTotals(rows);
  const desconto = noteDiscount(note);
  const bruto = noteGrossValue(note);

  const setCell = (ref: string, value: string | number, numFmt?: string) => {
    ws[ref] = typeof value === "number"
      ? { t: "n", v: value, ...(numFmt ? { z: numFmt } : {}) }
      : { t: "s", v: value };
  };

  setCell("B5", "Nota fiscal");
  setCell("C5", note.numero || "");

  setCell("B7", "Centro de Custo");
  setCell("C7", "Setor");
  setCell("D7", "Valor Rateado (R$)");
  setCell("E7", "Qtd funcionários");

  const startRow = 8;
  rows.forEach((row, index) => {
    const r = startRow + index;
    setCell(`B${r}`, row.codigo);
    setCell(`C${r}`, row.setor);
    setCell(`D${r}`, round2(row.valor), '"R$" #,##0.00');
    setCell(`E${r}`, row.colaboradores, "#,##0");
  });

  const totalRow = startRow + rows.length;
  setCell(`B${totalRow}`, "TOTAL");
  ws[`D${totalRow}`] = { t: "n", f: `SUM(D${startRow}:D${totalRow - 1})`, v: totals.valor, z: '"R$" #,##0.00' };
  ws[`E${totalRow}`] = { t: "n", f: `SUM(E${startRow}:E${totalRow - 1})`, v: totals.colaboradores, z: "#,##0" };

  let accRow = Math.max(totalRow + 2, 30);
  setCell(`B${accRow}`, "Referente à despesas do restaurante");
  accRow++;
  setCell(`B${accRow}`, "Nota Fiscal:");
  setCell(`C${accRow}`, note.numero || "");
  accRow++;
  setCell(`B${accRow}`, "Natureza:");
  setCell(`C${accRow}`, noteNatureza(note) || FIXED_NATUREZA);
  accRow++;
  setCell(`B${accRow}`, "Vencimento:");
  setCell(`C${accRow}`, formatDocumentDate(note.vencimento));
  accRow++;
  setCell(`B${accRow}`, "Fornecedor:");
  setCell(`C${accRow}`, note.emitente || "");
  accRow++;
  setCell(`B${accRow}`, "Valor:");
  setCell(`C${accRow}`, round2(note.valorTotal), '"R$" #,##0.00');

  if (desconto > 0) {
    accRow++;
    setCell(`B${accRow}`, "Valor Bruto:");
    setCell(`C${accRow}`, bruto, '"R$" #,##0.00');
    accRow++;
    setCell(`B${accRow}`, "Desconto:");
    setCell(`C${accRow}`, desconto, '"R$" #,##0.00');
  }

  accRow++;
  setCell(`B${accRow}`, "Observações:");
  setCell(`C${accRow}`, note.observacoes?.trim() || "");

  ws["!ref"] = `A1:E${accRow}`;
  ws["!cols"] = [
    { wch: 3 },
    { wch: 24 },
    { wch: 36 },
    { wch: 20 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Espelho de Rateio");
  XLSX.writeFile(wb, `Espelho_Rateio_NF_${safeFilename(note.numero || note.id)}.xlsx`);
}

/** Exporta as compras filtradas na aba "Gasto por Produtos" (.xlsx). */
export function exportFilteredProductsXlsx(rows: ProductPurchase[], suffix = "todos"): void {
  const header = [
    "Fornecedor",
    "Nota fiscal",
    "Emissão",
    "Descrição do produto",
    "Marca",
    "Macro",
    "Categoria",
    "Unidade",
    "Quantidade",
    "Valor por unidade",
    "Desconto (R$)",
    "Valor total",
    "Observação",
  ];

  const dataRows = rows.map((r) => [
    r.fornecedor,
    r.notaFiscal,
    productDate(r.emissao),
    r.descricao,
    r.marca,
    r.macro,
    r.categoria ?? "",
    r.unidade,
    r.quantidade,
    round2(r.valorUnitario),
    productDiscount(r.desconto),
    round2(r.valorTotal),
    r.observacao ?? "",
  ]);

  const totalQtd = round2(rows.reduce((s, r) => s + r.quantidade, 0));
  const totalDesc = round2(rows.reduce((s, r) => s + productDiscount(r.desconto), 0));
  const totalVal = round2(rows.reduce((s, r) => s + r.valorTotal, 0));

  const aoa = [
    header,
    ...dataRows,
    ["TOTAL", "", "", "", "", "", "", "", totalQtd, "", totalDesc, totalVal, ""],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [
    { wch: 30 },
    { wch: 14 },
    { wch: 12 },
    { wch: 32 },
    { wch: 18 },
    { wch: 28 },
    { wch: 22 },
    { wch: 10 },
    { wch: 13 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 32 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Gastos por Produto");
  XLSX.writeFile(wb, `Gastos_por_Produto_${safeFilename(suffix)}.xlsx`);
}

const VARIATION_STATUS_LABEL: Record<PriceStatus, string> = {
  acima: "Aumento (> +3%)",
  media: "Estável (-3% a +3%)",
  abaixo: "Queda (< -3%)",
};

function variationSheet(items: ProdutoHistorico[]): XLSX.WorkSheet {
  const header = [
    "Produto (Macro)",
    "Categoria",
    "Último Fornecedor",
    "Data Última Compra",
    "Preço Médio Histórico (R$)",
    "Último Preço Pago (R$)",
    "Diferença (R$)",
    "Variação (%)",
    "Status",
  ];

  const rows = items.map((p) => {
    const lastCompra = p.compras[p.compras.length - 1];
    const diff = round2(p.ultimoPreco - p.precoMedio);
    return [
      p.nome,
      p.categoria,
      p.ultimoFornecedor,
      lastCompra?.data ? productDate(lastCompra.data) : "—",
      round2(p.precoMedio),
      round2(p.ultimoPreco),
      diff,
      round2(p.variacao * 100),
      VARIATION_STATUS_LABEL[p.status],
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  ws["!cols"] = [
    { wch: 32 },
    { wch: 22 },
    { wch: 30 },
    { wch: 18 },
    { wch: 22 },
    { wch: 20 },
    { wch: 15 },
    { wch: 14 },
    { wch: 20 },
  ];
  return ws;
}

/** Exporta relatório de variação de preços em 3 abas ou apenas o filtro ativo. */
export function exportPriceVariationXlsx(
  items: ProdutoHistorico[],
  mode: "complete" | "filtered",
  label = "filtro_ativo",
): void {
  const wb = XLSX.utils.book_new();
  if (mode === "complete") {
    XLSX.utils.book_append_sheet(wb, variationSheet(items.filter((p) => p.status === "acima")), "Itens com Aumento");
    XLSX.utils.book_append_sheet(wb, variationSheet(items.filter((p) => p.status === "media")), "Itens Estáveis");
    XLSX.utils.book_append_sheet(wb, variationSheet(items.filter((p) => p.status === "abaixo")), "Itens em Queda");
    XLSX.writeFile(wb, "Relatorio_Variacao_Precos_Completo.xlsx");
  } else {
    XLSX.utils.book_append_sheet(wb, variationSheet(items), "Variação de Preços");
    XLSX.writeFile(wb, `Relatorio_Variacao_Precos_${safeFilename(label)}.xlsx`);
  }
}
