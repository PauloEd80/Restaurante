import type { NFe } from "./nfe";
import { monthlyAmounts, type Workforce } from "./data";
import type { Closing } from "./store";

/** Months Jan–Oct are closed in the workbook; Nov/Dec count only after the user closes them. */
export const EDITABLE_MONTHS = [10, 11];

export interface YearRow { month: number; total: number; netfoods: number; mantimentos: number; colaboradores: number; diasUteis: number; porMes: number; porDia: number; fechado: boolean }

export function yearRows(notas: NFe[], workforce: (m: number) => Workforce, closings: Partial<Record<number, Closing>>): YearRow[] {
  return Array.from({ length: 12 }, (_, month) => {
    const a = monthlyAmounts(month, notas);
    const c = closings[month];
    const netfoods = a.netfoods;
    const mantimentos = a.mantimentos;
    const total = Math.round((netfoods + mantimentos) * 100) / 100;
    const w = workforce(month);
    const colaboradores = w.heads.reduce((s, n) => s + n, 0);
    const porMes = colaboradores ? total / colaboradores : 0;
    const porDia = w.diasUteis ? porMes / w.diasUteis : 0;
    const fechado = EDITABLE_MONTHS.includes(month) ? !!c?.fechado : true;
    return { month, total, netfoods, mantimentos, colaboradores, diasUteis: w.diasUteis, porMes, porDia, fechado };
  });
}

export function yearSummary(rows: YearRow[]) {
  const r = rows.filter((x) => x.fechado);
  const n = r.length || 1;
  const sum = (k: keyof YearRow) => r.reduce((s, x) => s + (x[k] as number), 0);
  const total = sum("total");
  return {
    meses: r.length, total, netfoods: sum("netfoods"), mantimentos: sum("mantimentos"),
    colaboradores: sum("colaboradores") / n, diasUteis: sum("diasUteis"),
    porMes: sum("porMes") / n, porDia: sum("porDia") / n,
  };
}
