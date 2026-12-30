import { describe, it, expect } from "vitest";
import { allocate, COST_CENTERS, getWorkforce, costPerMeal, invoiceMonth, monthlyCost, nonnegativeInteger } from "@/lib/data";
import { classify } from "@/lib/nfe";

describe("rateio", () => {
  it("cadastra exatamente os vinte centros oficiais", () => {
    expect(COST_CENTERS.map((c) => [c.codigo, c.setor])).toEqual([
      ["10100", "DIRETORIA"], ["10200", "ADMINISTRATIVO"], ["20130", "ALMOXARIFADO"], ["20700", "ANTISSEPTICO"], ["10802", "COMERCIAL - ADM"], ["20500", "EMBALAGEM + BLISTAGEM"], ["20300", "ENCERDAGEM (TUFAGEM)"], ["20600", "FIO DENTAL"], ["20800", "GEL / CREME DENTAL"], ["20101", "GESTÃO INDUSTRIAL"], ["20200", "INJEÇÃO"], ["20102", "MANUTENÇÃO"], ["10803", "MARKETING"], ["29000", "MONTAGEM / REVISÕES"], ["10601", "P&D"], ["20120", "QUALIDADE"], ["10400", "RH / SEGURANÇA"], ["20701", "SOPRO"], ["10700", "LOGÍSTICA"], ["20400", "MÁSCARA"],
    ]);
  });
  it("carrega janeiro com 205 colaboradores e 20 dias", () => {
    expect(getWorkforce(0).heads).toEqual([2,2,19,9,0,22,19,31,8,10,19,13,2,11,2,14,6,4,11,1]);
    expect(getWorkforce(0).heads.reduce((a,b) => a+b,0)).toBe(205);
    expect(getWorkforce(0).diasUteis).toBe(20);
  });
  it("carrega outubro com 185 colaboradores e 21 dias", () => {
    expect(getWorkforce(9).heads).toEqual([2,2,15,8,0,19,14,25,11,9,17,14,2,13,2,12,6,4,10,0]);
    expect(getWorkforce(9).heads.reduce((a,b) => a+b,0)).toBe(185);
    expect(getWorkforce(9).diasUteis).toBe(21);
  });
  it("calcula custo total dividido pelo efetivo e pelos dias", () => {
    expect(costPerMeal({netfoods: 41000, mantimentos: 0, colaboradores: 205, diasUteis: 20})).toBe(10);
    expect(costPerMeal({netfoods: 41000, mantimentos: 0, colaboradores: 0, diasUteis: 20})).toBe(0);
  });
  it("rateia cada nota pelo efetivo e mantém setores vazios em zero", () => {
    const values = allocate(1850, getWorkforce(9).heads.map((colaboradores) => ({colaboradores})));
    expect(values).toEqual([20,20,150,80,0,190,140,250,110,90,170,140,20,130,20,120,60,40,100,0]);
    expect(values.reduce((a,b) => a+b,0)).toBe(1850);
  });
  it("usa a data fiscal de 2026 sem mudar o mês pelo fuso", () => {
    expect(invoiceMonth("2026-10-31T23:30:00-03:00")).toBe(9);
    expect(invoiceMonth("2025-10-01")).toBeNull();
    expect(monthlyCost(9, [{dataEmissao: "2026-10-31T23:30:00-03:00", valorTotal: 1850}, {dataEmissao: "2025-10-01", valorTotal: 999}])).toBe(1850);
  });
  it("isola edições por mês sem inventar quadros ausentes", () => {
    const overrides = {10: {heads: [3, ...Array(19).fill(0)], diasUteis: 22, informado: true}};
    expect(getWorkforce(10, overrides).heads[0]).toBe(3);
    expect(getWorkforce(10, overrides).diasUteis).toBe(22);
    expect(getWorkforce(9, overrides).heads[0]).toBe(2);
    expect(getWorkforce(11).informado).toBe(false);
    expect(nonnegativeInteger(-3)).toBe(0);
    expect(nonnegativeInteger(2.5)).toBe(2);
  });
  it("divide proporcional aos colaboradores e fecha no total", () => {
    const v = allocate(1000, [{ colaboradores: 1 }, { colaboradores: 2 }, { colaboradores: 3 }]);
    expect(v.reduce((a, b) => a + b, 0)).toBeCloseTo(1000, 2);
    expect(v[0]).toBeCloseTo(166.67, 2);
  });
});
describe("classificação", () => {
  it("classifica por descrição", () => {
    expect(classify("FILE DE FRANGO CONG", "")).toBe("Carnes/Proteínas");
    expect(classify("ARROZ TIPO 1", "10063021")).toBe("Mercearia");
  });
});
