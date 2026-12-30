import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { Upload, FileText, AlertCircle, Plus, Pencil, Eye, ReceiptText } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/AppShell";
import { useApp } from "@/lib/store";
import { parseNFe, formatCnpj, type NFe } from "@/lib/nfe";
import { CATEGORIES, brl, accountingMonth, noteCompetence, MONTHS, costType } from "@/lib/data";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CHART_COLORS } from "./index";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AllocationTable } from "@/components/AllocationTable";
import { InvoiceFormDialog } from "@/components/InvoiceFormDialog";
import { InvoiceAllocationMirror } from "@/components/InvoiceAllocationMirror";
import { DeleteInvoiceButton } from "@/components/InvoiceActions";

export const Route = createFileRoute("/nfe")({
  head: () => ({ meta: [
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
    { title: "Leitor de NF-e · RefeitórioPro" }, { name: "description", content: "Importe XMLs, inclua notas manualmente e gerencie todo o histórico fiscal." },
    { property: "og:title", content: "Leitor de NF-e · RefeitórioPro" }, { property: "og:description", content: "Leitura de XML e cadastro manual de notas, itens e custos." },
  ] }),
  component: NfePage,
});

const originLabel = (note: NFe) => note.origem === "planilha" ? "Planilha" : note.origem === "manual" ? "Manual" : "XML";

