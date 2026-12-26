import { describe, expect, it } from "vitest";
import { accountingMonth, costType, mergeNotes, monthlyAmounts, monthlyCost, SHEET_NOTES } from "@/lib/data";
import { buildProductHistory } from "@/lib/precos";
import type { NFe } from "@/lib/nfe";

const manual = (overrides: Partial<NFe> = {}): NFe => ({
  id: "manual-1", arquivo: "Lançamento manual", numero: "9001", dataEmissao: "2026-12-10",
  emitente: "FORNECEDOR NOVO", cnpj: "", valorTotal: 1250.5, itens: [], origem: "manual", ...overrides,
});

describe("gestão integrada de lançamentos", () => {
  it("classifica por fornecedor NET FOODS ou pela escolha manual editável", () => {
    expect(costType(manual({ emitente: "NET FOODS ALIMENTOS" }))).toBe("Netfoods");
    expect(costType(manual({ emitente: "NET FOODS ALIMENTOS", tipoCusto: "Mantimentos" }))).toBe("Mantimentos");
    expect(costType(manual({ emitente: "PADARIA", tipoCusto: "Netfoods" }))).toBe("Netfoods");
  });

  it("inclui um custo em dezembro pela emissão e recalcula Netfoods, Mantimentos e total", () => {
    const note = manual();
    expect(accountingMonth(note)).toBe(11);
    expect(monthlyAmounts(11, [note])).toEqual({ netfoods: 0, mantimentos: 1250.5 });
    expect(monthlyCost(11, [note, manual({ id: "manual-2", numero: "9002", valorTotal: 249.5, tipoCusto: "Netfoods" })])).toBe(1500);
  });

  it("edita o valor sem criar outra nota e exclui sem restaurar a planilha", () => {
    const added = mergeNotes([manual()], SHEET_NOTES);
    expect(added).toHaveLength(596);
    const edited = added.map((n) => n.id === "manual-1" ? { ...n, valorTotal: 500 } : n);
    expect(edited).toHaveLength(596);
    expect(monthlyCost(11, edited)).toBe(500);
    const removed = edited.filter((n) => n.id !== "manual-1");
    expect(removed).toHaveLength(595);
    expect(monthlyCost(11, removed)).toBe(0);
  });

  it("reimportar o mesmo XML não duplica o lançamento", () => {
    const xml = manual({ id: "NFe123", origem: "xml", numero: "ABC", valorTotal: 30 });
    const once = mergeNotes([xml], []);
    const twice = mergeNotes([{ ...xml, valorTotal: 35 }], once);
    expect(twice).toHaveLength(1);
    expect(twice[0]?.valorTotal).toBe(35);
  });

  it("usa a Macro dos itens manuais no preço médio e remove o histórico ao excluir a nota", () => {
    const note = manual({ itens: [
      { descricao: "ARROZ TIPO 1", macro: "Arroz", marca: "Marca A", ncm: "", quantidade: 10, unidade: "KG", valorUnitario: 20, valorTotal: 200, categoria: "Mercearia" },
      { descricao: "ARROZ AGULHA", macro: "Arroz", marca: "Marca B", ncm: "", quantidade: 10, unidade: "KG", valorUnitario: 30, valorTotal: 300, categoria: "Mercearia" },
    ], valorTotal: 500 });
    const history = buildProductHistory([note], {});
    expect(history).toHaveLength(1);
    expect(history[0]?.nome).toBe("ARROZ");
    expect(history[0]?.precoMedio).toBe(25);
    expect(buildProductHistory([note], {}, [], true)).toHaveLength(1);
    expect(buildProductHistory([], {})).toEqual([]);
  });
});
