import * as XLSX from "xlsx";

export const PRODUCT_COLUMNS = ["Fornecedor", "Nota fiscal", "Emissão", "Descrição do produto", "Marca", "Macro", "Unidade", "Quantidade", "Valor por unidade", "Valor total"] as const;
export const UNITS = ["KG", "Unidade", "PCT", "CX", "Fardo", "SC", "BB", "Pote", "DUZ", "BDJ", "Balde", "Grama"] as const;
export interface ProductPurchase {
  fornecedor: string;
  notaFiscal: string;
  emissao: string;
  descricao: string;
  marca: string;
  macro: string;
  unidade: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
}
const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replace(/\s+/g, " ").trim();
export const productTotal = (q: number, price: number) => Math.round((q * price + Number.EPSILON) * 100) / 100;
export const purchaseKey = (p: ProductPurchase) => JSON.stringify([normalize(p.fornecedor), normalize(p.notaFiscal), normalize(p.descricao), p.quantidade]);
export function uniquePurchases(rows: ProductPurchase[]) {
  const seen = new Set<string>();
  return rows.filter((p) => { const key = purchaseKey(p); if (seen.has(key)) return false; seen.add(key); return true; });
}
export function decimal(value: unknown): number {
  if (typeof value === "number") return value;
  const s = String(value ?? "").replace(/R\$|\s/g, "");
  if (!s) return NaN;
  return Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
}
export function parseProductDate(value: unknown): string {
  let date = String(value ?? "").trim();
  if (typeof value === "number") {
    const d = XLSX.SSF.parse_date_code(value);
    if (!d) return "";
    date = `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  if (br) date = `${br[3]}-${br[2]?.padStart(2, "0")}-${br[1]?.padStart(2, "0")}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : "";
}
export const productDate = (date: string) => date.slice(0, 10).split("-").reverse().join("/");
export function validatePurchase(p: ProductPurchase): string | null {
  if (!p.fornecedor.trim() || !p.notaFiscal.trim()) return "Fornecedor e nota fiscal são obrigatórios.";
  if (!parseProductDate(p.emissao)) return "Data de emissão inválida.";
  if (!p.descricao.trim() || !p.macro.trim()) return "Descrição e Macro são obrigatórias.";
  if (!UNITS.some((u) => u === p.unidade)) return "Unidade não reconhecida.";
  if (!Number.isFinite(p.quantidade) || p.quantidade <= 0) return "Quantidade deve ser maior que zero.";
  if (!Number.isFinite(p.valorUnitario) || p.valorUnitario < 0 || !Number.isFinite(productTotal(p.quantidade, p.valorUnitario))) return "Valor por unidade inválido.";
  return null;
}
export function parseProductSheet(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const isExcel = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const utf8 = isExcel ? "" : new TextDecoder("utf-8").decode(buffer);
  const csv = utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buffer) : utf8;
  const book = isExcel ? XLSX.read(buffer, { type: "array", cellDates: false }) : XLSX.read(csv, { type: "string", raw: true, cellDates: false });
  const sheetName = book.SheetNames.includes("Planilha1") ? "Planilha1" : book.SheetNames[0];
  const sheet = sheetName ? book.Sheets[sheetName] : undefined;
  if (!sheet) throw new Error("Nenhuma aba encontrada no arquivo.");
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });
  const headerIndex = matrix.findIndex((row) => PRODUCT_COLUMNS.every((c) => row.some((v) => normalize(String(v)) === normalize(c))));
  if (headerIndex < 0) throw new Error("A planilha precisa conter as 10 colunas do modelo, incluindo Macro.");
  const header = matrix[headerIndex] ?? [];
  const indexes = PRODUCT_COLUMNS.map((c) => header.findIndex((v) => normalize(String(v)) === normalize(c)));
  const rows: ProductPurchase[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  matrix.slice(headerIndex + 1).forEach((row, i) => {
    if (row.every((v) => v === "" || v === null)) return;
    const values = indexes.map((index) => row[index]);
    const text = (index: number) => String(values[index] ?? "").trim();
    const unit = UNITS.find((u) => normalize(u) === normalize(text(6))) ?? text(6);
    const p: ProductPurchase = { fornecedor: text(0), notaFiscal: text(1), emissao: parseProductDate(values[2]), descricao: text(3), marca: text(4) || "Não se aplica", macro: text(5), unidade: unit, quantidade: decimal(values[7]), valorUnitario: decimal(values[8]), valorTotal: 0 };
    const error = validatePurchase(p);
    const line = headerIndex + i + 2;
    if (error) { errors.push(`Linha ${line}: ${error}`); return; }
    p.valorTotal = productTotal(p.quantidade, p.valorUnitario);
    if (text(9) && Math.abs(decimal(values[9]) - p.valorTotal) > 0.01) warnings.push(`Linha ${line}: total recalculado pela quantidade × valor por unidade.`);
    rows.push(p);
  });
  const unique = uniquePurchases(rows);
  return { rows: unique, errors, warnings, duplicates: rows.length - unique.length };
}