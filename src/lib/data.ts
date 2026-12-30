import source from "./restaurante-2026.json";
import type { NFe } from "./nfe";

export const SHEET_NOTES: NFe[] = source.notas;

export const MONTHS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez",
] as const;

export const CATEGORIES = [
  "Carnes/Proteínas",
  "Hortifrúti",
  "Mercearia",
  "Laticínios",
  "Descartáveis/Embalagens",
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface MonthData {
  month: number; // 0-11
  netfoods: number;
  mantimentos: number;
  colaboradores: number;
  diasUteis: number;
  categorias: Record<Category, number>;
}

// Resumo literal da planilha; não há categorias de produtos informadas.
export const HISTORY: MonthData[] = source.months.map((m) => ({
  ...m, categorias: Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>,
}));

export const COST_CENTERS = [
  { codigo: "10100", setor: "DIRETORIA" },
  { codigo: "10200", setor: "ADMINISTRATIVO" },
  { codigo: "20130", setor: "ALMOXARIFADO" },
  { codigo: "20700", setor: "ANTISSEPTICO" },
  { codigo: "10802", setor: "COMERCIAL - ADM" },
  { codigo: "20500", setor: "EMBALAGEM + BLISTAGEM" },
  { codigo: "20300", setor: "ENCERDAGEM (TUFAGEM)" },
  { codigo: "20600", setor: "FIO DENTAL" },
  { codigo: "20800", setor: "GEL / CREME DENTAL" },
  { codigo: "20101", setor: "GESTÃO INDUSTRIAL" },
  { codigo: "20200", setor: "INJEÇÃO" },
  { codigo: "20102", setor: "MANUTENÇÃO" },
  { codigo: "10803", setor: "MARKETING" },
  { codigo: "29000", setor: "MONTAGEM / REVISÕES" },
  { codigo: "10601", setor: "P&D" },
  { codigo: "20120", setor: "QUALIDADE" },
  { codigo: "10400", setor: "RH / SEGURANÇA" },
  { codigo: "20701", setor: "SOPRO" },
  { codigo: "10700", setor: "LOGÍSTICA" },
  { codigo: "20400", setor: "MÁSCARA" },
];

export interface Workforce {
  heads: number[];
  diasUteis: number;
  informado: boolean;
}

export const OFFICIAL_WORKFORCE: Partial<Record<number, Workforce>> = Object.fromEntries(
  source.months.map((m) => [m.month, { heads: m.heads, diasUteis: m.diasUteis, informado: m.informado }]),
);

export function competenceKey(year: number, month: number): string {
  return `${year}.${String(month + 1).padStart(2, "0")}`;
}

export function currentYearMonth(now: Date = new Date()): { year: number; month: number } {
  const y = now.getFullYear();
  if (y < 2026) return { year: 2026, month: 11 };
  return { year: y, month: now.getMonth() };
}

export function getWorkforce(month: number, overrides: Partial<Record<string | number, Workforce>> = {}, year = 2026): Workforce {
  const key = competenceKey(year, month);
  if (overrides[key]) return overrides[key]!;
  if (year === 2026) {
    return overrides[month] ?? overrides[String(month)] ?? OFFICIAL_WORKFORCE[month] ?? { heads: COST_CENTERS.map(() => 0), diasUteis: 0, informado: false };
  }
  return { heads: COST_CENTERS.map(() => 0), diasUteis: 0, informado: false };
}

export const nonnegativeInteger = (value: number) => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

/** Uses the fiscal date as written in the document, without browser timezone conversion. */
export function invoiceMonth(date: string, year = 2026): number | null {
  const match = new RegExp(`^${year}-(0[1-9]|1[0-2])-\\d{2}(?:T|$)`).exec(date);
  return match?.[1] ? Number(match[1]) - 1 : null;
}

export const supplierKey = (name: string) => name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const isNetfoods = (name: string) => supplierKey(name).includes("NETFOODS");
export function normalizeCompetence(value: string | undefined): string | null {
  const match = /^(\d{4})[.\-](0[1-9]|1[0-2])(?:$|[-T])/.exec(value ?? "");
  return match ? `${match[1]}.${match[2]}` : null;
}
export function noteCompetence(n: Pick<NFe, "dataEmissao" | "mesLancamento" | "competencia">): string | null {
  if (n.competencia) return normalizeCompetence(n.competencia);
  // Legacy records are migrated once; new forms always require an explicit competence.
  return n.mesLancamento !== undefined ? `2026.${String(n.mesLancamento + 1).padStart(2, "0")}` : normalizeCompetence(n.dataEmissao);
}
export const accountingMonth = (n: Pick<NFe, "dataEmissao" | "mesLancamento" | "competencia">, year = 2026) => {
  const competence = noteCompetence(n);
  return competence?.startsWith(`${year}.`) ? Number(competence.slice(5)) - 1 : null;
};

/** Attach XML items to existing sheet entries, retaining their accounting month and original amount. */
export function mergeNotes(imported: NFe[], base: NFe[] = SHEET_NOTES): NFe[] {
  const result = base.map((n) => ({ ...n }));
  for (const n of imported) {
    const matches = result.filter((s) => s.origem === "planilha" && s.numero === n.numero && supplierKey(s.emitente) === supplierKey(n.emitente));
    if (matches.length && n.origem !== "manual") {
      for (const s of matches) {
        s.itens = n.itens;
        s.cnpj = n.cnpj;
        s.dataEmissao = n.dataEmissao;
        s.xmlId = n.id;
      }
    } else {
      const existing = result.findIndex((s) => s.id === n.id);
      if (existing >= 0) result[existing] = n;
      else result.push(n);
    }
  }
  return result;
}

export type CostNote = Pick<NFe, "dataEmissao" | "valorTotal"> & Partial<Pick<NFe, "mesLancamento" | "competencia" | "emitente" | "tipoCusto">>;
export const costType = (n: Pick<NFe, "emitente"> & Partial<Pick<NFe, "tipoCusto">>) => n.tipoCusto ?? (isNetfoods(n.emitente) ? "Netfoods" : "Mantimentos");

export function monthlyAmounts(month: number, notas: CostNote[], year = 2026) {
  const all = notas.filter((n) => accountingMonth(n, year) === month);
  const netfoods = all.filter((n) => costType({ emitente: n.emitente ?? "", ...(n.tipoCusto ? { tipoCusto: n.tipoCusto } : {}) }) === "Netfoods").reduce((s, n) => s + n.valorTotal, 0);
  const mantimentos = all.filter((n) => costType({ emitente: n.emitente ?? "", ...(n.tipoCusto ? { tipoCusto: n.tipoCusto } : {}) }) === "Mantimentos").reduce((s, n) => s + n.valorTotal, 0);
  return { netfoods, mantimentos };
}

export function monthlyCost(month: number, notas: CostNote[], year = 2026) {
  const amounts = monthlyAmounts(month, notas, year);
  return Math.round((amounts.netfoods + amounts.mantimentos) * 100) / 100;
}

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const pct = (v: number) => `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export function costPerMeal(m: Pick<MonthData, "netfoods" | "mantimentos" | "colaboradores" | "diasUteis">) {
  const total = m.netfoods + m.mantimentos;
  const refeicoes = m.colaboradores * m.diasUteis;
  return refeicoes ? total / refeicoes : 0;
}

/** Rateio proporcional ao nº de colaboradores do setor; resíduo de arredondamento vai ao maior setor. */
export function allocate(total: number, centers: { colaboradores: number }[]) {
  const heads = centers.reduce((s, c) => s + c.colaboradores, 0);
  if (!heads) return centers.map(() => 0);
  const vals = centers.map((c) => Math.round((total * c.colaboradores * 100) / heads) / 100);
  const diff = Math.round((total - vals.reduce((a, b) => a + b, 0)) * 100) / 100;
  const maxI = centers.reduce((mi, c, i) => (c.colaboradores > (centers[mi]?.colaboradores ?? 0) ? i : mi), 0);
  vals[maxI] = Math.round(((vals[maxI] ?? 0) + diff) * 100) / 100;
  return vals;
}
