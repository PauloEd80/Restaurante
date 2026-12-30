import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Wallet, ChefHat, ShoppingBasket, Users, Plus, Pencil, ReceiptText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/AppShell";
import { InvoiceFormDialog } from "@/components/InvoiceFormDialog";
import { InvoiceAllocationMirror } from "@/components/InvoiceAllocationMirror";
import { DeleteInvoiceButton, RestoreDataButton } from "@/components/InvoiceActions";
import { useApp } from "@/lib/store";
import { CATEGORIES, MONTHS, brl, costPerMeal, pct, monthlyCost, monthlyAmounts, accountingMonth, costType } from "@/lib/data";
import type { NFe } from "@/lib/nfe";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Dashboard Geral · RefeitórioPro" },
      { name: "description", content: "Visão executiva dos custos do restaurante corporativo por mês e ano." },
      { property: "og:title", content: "Dashboard Geral · RefeitórioPro" },
      { property: "og:description", content: "Custos mensais, Netfoods vs Mantimentos e categorias de insumo." },
    ],
  }),
  component: Dashboard,
});

export const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const tip = (v: number) => brl(v);

export function Kpi({ icon: Icon, label, value, hint }: { icon: typeof Wallet; label: string; value: string; hint: string }) {
  return (
    <Card className="shadow-soft">
      <CardContent className="flex items-start justify-between p-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-5" /></div>
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const { year, month, notas, workforce, setDays, setTotalHeads } = useApp();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<NFe | null>(null);
  const [mirrorId, setMirrorId] = useState<string | null>(null);
  const mirrorNote = notas.find((note) => note.id === mirrorId) ?? null;

  const quadro = workforce(month, year);
  const amounts = monthlyAmounts(month, notas, year);
  const m = {
    netfoods: amounts.netfoods,
    mantimentos: amounts.mantimentos,
    colaboradores: quadro.heads.reduce((sum, n) => sum + n, 0),
    diasUteis: quadro.diasUteis,
  };
  const total = monthlyCost(month, notas, year);
  const barData = MONTHS.map((label, idx) => {
    const a = monthlyAmounts(idx, notas, year);
    return { mes: label, Netfoods: a.netfoods, Mantimentos: a.mantimentos };
  });
  const accN = barData.reduce((s, d) => s + d.Netfoods, 0);
  const accM = barData.reduce((s, d) => s + d.Mantimentos, 0);
  const monthNotes = notas.filter((n) => accountingMonth(n, year) === month);
  const pie = CATEGORIES.map((c) => ({
    name: c,
    value: monthNotes.reduce((s, n) => s + n.itens.filter((i) => i.categoria === c).reduce((v, i) => v + i.valorTotal, 0), 0),
  })).filter((d) => d.value > 0);

  const openNew = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (note: NFe) => { setEditing(note); setFormOpen(true); };

  return (
    <>
      <PageHeader
        title="Dashboard Geral"
        subtitle={`Gestão integrada de despesas · ${MONTHS[month]}/${year}`}
        action={<div className="flex flex-wrap gap-2"><RestoreDataButton /><Button onClick={openNew}><Plus className="mr-2 size-4" />Lançar Custo / Nota</Button></div>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Wallet} label="Custo total do mês" value={brl(total)} hint={total ? "Netfoods + Mantimentos" : "Sem lançamentos no mês"} />
        <Kpi icon={ChefHat} label="Netfoods" value={brl(m.netfoods)} hint={`${pct(total ? m.netfoods / total : 0)} do total`} />
        <Kpi icon={ShoppingBasket} label="Mantimentos" value={brl(m.mantimentos)} hint={`${pct(total ? m.mantimentos / total : 0)} do total`} />
        <Kpi icon={Users} label="Custo colaborador/dia" value={m.colaboradores && m.diasUteis ? brl(costPerMeal({ ...m, netfoods: total, mantimentos: 0 })) : "—"} hint={`${m.colaboradores} colaboradores · ${m.diasUteis} dias úteis`} />
      </div>

      <Card className="mt-4 shadow-soft">
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div><p className="text-sm font-medium">Parâmetros de {MONTHS[month]}/{year}</p><p className="text-xs text-muted-foreground">As médias e o rateio são recalculados imediatamente.</p></div>
          <label className="ml-auto space-y-1 text-xs font-medium">Número de Colaboradores<Input aria-label="Número de colaboradores do dashboard" type="number" min={0} step={1} className="w-36" value={m.colaboradores} onChange={(e) => setTotalHeads(month, Number(e.target.value), year)} /></label>
          <label className="space-y-1 text-xs font-medium">Dias Úteis<Input aria-label="Dias úteis do dashboard" type="number" min={0} step={1} className="w-28" value={m.diasUteis} onChange={(e) => setDays(month, Number(e.target.value), year)} /></label>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="shadow-soft xl:col-span-3">
          <CardHeader>
            <CardTitle className="font-display">Netfoods vs Mantimentos</CardTitle>
            <CardDescription>Acumulado {year}: Netfoods {brl(accN)} · Mantimentos {brl(accM)}</CardDescription>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer>
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="mes" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip formatter={tip} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
                <Legend />
                <Bar dataKey="Netfoods" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Mantimentos" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="shadow-soft xl:col-span-2">
          <CardHeader><CardTitle className="font-display">Gastos por categoria</CardTitle><CardDescription>Itens disponíveis nas notas · {MONTHS[month]}/{year}</CardDescription></CardHeader>
          <CardContent className="h-80">
            {pie.length ? <ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={60} outerRadius={100} paddingAngle={2}>{pie.map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}</Pie><Tooltip formatter={(v: number) => `${brl(v)} (${pct(v / total)})`} /><Legend wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer> : <p className="grid h-full place-items-center text-center text-sm text-muted-foreground">Não há itens de produtos nas notas deste mês.</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 shadow-soft">
        <CardHeader><CardTitle className="font-display">Lançamentos de {MONTHS[month]}/{year}</CardTitle><CardDescription>{monthNotes.length} nota(s) · {brl(total)} · edição e exclusão refletem em todas as telas</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow><TableHead>Data de Emissão</TableHead><TableHead>Nº da NF</TableHead><TableHead>Fornecedor</TableHead><TableHead>Categoria</TableHead><TableHead className="text-right">Valor Total</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>{monthNotes.map((n) => <TableRow key={n.id}>
              <TableCell className="whitespace-nowrap">{n.dataEmissao ? n.dataEmissao.slice(0, 10).split("-").reverse().join("/") : "Não informada"}</TableCell>
              <TableCell className="font-medium">{n.numero}</TableCell><TableCell>{n.emitente}</TableCell>
              <TableCell><Badge variant={costType(n) === "Netfoods" ? "default" : "secondary"}>{costType(n)}</Badge></TableCell>
              <TableCell className="text-right font-medium">{brl(n.valorTotal)}</TableCell>
              <TableCell><div className="flex justify-end"><Button variant="ghost" size="icon" aria-label={`Comprovante e rateio da nota ${n.numero}`} onClick={() => setMirrorId(n.id)}><ReceiptText className="size-4" /></Button><Button variant="ghost" size="icon" aria-label={`Editar nota ${n.numero}`} onClick={() => openEdit(n)}><Pencil className="size-4" /></Button><DeleteInvoiceButton note={n} /></div></TableCell>
            </TableRow>)}</TableBody>
          </Table>
          {monthNotes.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum lançamento neste mês. Use “Lançar Custo / Nota” para começar.</p>}
        </CardContent>
      </Card>
      <InvoiceFormDialog open={formOpen} onOpenChange={setFormOpen} onSaved={setMirrorId} note={editing} defaultMonth={month} defaultYear={year} />
      <InvoiceAllocationMirror note={mirrorNote} onOpenChange={(open) => { if (!open) setMirrorId(null); }} />
    </>
  );
}
