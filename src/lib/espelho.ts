import { COST_CENTERS } from "./data";
import { FIXED_NATUREZA, noteDiscount, noteGrossValue, noteNatureza, type NFe } from "./nfe";

export interface AllocationMirrorRow {
  codigo: string;
  setor: string;
  colaboradores: number;
  valor: number;
}

/** Ordem oficial para exportação do Espelho de Rateio (.xlsx). */
export const OFFICIAL_MIRROR_ORDER = [
  "10100",
  "10200",
  "20130",
  "20700",
  "20400",
  "20500",
  "20300",
  "20600",
  "20800",
  "20101",
  "20200",
  "20102",
  "10803",
  "29000",
  "10601",
  "20120",
  "10400",
  "20701",
  "10700",
  "10802",
] as const;

/** Reproduz apenas o rateio gravado na nota na ordem oficial do espelho. */
export function allocationMirror(note: Pick<NFe, "rateio">): AllocationMirrorRow[] {
  const byCode = new Map(COST_CENTERS.map((center) => [center.codigo, center]));
  return OFFICIAL_MIRROR_ORDER.map((codigo) => {
    const center = byCode.get(codigo) ?? { codigo, setor: "" };
    const saved = note.rateio?.find((row) => row.codigo === codigo);
    return {
      codigo: center.codigo,
      setor: center.setor,
      colaboradores: saved?.colaboradores ?? 0,
      valor: saved?.valor ?? 0,
    };
  });
}

export function allocationMirrorTotals(rows: AllocationMirrorRow[]) {
  return {
    colaboradores: rows.reduce((sum, row) => sum + row.colaboradores, 0),
    valor: Math.round(rows.reduce((sum, row) => sum + row.valor, 0) * 100) / 100,
  };
}

const copyNumber = (value: number) =>
  value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Texto separado por tabulações para colar diretamente no Excel/ERP. */
export function allocationCopy(rows: AllocationMirrorRow[], note?: Partial<NFe>): string {
  const totals = allocationMirrorTotals(rows);
  const lines = [
    "Centro de Custo\tSetor\tValor Rateado (R$)\tQtd funcionários",
    ...rows.map((row) => `${row.codigo}\t${row.setor}\t${copyNumber(row.valor)}\t${row.colaboradores}`),
    `TOTAL\t\t${copyNumber(totals.valor)}\t${totals.colaboradores}`,
  ];

  if (note) {
    const desconto = noteDiscount({ desconto: note.desconto });
    const bruto = noteGrossValue({ valorTotal: note.valorTotal ?? totals.valor, desconto });
    lines.push("");
    lines.push("Referente à despesas do restaurante");
    lines.push(`Nota Fiscal:\t${note.numero ?? ""}`);
    lines.push(`Natureza:\t${noteNatureza({ natureza: note.natureza ?? FIXED_NATUREZA })}`);
    lines.push(`Vencimento:\t${formatDocumentDate(note.vencimento)}`);
    lines.push(`Fornecedor:\t${note.emitente ?? ""}`);
    lines.push(`Valor:\t${copyNumber(note.valorTotal ?? totals.valor)}`);
    if (desconto > 0) {
      lines.push(`Valor Bruto:\t${copyNumber(bruto)}`);
      lines.push(`Desconto:\t${copyNumber(desconto)}`);
    }
    if (note.observacoes?.trim()) {
      lines.push(`Observações:\t${note.observacoes.trim()}`);
    }
  }

  return lines.join("\n");
}

export const formatCompetence = (value: string | null): string =>
  value ? `${value.slice(5)}/${value.slice(0, 4)}` : "—";

export const formatDocumentDate = (value?: string): string =>
  value?.slice(0, 10).split("-").reverse().join("/") || "—";
