import { describe, it, expect } from "vitest";
import { yearRows, yearSummary, isEditableMonth } from "@/lib/anual";
import { getWorkforce, SHEET_NOTES, currentYearMonth } from "@/lib/data";

describe("visão anual", () => {
  const rows = yearRows(SHEET_NOTES, (m) => getWorkforce(m), {});
  const s = yearSummary(rows);
  it("consolida Jan–Out", () => {
    expect(s.meses).toBe(10);
    expect(s.total).toBeCloseTo(910094.06, 2);
    expect(s.colaboradores).toBeCloseTo(193.5, 1);
    expect(s.diasUteis).toBe(203);
  });
  it("Jan usa custos da competência", () => {
    expect(rows[0]?.porMes).toBeCloseTo(430.79, 2);
    expect(rows[0]?.porDia).toBeCloseTo(21.54, 2);
  });
  it("Nov entra ao fechar", () => {
    const r = yearRows([], (m) => getWorkforce(m), { 10: { fechado: true } });
    expect(yearSummary(r).meses).toBe(11);
  });

  it("suporta anos futuros (2027+) com todos os 12 meses editáveis", () => {
    expect(isEditableMonth(2026, 9)).toBe(false);
    expect(isEditableMonth(2026, 10)).toBe(true);
    expect(isEditableMonth(2027, 0)).toBe(true);
    const r2027 = yearRows([], (m) => getWorkforce(m, 2027), { "2027.01": { fechado: true } }, 2027);
    expect(yearSummary(r2027).meses).toBe(1);
    const ym = currentYearMonth(new Date("2027-02-15T12:00:00Z"));
    expect(ym).toEqual({ year: 2027, month: 1 });
  });
});
