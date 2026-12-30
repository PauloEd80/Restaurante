import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Copy, Download, Save, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useApp } from '@/lib/store';
import { COST_CENTERS, brl, pct, noteCompetence, normalizeCompetence, nonnegativeInteger, type Workforce } from '@/lib/data';
import { previousCompetence } from '@/lib/competencia';
import type { NFe } from '@/lib/nfe';
import { InvoiceAllocationMirror } from '@/components/InvoiceAllocationMirror';

export const Route = createFileRoute('/rateio-competencia')({
  head: () => ({ meta: [{ title: 'Rateio por Competência · RefeitórioPro' }, { name: 'description', content: 'Efetivo mensal, histórico de rateios por nota fiscal e exportação por competência.' }, { property: 'og:title', content: 'Rateio por Competência · RefeitórioPro' }, { property: 'og:description', content: 'Configure o efetivo e preserve ou recalcule os rateios de cada nota.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
  component: RateioCompetencia,
});

function RateioCompetencia() {
  const { activeCompetence, addYear, notas, competenceKeys, competenceWorkforce, saveWorkforce } = useApp();
  const [key, setKey] = useState(activeCompetence);
  const [draft, setDraft] = useState<Workforce | null>(null);
  const [newKey, setNewKey] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [selected, setSelected] = useState<NFe | null>(null);

  useEffect(() => {
    setKey(activeCompetence);
    setDraft(null);
  }, [activeCompetence]);

  const w = draft ?? competenceWorkforce(key);
  const heads = w.heads.reduce((s, v) => s + v, 0);
  const notes = notas.filter(n => noteCompetence(n) === key);
  const total = Math.round(notes.reduce((s, n) => s + n.valorTotal, 0) * 100) / 100;
  const rows = COST_CENTERS.map((c, i) => ({ ...c, colaboradores: w.heads[i] ?? 0, valor: Math.round(notes.reduce((s, n) => s + (n.rateio?.find(r => r.codigo === c.codigo)?.valor ?? 0), 0) * 100) / 100 }));
  const save = (recalculate: boolean) => { saveWorkforce(key, { ...w, informado: true }, recalculate); setDraft(null); setConfirm(false); toast.success(recalculate ? 'Efetivo salvo e notas recalculadas.' : 'Efetivo salvo. Histórico das notas preservado.'); };
  const date = (v?: string) => v?.slice(0, 10).split('-').reverse().join('/') || '—';
  const exportMonth = () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Código CC', 'Setor', 'Qtd Funcionários', '% do Efetivo', 'Total Rateado no Mês'], ...rows.map(r => [r.codigo, r.setor, r.colaboradores, heads ? r.colaboradores / heads : 0, r.valor])]), 'Resumo por Setor');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['NF', 'Fornecedor', 'Valor', 'Emissão', 'Competência', 'Vencimento', ...COST_CENTERS.map(c => `${c.codigo} ${c.setor}`), 'Situação'], ...notes.map(n => [n.numero, n.emitente, n.valorTotal, n.dataEmissao, key, n.vencimento ?? '', ...COST_CENTERS.map(c => n.rateio?.find(r => r.codigo === c.codigo)?.valor ?? 0), n.rateio?.length ? 'Gravado' : 'Efetivo não informado'])]), key);
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['NF', 'Código CC', 'Setor', 'Qtd Funcionários Histórica', 'Valor Rateado', 'Gravado em'], ...notes.flatMap(n => (n.rateio ?? []).map(r => [n.numero, r.codigo, r.setor, r.colaboradores, r.valor, n.rateioGravadoEm ?? '']))]), 'Histórico por NF');
    XLSX.writeFile(book, `Rateio-${key}.xlsx`);
  };
  const createMonth = () => {
    const k = normalizeCompetence(newKey);
    if (!k) { toast.error('Informe no formato AAAA.MM (ex: 2027.01).'); return; }
    const createdYear = Number(k.slice(0, 4));
    if (createdYear >= 2026) addYear(createdYear);
    setKey(k);
    setDraft(competenceWorkforce(k));
    setNewKey('');
    toast.success(`Competência ${k} pronta para preenchimento.`);
  };

  return <>
    <PageHeader title="Rateio por Competência" subtitle={key} action={<Button variant="outline" onClick={exportMonth}><Download className="mr-2 size-4" />Exportar Aba da Competência (.xlsx)</Button>} />
    <div className="mb-6 flex flex-wrap gap-3">
      <Select value={key} onValueChange={v => { setKey(v); setDraft(null); }}>
        <SelectTrigger className="w-40" aria-label="Selecionar Competência"><SelectValue /></SelectTrigger>
        <SelectContent>{[...new Set([...competenceKeys, key])].sort().map(k => <SelectItem key={k} value={k}>{k}</SelectItem>)}</SelectContent>
      </Select>
      <Input className="w-36" aria-label="Nova competência" placeholder="2027.01" value={newKey} onChange={e => setNewKey(e.target.value)} />
      <Button variant="outline" onClick={createMonth}><Plus className="mr-2 size-4" />Criar mês</Button>
      <Button variant="outline" onClick={() => setDraft({ ...competenceWorkforce(previousCompetence(key)), heads: [...competenceWorkforce(previousCompetence(key)).heads] })}><Copy className="mr-2 size-4" />Copiar Efetivo do Mês Anterior</Button>
    </div>
    <section className="mb-6 grid gap-4 border-y py-5 sm:grid-cols-2 xl:grid-cols-4"><div>Total de Colaboradores<p className="mt-2 text-2xl font-bold">{heads}</p></div><div>Custo Total da Competência<p className="mt-2 text-2xl font-bold">{brl(total)}</p></div><label>Dias Úteis<Input aria-label="Dias Úteis da Competência" className="mt-2 w-24" type="number" min={0} value={w.diasUteis} onChange={e => setDraft({ ...w, diasUteis: nonnegativeInteger(Number(e.target.value)) })} /></label><div>Valor por Dia / Colaborador<p className="mt-2 text-2xl font-bold">{heads && w.diasUteis ? brl(total / heads / w.diasUteis) : '—'}</p></div></section>
    {notes.some(n => !n.rateio?.length) && <p role="status" className="mb-4 text-sm text-destructive">Há notas sem rateio: informe o efetivo e escolha recalcular as notas já lançadas.</p>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Resumo Consolidado do Mês por Setor</h2><Button disabled={!draft} onClick={() => setConfirm(true)}><Save className="mr-2 size-4" />Salvar Configuração do Mês</Button></div>
    <Table><TableHeader><TableRow><TableHead>Código CC</TableHead><TableHead>Setor</TableHead><TableHead>Qtd Funcionários</TableHead><TableHead>% do Efetivo</TableHead><TableHead className="text-right">Total Rateado no Mês (R$)</TableHead></TableRow></TableHeader><TableBody>{rows.map((r, i) => <TableRow key={r.codigo}><TableCell>{r.codigo}</TableCell><TableCell>{r.setor}</TableCell><TableCell><Input className="w-24" aria-label={`Funcionários ${r.codigo}`} type="number" min={0} value={r.colaboradores} onChange={e => setDraft({ ...w, heads: w.heads.map((n, index) => index === i ? nonnegativeInteger(Number(e.target.value)) : n) })} /></TableCell><TableCell>{pct(heads ? r.colaboradores / heads : 0)}</TableCell><TableCell className="text-right">{brl(r.valor)}</TableCell></TableRow>)}</TableBody></Table>
    <h2 className="mb-4 mt-8 text-lg font-semibold">Detalhamento Nota a Nota</h2><Table><TableHeader><TableRow>{['NF', 'Fornecedor', 'Valor', 'Emissão', 'Competência', 'Vencimento', 'Rateio'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{notes.map(n => <TableRow key={n.id}><TableCell>{n.numero}</TableCell><TableCell>{n.emitente}</TableCell><TableCell className="whitespace-nowrap">{brl(n.valorTotal)}</TableCell><TableCell>{date(n.dataEmissao)}</TableCell><TableCell>{key}</TableCell><TableCell>{date(n.vencimento)}</TableCell><TableCell><Button variant="outline" size="sm" onClick={() => setSelected(n)}>Ver Rateio da NF</Button></TableCell></TableRow>)}</TableBody></Table>{!notes.length && <p className="py-6 text-muted-foreground">Nenhuma nota nesta competência.</p>}
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>Salvar efetivo de {key}</DialogTitle><DialogDescription>Como deseja aplicar a configuração?</DialogDescription></DialogHeader><Button variant="outline" onClick={() => save(false)}>Apenas próximas notas · preservar histórico</Button><Button onClick={() => save(true)}>Recalcular também as notas já lançadas</Button></DialogContent></Dialog>
    <InvoiceAllocationMirror note={selected} onOpenChange={open => { if (!open) setSelected(null); }} />
  </>;
}
