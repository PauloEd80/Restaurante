import type { NFe } from "./nfe";
import { competenceKey, monthlyAmounts, type Workforce } from "./data";
import type { Closing } from "./store";

/** Em 2026, Jan–Out vêm fechados da planilha; Nov/Dez e todos os meses de 2027+ são editáveis. */
export const EDITABLE_MONTHS = [10, 11];

export function isEditableMonth(year: number, month: number): boolean {
  return year === 2026 ? EDITABLE_MONTHS.includes(month) : true;
}

export interface YearRow {
  month: number;
  total: number;
  netfoods: number;
  mantimentos: number;
  colaboradores: number;
  diasUteis: number;
  porMes: number;
  porDia: number;
  fechado: boolean;
}

export function yearRows(
  notas: NFe[],
  workforce: (m: number, y?: number) => Workforce,
  closings: Partial<Record<string | number, Closing>>,
  year = 2026,
): YearRow[] {
  return Array.from({ length: 12 }, (_, month) => {
    const a = monthlyAmounts(month, notas, year);
    const key = competenceKey(year, month);
    const c = closings[key] ?? (year === 2026 ? closings[month] ?? closings[String(month)] : undefined);
    const netfoods = a.netfoods;
    const mantimentos = a.mantimentos;
    const total = Math.round((netfoods + mantimentos) * 100) / 100;
    const w = workforce(month, year);
    const colaboradores = w.heads.reduce((s, n) => s + n, 0);
    const porMes = colaboradores ? total / colaboradores : 0;
    const porDia = w.diasUteis ? porMes / w.diasUteis : 0;
    const fechado = isEditableMonth(year, month) ? !!c?.fechado : true;
    return { month, total, netfoods, mantimentos, colaboradores, diasUteis: w.diasUteis, porMes, porDia, fechado };
  });
}

export function yearSummary(rows: YearRow[]) {
  const r = rows.filter((x) => x.fechado);
  const n = r.length || 1;
  const sum = (k: keyof YearRow) => r.reduce((s, x) => s + (x[k] as number), 0);
  const total = sum("total");
  return {
    meses: r.length,
    total,
    netfoods: sum("netfoods"),
    mantimentos: sum("mantimentos"),
    colaboradores: sum("colaboradores") / n,
    diasUteis: sum("diasUteis"),
    porMes: sum("porMes") / n,
    porDia: sum("porDia") / n,
  };
}
