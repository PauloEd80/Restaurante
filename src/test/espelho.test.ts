import { describe, expect, it } from "vitest";
import { snapshotNote } from "@/lib/competencia";
import { allocationCopy, allocationMirror, allocationMirrorTotals, formatCompetence, formatDocumentDate } from "@/lib/espelho";
import { FIXED_NATUREZA, noteDiscount, noteGrossValue, noteNatureza, type NFe } from "@/lib/nfe";

const note: NFe = {
  id: "nf-1",
  numero: "123",
  emitente: "Fornecedor A",
  arquivo: "",
  cnpj: "",
  dataEmissao: "2026-11-10",
  competencia: "2026.10",
  vencimento: "2026-12-10",
  valorTotal: 1850,
  desconto: 150,
  natureza: FIXED_NATUREZA,
  observacoes: "Desconto comercial acordado",
  itens: [],
};
const workforce = { heads: [2, 2, 15, 8, 0, 19, 14, 25, 11, 9, 17, 14, 2, 13, 2, 12, 6, 4, 10, 0], diasUteis: 21, informado: true };

describe("Espelho de Rateio da Nota Fiscal", () => {
  it("reproduz os vinte centros na ordem oficial e fecha o total líquido da NF com 185 funcionários", () => {
    const rows = allocationMirror(snapshotNote(note, workforce));
    expect(rows).toHaveLength(20);
    expect(rows[0]).toEqual({ codigo: "10100", setor: "DIRETORIA", colaboradores: 2, valor: 20 });
    expect(rows[4]?.codigo).toBe("20400");
    expect(rows[19]?.codigo).toBe("10802");
    expect(allocationMirrorTotals(rows)).toEqual({ colaboradores: 185, valor: 1850 });
  });

  it("não recalcula o espelho histórico quando o quadro atual muda", () => {
    const saved = snapshotNote(note, workforce);
    const rows = allocationMirror(saved);
    expect(rows[0]?.valor).toBe(20);
    expect(allocationMirrorTotals(rows).valor).toBe(note.valorTotal);
  });

  it("calcula valor bruto, desconto e natureza fixa 20401018 corretamente", () => {
    expect(noteDiscount(note)).toBe(150);
    expect(noteGrossValue(note)).toBe(2000);
    expect(noteNatureza(note)).toBe("20401018");
    expect(noteNatureza({ natureza: undefined })).toBe("20401018");
  });

  it("copia tabela e bloco contábil separados por tabulação, incluindo o total exato", () => {
    const text = allocationCopy(allocationMirror(snapshotNote(note, workforce)), note);
    expect(text.split("\n")[0]).toBe("Centro de Custo\tSetor\tValor Rateado (R$)\tQtd funcionários");
    expect(text).toContain("10100\tDIRETORIA\t20,00\t2");
    expect(text).toContain("TOTAL\t\t1.850,00\t185");
    expect(text).toContain("Natureza:\t20401018");
    expect(text).toContain("Desconto:\t150,00");
    expect(text).toContain("Observações:\tDesconto comercial acordado");
  });

  it("formata competência e vencimento para o documento", () => {
    expect(formatCompetence("2026.12")).toBe("12/2026");
    expect(formatDocumentDate("2026-12-10T00:00:00")).toBe("10/12/2026");
    expect(formatDocumentDate()).toBe("—");
  });
});