function NfePage() {
  const { notas, workforce, year, month } = useApp();
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState("todos");
  const [drag, setDrag] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [pending, setPending] = useState<NFe[]>([]);
  const [editing, setEditing] = useState<NFe | null>(null);
  const [mirrorId, setMirrorId] = useState<string | null>(null);
  const savedRef = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const mirrorNote = notas.find((note) => note.id === mirrorId) ?? null;
  const monthNotes = useMemo(() => notas.filter((n) => accountingMonth(n, year) === month), [notas, year, month]);
  const suppliers = useMemo(() => [...new Set(notas.map((n) => n.emitente))].sort((a, b) => a.localeCompare(b, "pt-BR")), [notas]);
  const visible = monthNotes.filter((n) => (supplier === "todos" || n.emitente === supplier) && `${n.numero} ${n.emitente}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));

  async function handle(files: FileList | null) {
    if (!files) return;
    const ok: NFe[] = [];
    const errs: string[] = [];
    for (const f of Array.from(files)) {
      if (f.name.toLowerCase().endsWith(".pdf")) { ok.push({ id: `pdf-${crypto.randomUUID()}`, arquivo: f.name, numero: "", emitente: "", cnpj: "", dataEmissao: "", valorTotal: 0, itens: [], origem: "pdf" }); continue; }
      if (!f.name.toLowerCase().endsWith(".xml")) { errs.push(`${f.name}: selecione XML ou PDF`); continue; }
      try { ok.push(parseNFe(await f.text(), f.name)); } catch (e) { errs.push(`${f.name}: ${(e as Error).message}`); }
    }
    const first = ok[0];
    if (first) { setPending(ok.slice(1)); setEditing(first); setFormOpen(true); }
    setErrors(errs);
  }

  const byCat = useMemo(() => {
    const acc = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<string, number>;
    monthNotes.forEach((n) => n.itens.forEach((i) => (acc[i.categoria] = (acc[i.categoria] ?? 0) + i.valorTotal)));
    return CATEGORIES.map((c) => ({ categoria: c, valor: Math.round((acc[c] ?? 0) * 100) / 100 }));
  }, [monthNotes]);
  const total = monthNotes.reduce((s, n) => s + n.valorTotal, 0);
  const selected = visible.find((n) => n.id === sel) ?? visible[0];
  const fiscalMonth = selected ? accountingMonth(selected, year) : null;
  const quadro = selected?.rateio?.length ? { heads: selected.rateio.map(r => r.colaboradores), diasUteis: 0, informado: true } : fiscalMonth === null ? null : workforce(fiscalMonth, year);
  const openNew = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (note: NFe) => { setEditing(note); setFormOpen(true); };
  const openPending = () => {
    const next = pending[0];
    if (!next) return;
    setPending(pending.slice(1));
    setEditing(next);
    setTimeout(() => setFormOpen(true), 0);
  };

  return (
    <>
      <PageHeader title="Leitor e Análise de NF-e" subtitle={`Histórico integrado · ${MONTHS[month]}/${year}`} action={<Button onClick={openNew}><Plus className="mr-2 size-4" />Incluir Nota Fiscal Manualmente</Button>} />
      <p className="mb-4 text-sm text-muted-foreground">Notas importadas e manuais alimentam automaticamente o <Link to="/precos" className="font-medium text-primary underline-offset-4 hover:underline">Controle de Gastos por Produto</Link> e todas as demais telas.</p>
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); void handle(e.dataTransfer.files); }} onClick={() => input.current?.click()} className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${drag ? "border-primary bg-accent" : "border-border bg-card hover:bg-muted"}`}>
        <Upload className="mx-auto size-10 text-primary" /><p className="mt-3 font-display font-semibold">Arraste os arquivos XML ou PDF aqui</p><p className="text-sm text-muted-foreground">ou clique para selecionar · múltiplos arquivos aceitos</p>
        <input ref={input} type="file" accept=".xml,.pdf,text/xml,application/pdf" multiple hidden onChange={(e) => { void handle(e.target.files); e.target.value = ""; }} />
      </div>
      {errors.length > 0 && <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{errors.map((e) => <div key={e} className="flex items-center gap-2"><AlertCircle className="size-4" />{e}</div>)}</div>}

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="shadow-soft xl:col-span-3">
          <CardHeader><CardTitle className="font-display">Histórico completo de notas</CardTitle><CardDescription>{visible.length} de {monthNotes.length} nota(s) no mês · {brl(total)}</CardDescription></CardHeader>
          <CardContent>
            <div className="mb-4 grid gap-3 sm:grid-cols-2"><Input aria-label="Buscar nota ou fornecedor" placeholder="Buscar número da NF ou fornecedor" value={search} onChange={(e) => setSearch(e.target.value)} /><Select value={supplier} onValueChange={setSupplier}><SelectTrigger aria-label="Filtrar fornecedor"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os fornecedores</SelectItem>{suppliers.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
            {visible.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma nota encontrada com os filtros atuais.</p> : <div className="max-h-[32rem] overflow-auto"><Table>
              <TableHeader><TableRow><TableHead>Nº</TableHead><TableHead>Emissão</TableHead><TableHead>Competência</TableHead><TableHead>Fornecedor</TableHead><TableHead>Categoria</TableHead><TableHead className="text-right">Valor</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
              <TableBody>{visible.map((n) => <TableRow key={n.id} onClick={() => setSel(n.id)} className={`cursor-pointer ${selected?.id === n.id ? "bg-accent" : ""}`}>
                <TableCell className="font-medium">{n.numero}{Boolean(n.avisos?.length) && <AlertCircle aria-label="Registro com inconsistência" className="mt-1 size-4 text-destructive" />}</TableCell>
                <TableCell className="whitespace-nowrap">{n.dataEmissao ? n.dataEmissao.slice(0, 10).split("-").reverse().join("/") : "Inconsistente"}</TableCell>
                <TableCell>{noteCompetence(n)}</TableCell>
                <TableCell><div>{n.emitente}</div><div className="text-xs text-muted-foreground">{n.cnpj ? formatCnpj(n.cnpj) : "CNPJ não informado"} · {originLabel(n)}</div></TableCell>
                <TableCell><Badge variant={costType(n) === "Netfoods" ? "default" : "secondary"}>{costType(n)}</Badge></TableCell>
                <TableCell className="text-right whitespace-nowrap">{brl(n.valorTotal)}</TableCell>
                <TableCell><div className="flex justify-end" onClick={(e) => e.stopPropagation()}><Button variant="ghost" size="icon" aria-label={`Visualizar itens da nota ${n.numero}`} onClick={() => setSel(n.id)}><Eye className="size-4" /></Button><Button variant="ghost" size="icon" aria-label={`Comprovante e rateio da nota ${n.numero}`} onClick={() => setMirrorId(n.id)}><ReceiptText className="size-4" /></Button><Button variant="ghost" size="icon" aria-label={`Editar nota ${n.numero}`} onClick={() => openEdit(n)}><Pencil className="size-4" /></Button><DeleteInvoiceButton note={n} onDeleted={() => setSel(null)} /></div></TableCell>
              </TableRow>)}</TableBody>
            </Table></div>}
          </CardContent>
        </Card>
        <Card className="shadow-soft xl:col-span-2"><CardHeader><CardTitle className="font-display">Por tipo de produto</CardTitle><CardDescription>Itens disponíveis nas notas do mês</CardDescription></CardHeader><CardContent className="h-72"><ResponsiveContainer><BarChart data={byCat} layout="vertical" margin={{ left: 40 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} /><XAxis type="number" fontSize={11} stroke="var(--muted-foreground)" /><YAxis type="category" dataKey="categoria" fontSize={11} width={110} stroke="var(--muted-foreground)" /><Tooltip formatter={(v: number) => brl(v)} /><Bar dataKey="valor" radius={[0, 4, 4, 0]}>{byCat.map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}</Bar></BarChart></ResponsiveContainer></CardContent></Card>
      </div>

      {selected && <Card className="mt-6 shadow-soft"><CardHeader><CardTitle className="flex items-center gap-2 font-display"><FileText className="size-5 text-primary" />Itens da NF {selected.numero}</CardTitle><CardDescription>{selected.emitente} · {selected.arquivo}</CardDescription></CardHeader><CardContent>
        {selected.origem === "planilha" && <p className="mb-4 text-sm text-muted-foreground">Lançamento: {MONTHS[selected.mesLancamento ?? month]}/{year} · Competência: {selected.competencia?.slice(0, 10) || "—"} · Vencimento: {selected.vencimento?.slice(0, 10) || "—"}</p>}
        {selected.avisos?.map((a) => <p key={a} role="status" className="mb-2 text-sm text-destructive">{a}{a.startsWith("Data") ? `: ${selected.emissaoOriginal}` : ""}</p>)}
        <Tabs defaultValue="itens" key={selected.id}><TabsList className="mb-4"><TabsTrigger value="itens">Itens</TabsTrigger><TabsTrigger value="rateio">Rateio por centro de custo</TabsTrigger></TabsList>
          <TabsContent value="itens">{selected.itens.length === 0 && <p className="mb-4 text-sm text-muted-foreground">Esta nota foi lançada apenas com o valor total, sem itens detalhados.</p>}<div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Descrição</TableHead><TableHead>Macro</TableHead><TableHead>Marca</TableHead><TableHead>Categoria</TableHead><TableHead className="text-right">Qtd</TableHead><TableHead className="text-right">Vl. unit.</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader><TableBody>{selected.itens.map((i, k) => <TableRow key={k}><TableCell>{i.descricao}</TableCell><TableCell>{i.macro || "—"}</TableCell><TableCell>{i.marca || "—"}</TableCell><TableCell><Badge variant="secondary">{i.categoria}</Badge></TableCell><TableCell className="text-right">{i.quantidade.toLocaleString("pt-BR")} {i.unidade}</TableCell><TableCell className="text-right">{brl(i.valorUnitario)}</TableCell><TableCell className="text-right font-medium">{brl(i.valorTotal)}</TableCell></TableRow>)}</TableBody></Table></div></TabsContent>
          <TabsContent value="rateio">{quadro ? <><p className="mb-4 text-sm text-muted-foreground">NF {selected.numero} · {selected ? noteCompetence(selected) : "—"} · {brl(selected.valorTotal)} · {quadro.heads.reduce((sum, n) => sum + n, 0)} colaboradores</p>{!quadro.heads.some((n) => n > 0) && <p role="status" className="mb-4 text-sm text-destructive">Rateio indisponível: quadro de pessoal não informado ou sem colaboradores no mês da nota.</p>}<AllocationTable total={selected.valorTotal} heads={selected.rateio?.map(r => r.colaboradores) ?? quadro.heads} savedValues={selected.rateio?.map(r => r.valor) ?? []} /></> : <p className="text-sm text-muted-foreground">Rateio indisponível: a nota precisa de competência e efetivo informado.</p>}</TabsContent>
        </Tabs>
      </CardContent></Card>}
      <InvoiceFormDialog open={formOpen} onOpenChange={open => {
        setFormOpen(open);
        if (!open) {
          if (savedRef.current) { savedRef.current = false; return; }
          openPending();
        }
      }} onSaved={(id) => { savedRef.current = true; setMirrorId(id); }} note={editing} defaultMonth={month} defaultYear={year} />
      <InvoiceAllocationMirror note={mirrorNote} onOpenChange={(open) => { if (!open) { setMirrorId(null); openPending(); } }} />
    </>
  );
}
