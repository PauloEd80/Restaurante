import { describe, expect, it } from "vitest";
import { buildProductHistory, canonicalKey, normalizeName, statusDaVariacao } from "@/lib/precos";
import type { NFe } from "@/lib/nfe";

const nota = (numero: string, data: string, emitente: string, itens: [string, number, number][]): NFe => ({
  id: numero,
  arquivo: `${numero}.xml`,
  numero,
  dataEmissao: data,
  emitente,
  cnpj: "12345678000190",
  valorTotal: itens.reduce((s, [, q, v]) => s + q * v, 0),
  itens: itens.map(([descricao, quantidade, valorUnitario]) => ({
    descricao,
    ncm: "",
    quantidade,
    unidade: "KG",
    valorUnitario,
    valorTotal: quantidade * valorUnitario,
    categoria: "Mercearia" as const,
  })),
});

describe("status da variação", () => {
  it("acima de +3% é alerta de aumento", () => expect(statusDaVariacao(0.031)).toBe("acima"));
  it("abaixo de -3% é compra vantajosa", () => expect(statusDaVariacao(-0.031)).toBe("abaixo"));
  it("entre -3% e +3% é estável", () => {
    expect(statusDaVariacao(0.03)).toBe("media");
    expect(statusDaVariacao(-0.03)).toBe("media");
    expect(statusDaVariacao(0)).toBe("media");
  });
});

describe("normalização e apelidos", () => {
  it("normaliza acentos, caixa e espaços", () => {
    expect(normalizeName("  Filé de  Frango  ")).toBe("FILE DE FRANGO");
  });
  it("apelido redireciona para o nome padronizado", () => {
    const aliases = { "ALCATRA RESF": "ALCATRA BOVINA" };
    expect(canonicalKey("Alcatra Resf", aliases)).toBe("ALCATRA BOVINA");
    expect(canonicalKey("Arroz Tipo 1", aliases)).toBe("ARROZ TIPO 1");
  });
});

describe("histórico de preços", () => {
  const notas = [
    nota("1", "2026-10-01", "Forn A", [["ARROZ", 10, 20]]),
    nota("2", "2026-10-15", "Forn B", [["ARROZ", 30, 30]]),
    nota("3", "2026-11-02", "Forn A", [["ARROZ", 10, 40]]),
  ];

  it("calcula média ponderada, último e menor preço", () => {
    const [p] = buildProductHistory(notas, {});
    // média ponderada: (200+900+400)/50 = 30
    expect(p!.precoMedio).toBe(30);
    expect(p!.ultimoPreco).toBe(40);
    expect(p!.menorPreco).toBe(20);
    expect(p!.ultimoFornecedor).toBe("Forn A");
  });

  it("variação = (último - média) / média e dispara status correto", () => {
    const [p] = buildProductHistory(notas, {});
    expect(p!.variacao).toBeCloseTo((40 - 30) / 30, 6);
    expect(p!.status).toBe("acima");
  });

  it("compara fornecedores e aponta o mais barato", () => {
    const [p] = buildProductHistory(notas, {});
    expect(p!.maisBarato!.fornecedor).toBe("Forn A"); // (200+400)/20 = 30 vs Forn B = 30... empate resolve por ordem
    expect(p!.fornecedores).toHaveLength(2);
    expect(p!.diferencaFornecedores).not.toBeNull();
  });

  it("unifica variações de nome via apelido", () => {
    const comVariacao = [
      nota("1", "2026-10-01", "Forn A", [["ALCATRA RESF", 5, 40]]),
      nota("2", "2026-10-20", "Forn A", [["ALCATRA BOVINA KG", 5, 44]]),
    ];
    const semAlias = buildProductHistory(comVariacao, {});
    expect(semAlias).toHaveLength(2);
    const comAlias = buildProductHistory(comVariacao, { "ALCATRA RESF": "ALCATRA BOVINA KG" });
    expect(comAlias).toHaveLength(1);
    expect(comAlias[0]!.compras).toHaveLength(2);
  });
});
