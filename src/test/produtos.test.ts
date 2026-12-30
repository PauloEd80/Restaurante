import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { PRODUCT_COLUMNS, UNITS, parseProductDate, parseProductSheet, productNetTotal, productTotal, uniquePurchases, validatePurchase, type ProductPurchase } from "@/lib/produtos";
import { buildProductHistory } from "@/lib/precos";

const purchase = (overrides: Partial<ProductPurchase> = {}): ProductPurchase => ({ fornecedor: "Fornecedor A", notaFiscal: "001", emissao: "2026-10-01", descricao: "ACEM RESF", marca: "Não se aplica", macro: "Acem bovino sem osso cubo", unidade: "KG", quantidade: 10, valorUnitario: 20, valorTotal: 200, ...overrides });
function sheet(rows: unknown[][], csv = false) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Planilha1");
  return csv ? new TextEncoder().encode(XLSX.utils.sheet_to_csv(book.Sheets['Planilha1'] ?? {}, { FS: ";" })).buffer : XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
const row = ["Fornecedor A", "001", "01/10/2026", "ACEM RESF", "", "Acem bovino sem osso cubo", "KG", "2,5", "R$ 20,00", 999];

describe("controle de produtos", () => {
  it("usa exatamente as dez colunas solicitadas", () => {
    expect(PRODUCT_COLUMNS).toEqual(["Fornecedor", "Nota fiscal", "Emissão", "Descrição do produto", "Marca", "Macro", "Unidade", "Quantidade", "Valor por unidade", "Valor total"]);
  });
  it("aceita as dezesseis unidades incluindo Litro, Sachê, Lata e Galão", () => {
    expect(UNITS).toEqual(["KG", "Unidade", "PCT", "CX", "Fardo", "SC", "BB", "Pote", "DUZ", "BDJ", "Balde", "Grama", "Litro", "Sachê", "Lata", "Galão"]);
    expect(validatePurchase(purchase({ unidade: "Litro" }))).toBeNull();
    expect(validatePurchase(purchase({ unidade: "Sachê" }))).toBeNull();
    expect(validatePurchase(purchase({ unidade: "Lata" }))).toBeNull();
    expect(validatePurchase(purchase({ unidade: "Galão" }))).toBeNull();
    expect(validatePurchase(purchase({ unidade: "Tonelada" }))).toBe("Unidade não reconhecida.");
  });
  it("calcula quantidade × valor por unidade e abate desconto do produto", () => {
    expect(productTotal(2.5, 20)).toBe(50);
    expect(productTotal(0, 20)).toBe(0);
    expect(productTotal(3, 0.1)).toBe(0.3);
    expect(productNetTotal(2.5, 20, 5.5)).toBe(44.5);
    expect(productNetTotal(1, 10, 25)).toBe(0);
  });
  it("importa Excel e recalcula o total, com marca padrão", () => {
    const result = parseProductSheet(sheet([Array.from(PRODUCT_COLUMNS), row]));
    expect(result.rows[0]).toEqual(purchase({ quantidade: 2.5, valorTotal: 50 }));
    expect(result.warnings).toHaveLength(1);
    expect(result.errors).toHaveLength(0);
  });
  it("importa CSV e mapeia colunas fora de ordem", () => {
    const result = parseProductSheet(sheet([Array.from(PRODUCT_COLUMNS).reverse(), [...row].reverse()], true));
    expect(result.rows[0]?.valorTotal).toBe(50);
    expect(result.rows[0]?.notaFiscal).toBe("001");
  });
  it("evita duplicidade por nota, produto e quantidade no mesmo fornecedor", () => {
    expect(uniquePurchases([purchase(), purchase({ descricao: " acem resf " })])).toHaveLength(1);
    expect(uniquePurchases([purchase(), purchase({ quantidade: 20 })])).toHaveLength(2);
    expect(uniquePurchases([purchase(), purchase({ fornecedor: "Fornecedor B" })])).toHaveLength(2);
    const result = parseProductSheet(sheet([Array.from(PRODUCT_COLUMNS), row, row]));
    expect(result.duplicates).toBe(1);
  });
  it("não admite data inexistente, quantidade zero ou desconto negativo", () => {
    expect(parseProductDate("31/02/2026")).toBe("");
    expect(parseProductDate("01/10/2026")).toBe("2026-10-01");
    expect(parseProductDate(46296)).toBe("2026-10-01");
    expect(validatePurchase(purchase({ quantidade: 0 }))).toBe("Quantidade deve ser maior que zero.");
    expect(validatePurchase(purchase({ valorUnitario: -1 }))).toBe("Valor por unidade inválido.");
    expect(validatePurchase(purchase({ desconto: -5 }))).toBe("Desconto do produto não pode ser negativo.");
  });
  it("agrupa descrições distintas pela Macro, aplica classificação manual e calcula totais", () => {
    const [p] = buildProductHistory(
      [],
      {},
      [purchase(), purchase({ notaFiscal: "002", emissao: "2026-10-15", descricao: "ACEM CUBOS", quantidade: 30, valorUnitario: 40, valorTotal: 1200, fornecedor: "Fornecedor B", observacao: "Corte especial" })],
      false,
      { "ACEM BOVINO SEM OSSO CUBO": "Mercearia" },
    );
    expect(p?.quantidadeTotal).toBe(40);
    expect(p?.totalGasto).toBe(1400);
    expect(p?.precoMedio).toBe(35);
    expect(p?.ultimoPreco).toBe(40);
    expect(p?.ultimoFornecedor).toBe("Fornecedor B");
    expect(p?.categoria).toBe("Mercearia");
    expect(p?.variacao).toBeCloseTo(5 / 35);
    expect(p?.status).toBe("acima");
  });
  it("não mistura unidades diferentes da mesma Macro", () => {
    const rows = buildProductHistory([], {}, [purchase(), purchase({ notaFiscal: "002", unidade: "CX" })]);
    expect(rows).toHaveLength(2);
    expect(rows.map((p) => p.quantidadeTotal)).toEqual([10, 10]);
  });
  it("substituição exclui XML somente do histórico de produtos", () => {
    const xml = { id: "xml", arquivo: "xml", emitente: "Fornecedor B", numero: "99", dataEmissao: "2026-10-02", cnpj: "", valorTotal: 30, itens: [{ descricao: "TOMATE", unidade: "KG", quantidade: 3, valorUnitario: 10, valorTotal: 30, ncm: "", categoria: "Hortifrúti" as const }] };
    expect(buildProductHistory([xml], {}, [purchase()], false)).toHaveLength(2);
    expect(buildProductHistory([xml], {}, [purchase()], true)).toHaveLength(1);
    expect(xml.valorTotal).toBe(30);
  });
});