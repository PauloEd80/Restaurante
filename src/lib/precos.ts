import type { NFe } from "./nfe";
import type { Category } from "./data";
import { classify } from "./nfe";
import { uniquePurchases, type ProductPurchase } from "./produtos";

export type PriceStatus = "acima" | "media" | "abaixo";

export interface Compra {
  data: string; // ISO
  nf: string;
  fornecedor: string;
  quantidade: number;
  unidade: string;
  precoUnitario: number;
  desconto?: number;
  valorTotal: number;
  descricao: string;
  marca: string;
  categoria?: Category;
  observacao?: string;
}

export interface FornecedorStats {
  fornecedor: string;
  precoMedio: number; // ponderado por quantidade
  compras: number;
}

export interface ProdutoHistorico {
  key: string; // nome padronizado (normalizado)
  macroKey: string; // chave normalizada da Macro (para classificação manual)
  nome: string; // nome de exibição
  categoria: Category;
  unidade: string;
  compras: Compra[]; // ordenadas por data crescente
  precoMedio: number; // ponderado por quantidade
  ultimoPreco: number;
  menorPreco: number;
  variacao: number; // fração (0.05 = +5%)
  status: PriceStatus;
  ultimoFornecedor: string;
  fornecedores: FornecedorStats[];
  maisBarato: FornecedorStats | null;
  diferencaFornecedores: number | null; // fração do mais caro vs mais barato
  quantidadeTotal: number;
  totalGasto: number;
}

/** Normaliza um nome de produto: maiúsculas, sem acentos, espaços únicos. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Aplica o mapa de apelidos (nome normalizado → nome padronizado normalizado). */
export function canonicalKey(descricao: string, aliases: Record<string, string>): string {
  const n = normalizeName(descricao);
  return aliases[n] ?? n;
}

export function statusDaVariacao(variacao: number): PriceStatus {
  if (variacao > 0.03) return "acima";
  if (variacao < -0.03) return "abaixo";
  return "media";
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Monta o histórico de preços por produto a partir das NF-e importadas. */
export function xmlPurchases(notas: NFe[], aliases: Record<string, string>): ProductPurchase[] {
  return notas.flatMap((n) =>
    n.itens.map((i) => ({
      fornecedor: n.emitente,
      notaFiscal: n.numero,
      emissao: n.dataEmissao.slice(0, 10),
      descricao: i.descricao,
      marca: i.marca || "Não se aplica",
      macro: canonicalKey(i.macro ?? i.descricao, aliases),
      unidade: i.unidade === "UN" ? "Unidade" : i.unidade,
      quantidade: i.quantidade,
      valorUnitario: i.valorUnitario,
      ...(i.desconto && i.desconto > 0 ? { desconto: i.desconto } : {}),
      valorTotal: i.valorTotal,
      categoria: i.categoria,
      ...(i.observacao ? { observacao: i.observacao } : {}),
    })),
  );
}

export function buildProductHistory(
  notas: NFe[],
  aliases: Record<string, string>,
  records: ProductPurchase[] = [],
  replaceXml = false,
  categoryOverrides: Record<string, Category> = {},
): ProdutoHistorico[] {
  const map = new Map<string, { macroKey: string; nome: string; categoria: Category; hasExplicitCategory: boolean; unidade: string; compras: Compra[] }>();

  const invoiceRecords = xmlPurchases(notas.filter((n) => !replaceXml || n.origem === "manual"), aliases);
  const purchases = uniquePurchases([...records, ...invoiceRecords]);
  for (const i of purchases) {
    const macroKey = canonicalKey(i.macro, aliases);
    const key = JSON.stringify([macroKey, normalizeName(i.unidade)]);
    const overrideCat = categoryOverrides[macroKey];
    const resolvedCategory = overrideCat ?? i.categoria ?? classify(i.descricao, "");
    const existing = map.get(key);
    const entry = existing ?? {
      macroKey,
      nome: i.macro.trim(),
      categoria: resolvedCategory,
      hasExplicitCategory: Boolean(overrideCat || i.categoria),
      unidade: i.unidade,
      compras: [],
    };
    if (!overrideCat && !entry.hasExplicitCategory && i.categoria) {
      entry.categoria = i.categoria;
      entry.hasExplicitCategory = true;
    }
    const effectiveUnitPrice = i.quantidade > 0 && i.desconto && i.desconto > 0
      ? round2(i.valorTotal / i.quantidade)
      : i.valorUnitario;
    entry.compras.push({
      data: i.emissao,
      nf: i.notaFiscal,
      fornecedor: i.fornecedor,
      quantidade: i.quantidade,
      unidade: i.unidade,
      precoUnitario: effectiveUnitPrice,
      ...(i.desconto && i.desconto > 0 ? { desconto: i.desconto } : {}),
      valorTotal: i.valorTotal,
      descricao: i.descricao,
      marca: i.marca,
      categoria: entry.categoria,
      ...(i.observacao ? { observacao: i.observacao } : {}),
    });
    map.set(key, entry);
  }

  return Array.from(map.entries())
    .map(([key, e]) => {
      const compras = [...e.compras].sort((a, b) => a.data.localeCompare(b.data));
      const qtdTotal = compras.reduce((s, c) => s + c.quantidade, 0);
      const valorTotal = compras.reduce((s, c) => s + c.valorTotal, 0);
      const precoMedio = qtdTotal ? valorTotal / qtdTotal : 0;
      const ultimo = compras[compras.length - 1];
      if (!ultimo) return null;
      const ultimoPreco = ultimo.precoUnitario;
      const menorPreco = Math.min(...compras.map((c) => c.precoUnitario));
      const variacao = precoMedio ? (ultimoPreco - precoMedio) / precoMedio : 0;

      const porForn = new Map<string, { qtd: number; valor: number; compras: number }>();
      for (const c of compras) {
        const f = porForn.get(c.fornecedor) ?? { qtd: 0, valor: 0, compras: 0 };
        f.qtd += c.quantidade;
        f.valor += c.valorTotal;
        f.compras++;
        porForn.set(c.fornecedor, f);
      }
      const fornecedores: FornecedorStats[] = Array.from(porForn.entries())
        .map(([fornecedor, f]) => ({ fornecedor, precoMedio: f.qtd ? round2(f.valor / f.qtd) : 0, compras: f.compras }))
        .sort((a, b) => a.precoMedio - b.precoMedio);
      const maisBarato = fornecedores.length > 1 ? fornecedores[0] ?? null : null;
      const maisCaro = fornecedores.length > 1 ? fornecedores[fornecedores.length - 1] ?? null : null;
      const diferencaFornecedores =
        maisBarato && maisCaro && maisBarato.precoMedio ? (maisCaro.precoMedio - maisBarato.precoMedio) / maisBarato.precoMedio : null;

      return {
        key,
        macroKey: e.macroKey,
        nome: e.nome,
        categoria: e.categoria,
        unidade: e.unidade,
        compras,
        precoMedio: round2(precoMedio),
        ultimoPreco,
        menorPreco,
        variacao,
        status: statusDaVariacao(variacao),
        ultimoFornecedor: ultimo.fornecedor,
        fornecedores,
        maisBarato,
        diferencaFornecedores,
        quantidadeTotal: qtdTotal,
        totalGasto: round2(valorTotal),
      } satisfies ProdutoHistorico;
    })
    .filter((p): p is ProdutoHistorico => p !== null)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}
