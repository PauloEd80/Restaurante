import * as XLSX from 'xlsx';
import { noteCompetence, supplierKey } from './data';
import type { NFe } from './nfe';
export const SUPPLIER_COLUMNS = ['Fornecedor', 'Jan.', 'Fev. ', 'Março', 'Abr.', 'Maio', 'Jun.', 'Jul.', 'Ago.', 'Set.', 'Out.', 'Nov.', 'Dez.', 'TOTAL '] as const;
export interface SupplierMonth { fornecedor: string; competencia: string; valor: number }
export interface SupplierChange extends SupplierMonth { anterior: number; novo: boolean }
const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z]/g, '');
const months = ['JAN', 'FEV', 'MARCO', 'ABR', 'MAIO', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
export function readSupplierSheet(book: XLSX.WorkBook, sheetName: string): SupplierMonth[] {
  const sheet = book.Sheets[sheetName];
  if (!sheet) throw new Error('Aba não encontrada.');
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const index = rows.findIndex(row => row.some(v => norm(v) === 'FORNECEDOR'));
  const header = rows[index];
  if (!header) throw new Error('Coluna Fornecedor não encontrada.');
  const supplier = header.findIndex(v => norm(v) === 'FORNECEDOR');
  const columns = months.map(m => header.findIndex(v => norm(v) === m));
  if (columns.some(i => i < 0)) throw new Error('A aba precisa conter os 12 meses de janeiro a dezembro.');
  const result: SupplierMonth[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(index + 1)) {
    const fornecedor = String(row[supplier] ?? '').trim();
    if (!fornecedor || norm(fornecedor).startsWith('TOTALGERAL') || norm(fornecedor) === 'TOTAL') continue;
    if (seen.has(supplierKey(fornecedor))) throw new Error(`Fornecedor repetido: ${fornecedor}.`);
    seen.add(supplierKey(fornecedor));
    columns.forEach((col, m) => {
      const raw = row[col];
      const valor = typeof raw === 'number' ? raw : raw === '' || raw == null ? 0 : Number(String(raw).replace(/R\$|\s/g, '').replace(/\./g, '').replace(',', '.'));
      if (!Number.isFinite(valor) || valor < 0) throw new Error(`${fornecedor}: valor inválido em ${months[m]}.`);
      result.push({ fornecedor, competencia: `2026.${String(m + 1).padStart(2, '0')}`, valor: Math.round(valor * 100) / 100 });
    });
  }
  if (!result.length) throw new Error('Nenhum fornecedor encontrado.');
  return result;
}
export function supplierChanges(rows: SupplierMonth[], notes: NFe[]): SupplierChange[] {
  return rows.map(r => ({ ...r, anterior: Math.round(notes.filter(n => supplierKey(n.emitente) === supplierKey(r.fornecedor) && noteCompetence(n) === r.competencia).reduce((s, n) => s + n.valorTotal, 0) * 100) / 100, novo: !notes.some(n => supplierKey(n.emitente) === supplierKey(r.fornecedor)) }));
}
export function reconcileSuppliers(rows: SupplierMonth[], notes: NFe[]): NFe[] {
  const result = [...notes];
  for (const row of rows) {
    const id = `fornecedor-ajuste-${supplierKey(row.fornecedor)}-${row.competencia}`;
    const base = result.filter(n => n.id !== id && supplierKey(n.emitente) === supplierKey(row.fornecedor) && noteCompetence(n) === row.competencia).reduce((s, n) => s + n.valorTotal, 0);
    const delta = Math.round((row.valor - base) * 100) / 100;
    const existing = result.findIndex(n => n.id === id);
    if (existing >= 0) result.splice(existing, 1);
    if (delta) result.push({ id, numero: 'Ajuste planilha', arquivo: 'Gasto por fornecedor', emitente: row.fornecedor, cnpj: '', dataEmissao: '', competencia: row.competencia, valorTotal: delta, itens: [], origem: 'ajuste-fornecedor' });
  }
  return result;
}
export function supplierWorkbook(notes: NFe[]): XLSX.WorkBook {
  const names = [...new Map(notes.map(n => [supplierKey(n.emitente), n.emitente])).values()].sort();
  const rows = names.map(name => {
    const values = Array.from({ length: 12 }, (_, m) => Math.round(notes.filter(n => supplierKey(n.emitente) === supplierKey(name) && noteCompetence(n) === `2026.${String(m + 1).padStart(2, '0')}`).reduce((s, n) => s + n.valorTotal, 0) * 100) / 100);
    return [name, ...values, Math.round(values.reduce((s, v) => s + v, 0) * 100) / 100];
  });
  rows.push(['TOTAL GERAL ', ...Array.from({ length: 13 }, (_, i) => Math.round(rows.reduce((s, r) => s + Number(r[i + 1] ?? 0), 0) * 100) / 100)]);
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([[...SUPPLIER_COLUMNS], ...rows]);
  sheet['!cols'] = [{ wch: 48 }, ...Array.from({ length: 13 }, () => ({ wch: 17 }))];
  XLSX.utils.book_append_sheet(book, sheet, 'Gasto por fornecedor');
  return book;
}
