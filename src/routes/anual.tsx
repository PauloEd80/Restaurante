import { createFileRoute } from "@tanstack/react-router";
import { Wallet, ChefHat, ShoppingBasket, Users, CalendarDays, UserRound, Sun, Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/AppShell";
import { Kpi } from "@/routes/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useApp } from "@/lib/store";
import { MONTHS, brl, pct } from "@/lib/data";
import { isEditableMonth, yearRows, yearSummary, type YearRow } from "@/lib/anual";

export const Route = createFileRoute("/anual")({
  head: () => ({ meta: [
    { title: "Visão Anual (Consolidado) · RefeitórioPro" },
    { name: "description", content: "Consolidado anual do restaurante corporativo, mês a mês." },
    { property: "og:title", content: "Visão Anual (Consolidado) · RefeitórioPro" },
    { property: "og:description", content: "Custos, Netfoods, Mantimentos e gasto por colaborador por ano." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Anual,
});

const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

function Anual() {
  const { year, setYear, setMonth, availableYears, addYear, notas, workforce, closings, setClosing, setTotalHeads, setDays } = useApp();
  const rows = yearRows(notas, workforce, closings, year);
  const s = yearSummary(rows);
  const nextYear = (availableYears[availableYears.length - 1] ?? year) + 1;
  const share = (v: number) => (s.total ? pct(v / s.total) : "—");
  const lines: { label: string; key: keyof YearRow; fmt: (v: number) => string; total: number; edit?: "netfoods" | "mantimentos" | "colaboradores" | "diasUteis" }[] = [
    { label: "Custo Total (R$)", key: "total", fmt: brl, total: s.total },
    { label: "Custo Netfoods (R$)", key: "netfoods", fmt: brl, total: s.netfoods },
    { label: "Custo Mantimentos (R$)", key: "mantimentos", fmt: brl, total: s.mantimentos },
    { label: "Número de Colaboradores", key: "colaboradores", fmt: num, total: s.colaboradores, edit: "colaboradores" },
    { label: "Dias Úteis", key: "diasUteis", fmt: num, total: s.diasUteis, edit: "diasUteis" },
    { label: "Gasto por Colaborador / Mês (R$)", key: "porMes", fmt: brl, total: s.porMes },
    { label: "Gasto por Colaborador / Dia (R$)", key: "porDia", fmt: brl, total: s.porDia },
  ];
  const editCell = (r: YearRow, edit: NonNullable<(typeof lines)[number]["edit"]>) => {
    const value = r[edit];
    const onChange = (v: number) => {
      if (edit === "diasUteis") setDays(r.month, v, year);
      else setTotalHeads(r.month, v, year);
    };
    return <Input aria-label={`${edit} ${MONTHS[r.month]}`} type="number" min={0} step={1} className="h-8 w-28 text-right" value={Math.round(value * 100) / 100} onChange={(e) => onChange(Number(e.target.value))} />;
  };
  return <>
    <PageHeader
      title="Visão Anual (Consolidado)"
      subtitle={`Exercício ${year} · ${s.meses} meses fechados considerados nos indicadores`}
      action={
        <Button
          variant="outline"
          onClick={() => {
            addYear(nextYear);
            setYear(nextYear);
            setMonth(0);
            toast.success(`Exercício ${nextYear} criado e aberto.`);
          }}
        >
          <Plus className="mr-2 size-4" />Criar exercício {nextYear}
        </Button>
      }
    />
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi icon={Wallet} label="Custo Total Acumulado (Ano)" value={brl(s.total)} hint={`${s.meses} meses fechados`} />
      <Kpi icon={ChefHat} label="Total Netfoods (Ano)" value={brl(s.netfoods)} hint={`${share(s.netfoods)} do total`} />
      <Kpi icon={ShoppingBasket} label="Total Mantimentos (Ano)" value={brl(s.mantimentos)} hint={`${share(s.mantimentos)} do total`} />
      <Kpi icon={Users} label="Média de Colaboradores/Mês" value={`${num(s.colaboradores)} colab.`} hint="Média dos meses fechados" />
      <Kpi icon={CalendarDays} label="Total de Dias Úteis no Ano" value={`${s.diasUteis} dias`} hint="Soma dos meses fechados" />
      <Kpi icon={UserRound} label="Média Gasto / Colaborador / Mês" value={brl(s.porMes)} hint="Média dos valores mensais" />
      <Kpi icon={Sun} label="Média Gasto / Colaborador / Dia" value={brl(s.porDia)} hint="Média dos valores mensais" />
    </div>
    <section aria-label="Matriz anual" className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[1200px] text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="sticky left-0 bg-muted p-3 text-left font-semibold">Indicador</th>
            {rows.map((r) => <th key={r.month} className="p-3 text-right font-semibold">
              <div>{MONTHS[r.month]}/{year}</div>
              {isEditableMonth(year, r.month) && <label className="mt-1 flex items-center justify-end gap-1 text-xs font-normal text-muted-foreground">
                <Checkbox checked={r.fechado} onCheckedChange={(v) => setClosing(r.month, { fechado: v === true }, year)} aria-label={`Mês fechado ${MONTHS[r.month]}`} />Fechado
              </label>}
            </th>)}
            <th className="bg-primary p-3 text-right font-semibold text-primary-foreground">Total / Média</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => <tr key={l.label} className="border-t">
            <th scope="row" className="sticky left-0 bg-card p-3 text-left font-medium">{l.label}</th>
            {rows.map((r) => <td key={r.month} className={`p-3 text-right tabular-nums ${r.fechado ? "" : "text-muted-foreground"}`}>
              {l.edit ? editCell(r, l.edit) : (r[l.key] as number) ? l.fmt(r[l.key] as number) : "—"}
            </td>)}
            <td className="bg-primary/10 p-3 text-right font-semibold tabular-nums">{l.fmt(l.total)}</td>
          </tr>)}
        </tbody>
      </table>
    </section>
    <p className="mt-3 text-xs text-muted-foreground">Edite colaboradores e dias úteis em qualquer mês e ano. {year === 2026 ? "Novembro e Dezembro" : "Os meses"} entram no total anual quando marcados como fechados; os custos vêm sempre das notas lançadas.</p>
  </>;
}
