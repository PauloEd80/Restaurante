import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { accountingMonth, monthlyCost, noteCompetence, normalizeCompetence, COST_CENTERS } from '@/lib/data';
import { snapshotNote, saveWorkforceNotes, competenceWorkforce, previousCompetence } from '@/lib/competencia';
import { readSupplierSheet, reconcileSuppliers, supplierWorkbook, SUPPLIER_COLUMNS } from '@/lib/fornecedor-planilha';
import type { NFe } from '@/lib/nfe';
const note: NFe = { id: 'nf-1', numero: '1', emitente: 'Fornecedor A', arquivo: '', cnpj: '', dataEmissao: '2026-11-10', competencia: '2026.10', vencimento: '2026-12-10', valorTotal: 1850, itens: [] };
const w = { heads: [2, 2, 15, 8, 0, 19, 14, 25, 11, 9, 17, 14, 2, 13, 2, 12, 6, 4, 10, 0], diasUteis: 21, informado: true };
describe('competência e histórico da NF', () => {
  it('aloca outubro mesmo com emissão em novembro e vencimento em dezembro', () => {
    expect(accountingMonth(note)).toBe(9);
    expect(monthlyCost(9, [note])).toBe(1850);
    expect(monthlyCost(10, [note])).toBe(0);
    expect(monthlyCost(11, [note])).toBe(0);
  });
  it('normaliza competência obrigatória e rejeita mês inválido', () => {
    expect(normalizeCompetence('2026.10')).toBe('2026.10');
    expect(normalizeCompetence('2026-10-01T00:00:00')).toBe('2026.10');
    expect(normalizeCompetence('')).toBeNull();
    expect(noteCompetence({ ...note, competencia: '2026.13' })).toBeNull();
  });
  it('grava vinte setores, efetivo histórico e fórmula proporcional com fechamento de centavos', () => {
    const saved = snapshotNote(note, w);
    expect(saved.rateio).toHaveLength(20);
    expect(saved.rateio?.[0]).toEqual({ ...COST_CENTERS[0], colaboradores: 2, valor: 20 });
    expect(saved.rateio?.reduce((s, r) => s + r.valor, 0)).toBe(1850);
  });
  it('preserva notas anteriores quando salva apenas para próximas notas', () => {
    const saved = snapshotNote(note, w);
    const newW = { ...w, heads: [185, ...Array<number>(19).fill(0)] };
    expect(saveWorkforceNotes([saved], '2026.10', newW, false)[0]?.rateio?.[0]?.valor).toBe(20);
    expect(snapshotNote({ ...note, id: 'proxima' }, newW).rateio?.[0]?.valor).toBe(1850);
  });
  it('recalcula apenas notas da competência escolhida', () => {
    const saved = snapshotNote(note, w);
    const other = snapshotNote({ ...note, id: 'outra', competencia: '2026.11' }, w);
    const rows = saveWorkforceNotes([saved, other], '2026.10', { ...w, heads: [185, ...Array<number>(19).fill(0)] }, true);
    expect(rows[0]?.rateio?.[0]?.valor).toBe(1850);
    expect(rows[1]?.rateio?.[0]?.valor).toBe(20);
  });
  it('permite 2027 sem misturar com o consolidado 2026 e copia o mês anterior', () => {
    expect(previousCompetence('2027.01')).toBe('2026.12');
    expect(competenceWorkforce('2027.01', {}).heads.reduce((s, n) => s + n, 0)).toBe(0);
    expect(monthlyCost(0, [{ ...note, competencia: '2027.01' }])).toBe(0);
  });
  it('não fabrica rateio sem efetivo', () => {
    expect(snapshotNote(note, { ...w, heads: Array<number>(20).fill(0) }).rateio).toEqual([]);
  });
});
describe('Gasto por fornecedor', () => {
  const makeBook = () => { const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[...SUPPLIER_COLUMNS], ['Fornecedor A', 100, ...Array<number>(11).fill(0), 100], ['TOTAL GERAL ', 100, ...Array<number>(11).fill(0), 100]]), 'Gasto por fornecedor'); return book; };
  it('lê 12 meses e ignora TOTAL GERAL, sem duplicar o total anual', () => {
    const rows = readSupplierSheet(makeBook(), 'Gasto por fornecedor');
    expect(rows).toHaveLength(12);
    expect(rows.reduce((s, r) => s + r.valor, 0)).toBe(100);
  });
  it('mescla totais com ajustes, preserva as notas e reimporta sem duplicar', () => {
    const rows = [{ fornecedor: 'Fornecedor A', competencia: '2026.10', valor: 2000 }];
    const merged = reconcileSuppliers(rows, [note]);
    expect(merged.find(n => n.id === note.id)).toEqual(note);
    expect(monthlyCost(9, merged)).toBe(2000);
    expect(reconcileSuppliers(rows, merged)).toHaveLength(2);
    expect(monthlyCost(9, reconcileSuppliers(rows, merged))).toBe(2000);
  });
  it('reduz totais sem excluir notas e exporta no mesmo formato', () => {
    const merged = reconcileSuppliers([{ fornecedor: 'Fornecedor A', competencia: '2026.10', valor: 1000 }], [note]);
    expect(monthlyCost(9, merged)).toBe(1000);
    const exported = supplierWorkbook(merged);
    expect(exported.SheetNames).toEqual(['Gasto por fornecedor']);
    expect(readSupplierSheet(exported, 'Gasto por fornecedor').find(r => r.competencia === '2026.10')?.valor).toBe(1000);
  });
});
