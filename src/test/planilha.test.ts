import { describe, expect, it } from "vitest";
import { SHEET_NOTES, HISTORY, monthlyCost, monthlyAmounts, getWorkforce, mergeNotes, accountingMonth, supplierKey } from "@/lib/data";
import { buildProductHistory } from "@/lib/precos";

describe("dados reais da planilha", () => {
  it("preserva os 595 lançamentos e calcula os totais exclusivamente por competência", () => {
    expect(SHEET_NOTES).toHaveLength(595);
    expect(HISTORY.map((h) => monthlyCost(h.month, SHEET_NOTES))).toEqual([88312.39,82901.07,67083.84,120340.27,74501.18,121017.80,67812.73,89417.42,87520.83,111186.53,17835.50,0]);
  });
  it("carrega os efetivos e dias úteis da origem sem preencher dezembro", () => {
    expect(HISTORY.map((h) => getWorkforce(h.month).heads.reduce((s,n) => s+n,0))).toEqual([205,195,191,195,195,198,195,192,184,185,184,0]);
    expect(HISTORY.map((h) => getWorkforce(h.month).diasUteis)).toEqual([20,17,22,20,20,20,21,21,21,21,19,22]);
    expect(getWorkforce(11).informado).toBe(false);
  });
  it("aloca a NF 756 em outubro pela competência, não em novembro pelo lançamento", () => {
    const n = SHEET_NOTES.find((n) => n.numero === "756");
    expect(n?.competencia).toBe("2026-10-01T00:00:00");
    expect(n && accountingMonth(n)).toBe(9);
    expect(monthlyAmounts(10, SHEET_NOTES).netfoods).toBe(0);
  });
  it("enriquece a nota com XML sem somar seu valor novamente", () => {
    const base = SHEET_NOTES.find((n) => n.numero === "756");
    if (!base) throw new Error("Nota ausente");
    const { origem, mesLancamento, ...fields } = base;
    const xml = {...fields, id: "xml-756", cnpj: "12345678901234", valorTotal: 19225.70};
    expect(mergeNotes([xml])).toHaveLength(595);
    expect(monthlyCost(10, mergeNotes([xml]))).toBe(17835.50);
    expect(mergeNotes([xml]).find((n) => n.numero === "756")?.cnpj).toBe("12345678901234");
  });
  it("não inventa produtos, categorias ou CNPJs", () => {
    expect(buildProductHistory(SHEET_NOTES, {})).toEqual([]);
    expect(SHEET_NOTES.every((n) => n.itens.length === 0 && n.cnpj === "")).toBe(true);
    expect(HISTORY.every((h) => Object.values(h.categorias).every((v) => v === 0))).toBe(true);
  });
  it("preserva e sinaliza datas inválidas e repetições da origem", () => {
    expect(SHEET_NOTES.find((n) => n.numero === "35388")?.dataEmissao).toBe("");
    expect(SHEET_NOTES.find((n) => n.numero === "35388")?.emissaoOriginal).toBe("1900-10-30T11:45:36");
    expect(SHEET_NOTES.filter((n) => n.numero === "226960")).toHaveLength(2);
    expect(SHEET_NOTES.filter((n) => n.numero === "226960").every((n) => n.avisos?.includes("Número e fornecedor repetidos na planilha"))).toBe(true);
  });
  it("obtém valores dos fornecedores pelas notas e não por percentuais fictícios", () => {
    const net = SHEET_NOTES.filter((n) => supplierKey(n.emitente) === "NETFOODSALIMENTOSLTDA").reduce((s,n) => s+n.valorTotal,0);
    expect(net).toBeCloseTo(388840.19,2);
  });
});