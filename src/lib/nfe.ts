import type { Category } from "./data";

export const FIXED_NATUREZA = "20401018";

export interface NFeItem {
  descricao: string;
  ncm: string;
  quantidade: number;
  unidade: string;
  valorUnitario: number;
  desconto?: number;
  valorTotal: number;
  categoria: Category;
  macro?: string;
  marca?: string;
  observacao?: string;
}

export interface NFe {
  id: string;
  arquivo: string;
  numero: string;
  dataEmissao: string;
  emitente: string;
  cnpj: string;
  /** Valor líquido final (já abatidos os descontos nos itens e o desconto geral da nota). */
  valorTotal: number;
  desconto?: number;
  observacoes?: string;
  natureza?: string;
  itens: NFeItem[];
  origem?: string;
  mesLancamento?: number;
  competencia?: string;
  vencimento?: string;
  emissaoOriginal?: string;
  avisos?: string[];
  xmlId?: string;
  tipoCusto?: "Netfoods" | "Mantimentos";
  rateio?: { codigo: string; setor: string; colaboradores: number; valor: number }[];
  rateioGravadoEm?: string;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

export function itemDiscount(item: Pick<NFeItem, "desconto">): number {
  const value = Number(item.desconto ?? 0);
  return Number.isFinite(value) && value > 0 ? round2(value) : 0;
}

export function noteDiscount(note: Pick<NFe, "desconto">): number {
  const value = Number(note.desconto ?? 0);
  return Number.isFinite(value) && value > 0 ? round2(value) : 0;
}

export function noteGrossValue(note: Pick<NFe, "valorTotal" | "desconto">): number {
  return round2(Number(note.valorTotal || 0) + noteDiscount(note));
}

export function noteNatureza(note: Pick<NFe, "natureza">): string {
  return note.natureza?.trim() || FIXED_NATUREZA;
}

const RULES: [Category, RegExp][] = [
  ["Descartáveis/Embalagens", /descart|embalag|copo|guardanap|marmit|sacol|filme|papel|talher|luva/i],
  ["Laticínios", /leite|queijo|iogurte|manteiga|requeij|creme de leite|mussarela|nata/i],
  ["Carnes/Proteínas", /carne|frango|bovin|suin|peixe|fil[eé]|lingui|ovo|patinho|ac[eé]m|coxa|peito|bacon|presunto/i],
  ["Hortifrúti", /alface|tomate|cebola|batata|cenoura|fruta|banana|ma[cç][aã]|laranja|legume|verdura|alho|abobr|repolho|lim[aã]o/i],
];
const NCM_RULES: [Category, RegExp][] = [
  ["Carnes/Proteínas", /^0[1-3]|^0407|^16/],
  ["Laticínios", /^040[1-6]/],
  ["Hortifrúti", /^0[78]/],
  ["Descartáveis/Embalagens", /^39|^48/],
];

export function classify(desc: string, ncm: string): Category {
  for (const [c, r] of RULES) if (r.test(desc)) return c;
  for (const [c, r] of NCM_RULES) if (r.test(ncm)) return c;
  return "Mercearia";
}

const num = (s: string | null | undefined) => (s ? parseFloat(s) || 0 : 0);

export function parseNFe(xml: string, arquivo: string): NFe {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("XML inválido");
  const inf = doc.getElementsByTagName("infNFe")[0];
  if (!inf) throw new Error("Estrutura <infNFe> não encontrada");
  const q = (el: Element | undefined, tag: string) => el?.getElementsByTagName(tag)[0]?.textContent?.trim() ?? "";
  const ide = inf.getElementsByTagName("ide")[0];
  const emit = inf.getElementsByTagName("emit")[0];
  const total = inf.getElementsByTagName("ICMSTot")[0] ?? inf.getElementsByTagName("total")[0];
  const itens = Array.from(inf.getElementsByTagName("det")).map((det) => {
    const prod = det.getElementsByTagName("prod")[0];
    const descricao = q(prod, "xProd");
    const ncm = q(prod, "NCM");
    const vProd = num(q(prod, "vProd"));
    const vDesc = round2(num(q(prod, "vDesc")));
    const infAdProd = q(det, "infAdProd");
    return {
      descricao,
      ncm,
      quantidade: num(q(prod, "qCom")),
      unidade: q(prod, "uCom"),
      valorUnitario: num(q(prod, "vUnCom")),
      ...(vDesc > 0 ? { desconto: vDesc } : {}),
      valorTotal: Math.max(0, round2(vProd - vDesc)),
      categoria: classify(descricao, ncm),
      ...(infAdProd ? { observacao: infAdProd } : {}),
    };
  });
  const numero = q(ide, "nNF");
  const totalVDesc = round2(num(q(total, "vDesc")));
  const itemDiscountsSum = round2(itens.reduce((s, i) => s + itemDiscount(i), 0));
  const desconto = Math.max(0, round2(totalVDesc - itemDiscountsSum));
  const itemsNetSum = round2(itens.reduce((s, i) => s + i.valorTotal, 0));
  const vNF = num(q(total, "vNF"));
  const valorTotal = vNF > 0 ? round2(vNF) : Math.max(0, round2(itemsNetSum - desconto));

  return {
    id: inf.getAttribute("Id") || `${numero}-${arquivo}`,
    arquivo,
    numero,
    dataEmissao: q(ide, "dhEmi") || q(ide, "dEmi"),
    emitente: q(emit, "xNome"),
    cnpj: q(emit, "CNPJ"),
    valorTotal,
    desconto,
    natureza: FIXED_NATUREZA,
    observacoes: "",
    itens,
    origem: "xml",
  };
}

export const formatCnpj = (c: string) =>
  c.length === 14 ? c.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5") : c;
