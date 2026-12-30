import { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from './ui/table';
import { useApp } from '@/lib/store';
import { brl } from '@/lib/data';
import { readSupplierSheet, supplierChanges, supplierWorkbook } from '@/lib/fornecedor-planilha';
export function SupplierSheetControls() {
  const { notas, importSuppliers, supplierImports } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [book, setBook] = useState<XLSX.WorkBook | null>(null);
  const [sheet, setSheet] = useState('');
  const [file, setFile] = useState('');
  const [error, setError] = useState('');
  let changes: ReturnType<typeof supplierChanges> = [];
  let parseError = '';
  if (book && sheet) { try { changes = supplierChanges(readSupplierSheet(book, sheet), notas); } catch (e) { parseError = e instanceof Error ? e.message : 'Planilha inválida.'; } }
  const changed = changes.filter(c => c.valor !== c.anterior || c.novo);
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2"><Button onClick={() => input.current?.click()}><Upload className="mr-2 size-4" />Atualizar via Planilha (.xlsx)</Button><Button variant="outline" onClick={() => XLSX.writeFile(supplierWorkbook(notas), 'Gasto por fornecedor.xlsx')}><Download className="mr-2 size-4" />Exportar Planilha Atualizada (.xlsx)</Button></div>
    <input hidden ref={input} type="file" accept=".xlsx" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const b = XLSX.read(await f.arrayBuffer(), { type: 'array' }); setBook(b); setSheet(b.SheetNames.find(n => n.trim().toLowerCase() === 'gasto por fornecedor') ?? b.SheetNames[0] ?? ''); setFile(f.name); setError(''); } catch { setError('Não foi possível ler a planilha.'); } }} />
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {supplierImports.length > 0 && <details className="text-sm text-muted-foreground"><summary>Histórico de atualizações ({supplierImports.length})</summary>{supplierImports.map((h, i) => <p key={i}>{new Date(h.data).toLocaleString('pt-BR')} · {h.arquivo} · {h.rows.length} valores mensais</p>)}</details>}
    <Dialog open={!!book} onOpenChange={open => { if (!open) setBook(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Atualização de fornecedores</DialogTitle><DialogDescription>{file} · {new Set(changes.filter(c => c.novo).map(c => c.fornecedor)).size} fornecedores novos · {changed.length} valores mensais alterados</DialogDescription></DialogHeader>
      <Select value={sheet} onValueChange={setSheet}><SelectTrigger aria-label="Aba da planilha"><SelectValue /></SelectTrigger><SelectContent>{book?.SheetNames.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent></Select>
      {parseError ? <p role="alert" className="text-destructive">{parseError}</p> : <><div className="max-h-80 overflow-auto"><Table><TableHeader><TableRow><TableHead>Fornecedor</TableHead><TableHead>Competência</TableHead><TableHead>Atual</TableHead><TableHead>Planilha</TableHead></TableRow></TableHeader><TableBody>{changed.map(c => <TableRow key={`${c.fornecedor}-${c.competencia}`}><TableCell>{c.fornecedor}{c.novo ? ' · Novo' : ''}</TableCell><TableCell>{c.competencia}</TableCell><TableCell>{brl(c.anterior)}</TableCell><TableCell>{brl(c.valor)}</TableCell></TableRow>)}</TableBody></Table></div><p className="text-sm text-muted-foreground">Os valores informados substituem os totais mensais dos fornecedores presentes na planilha. As notas são preservadas; diferenças ficam registradas como ajustes.</p><Button onClick={() => { importSuppliers(changes, file); setBook(null); toast.success('Planilha mesclada e histórico salvo.'); }}>Atualizar / Mesclar</Button></>}
    </DialogContent></Dialog>
  </div>;
}
