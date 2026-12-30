import { createFileRoute } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/AppShell";
import { AllocationTable } from "@/components/AllocationTable";
import { useApp } from "@/lib/store";
import { MONTHS, brl, monthlyCost, costPerMeal, COST_CENTERS, accountingMonth } from "@/lib/data";

export const Route = createFileRoute("/centros-custo")({
  head: () => ({ meta: [
    { title: "Setores & Centros de Custo · RefeitórioPro" },
    { name: "description", content: "Quadro mensal e rateio contábil entre os 20 centros de custo oficiais." },
    { property: "og:title", content: "Setores & Centros de Custo · RefeitórioPro" },
    { property: "og:description", content: "Colaboradores, dias úteis e rateio mensal por setor." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: CentrosCusto,
});

function CentrosCusto() {
  const { year, month, notas, workforce, setHead, setDays } = useApp();
  const quadro = workforce(month, year);
  const totalHeads = quadro.heads.reduce((sum, n) => sum + n, 0);
  const total = monthlyCost(month, notas, year);
  const daily = costPerMeal({ netfoods: total, mantimentos: 0, colaboradores: totalHeads, diasUteis: quadro.diasUteis });
  return <>
    <PageHeader title="Setores & Centros de Custo" subtitle={`${MONTHS[month]}/${year} · 20 centros de custo oficiais`} />
    <section className="mb-6 grid gap-5 border-y py-5 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumo do mês">
      <div><p className="text-sm text-muted-foreground">Custo total do mês</p><p className="mt-2 font-display text-2xl font-bold">{brl(total)}</p><p className="mt-1 text-xs text-muted-foreground">Planilha de despesas + novas NF-e</p></div>
      <div><p className="text-sm text-muted-foreground">Total de colaboradores</p><p className="mt-2 font-display text-2xl font-bold">{totalHeads}</p></div>
      <div><label htmlFor="dias-uteis" className="text-sm text-muted-foreground">Dias úteis</label><Input id="dias-uteis" aria-label="Dias úteis" className="mt-2 w-24" type="number" min={0} step={1} value={quadro.diasUteis} onChange={(e) => setDays(month, Number(e.target.value), year)} /></div>
      <div><p className="text-sm text-muted-foreground">Custo diário por colaborador</p><p className="mt-2 font-display text-2xl font-bold">{totalHeads && quadro.diasUteis ? brl(daily) : "—"}</p></div>
    </section>
    {!quadro.informado && <p role="status" className="mb-4 text-sm text-muted-foreground">Quadro de pessoal não informado para {MONTHS[month]}/{year}.</p>}
    {totalHeads === 0 && <p role="status" className="mb-4 text-sm text-destructive">Rateio indisponível: o total de colaboradores é zero.</p>}
    <section aria-label="Rateio por setor">
      <div className="mb-4"><h2 className="font-display text-lg font-semibold">Rateio por setor</h2><p className="mt-1 text-sm text-muted-foreground">Total do mês: {brl(total)} · Maior valor primeiro</p></div>
      <AllocationTable total={total} heads={quadro.heads} onHeadChange={(i, value) => setHead(month, i, value, year)} savedValues={COST_CENTERS.map((c) => notas.filter((n) => accountingMonth(n, year) === month).reduce((s, n) => s + (n.rateio?.find((r) => r.codigo === c.codigo)?.valor ?? 0), 0))} />
    </section>
  </>;
}
