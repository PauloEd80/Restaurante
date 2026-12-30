import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/AppShell";
import { useApp } from "@/lib/store";
import { MONTHS, brl, pct, accountingMonth, supplierKey, costType } from "@/lib/data";
import { SupplierSheetControls } from "@/components/SupplierSheetControls";
import { formatCnpj } from "@/lib/nfe";

export const Route = createFileRoute("/fornecedores")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Despesas por Fornecedor · RefeitórioPro" },
      { name: "description", content: "Ranking de gastos por fornecedor do restaurante corporativo." },
      { property: "og:title", content: "Despesas por Fornecedor · RefeitórioPro" },
      { property: "og:description", content: "Gastos do mês e acumulado anual por fornecedor." },
    ],
  }),
  component: Fornecedores,
});

function Fornecedores() {
  const { year, month, notas } = useApp();
  const rows = useMemo(() => {
    const map = new Map<string, { nome: string; cnpj: string; tipo: string; mes: number; ano: number; notas: number }>();
    for (const n of notas) {
      const fiscal = accountingMonth(n, year);
      if (fiscal === null) continue;
      const key = supplierKey(n.emitente);
      const tipo = costType(n);
      const r = map.get(key) ?? { nome: n.emitente, cnpj: n.cnpj, tipo, mes: 0, ano: 0, notas: 0 };
      if (r.tipo !== tipo) r.tipo = "Misto";
      r.ano += n.valorTotal;
      if (fiscal === month) { r.mes += n.valorTotal; r.notas++; }
      if (n.cnpj) r.cnpj = n.cnpj;
      map.set(key, r);
    }
    return [...map.values()].sort((a, b) => b.mes - a.mes);
  }, [year, month, notas]);
  const total = rows.reduce((s, r) => s + r.mes, 0);

  return (
    <>
      <PageHeader title="Despesas por Fornecedor" subtitle={`Planilha de despesas · ${MONTHS[month]}/${year} e acumulado ${year}`} />
      <div className="mb-6"><SupplierSheetControls /></div>
      <Card className="shadow-soft">
        <CardHeader><CardTitle className="font-display">Ranking do mês</CardTitle><CardDescription>Total: {brl(total)}</CardDescription></CardHeader>
        <CardContent className="h-80">
          <ResponsiveContainer>
            <BarChart data={rows.filter((r) => r.mes > 0).slice(0, 8).map((r) => ({ nome: r.nome.split(" ").slice(0, 2).join(" "), valor: r.mes }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="nome" fontSize={11} stroke="var(--muted-foreground)" />
              <YAxis fontSize={11} stroke="var(--muted-foreground)" tickFormatter={(v) => `${v / 1000}k`} />
              <Tooltip formatter={(v: number) => brl(v)} />
              <Bar dataKey="valor" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Card className="mt-6 shadow-soft">
        <CardContent className="pt-6">
          <Table>
            <TableHeader><TableRow><TableHead>Fornecedor</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Mês</TableHead><TableHead className="text-right">% mês</TableHead><TableHead className="text-right">Acumulado {year}</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={supplierKey(r.nome)}>
                  <TableCell><div className="font-medium">{r.nome}</div><div className="text-xs text-muted-foreground">{r.cnpj ? formatCnpj(r.cnpj) : "CNPJ não informado na planilha"}{r.notas ? ` · ${r.notas} lançamento(s) no mês` : ""}</div></TableCell>
                  <TableCell><Badge variant={r.tipo === "Netfoods" ? "default" : "secondary"}>{r.tipo}</Badge></TableCell>
                  <TableCell className="text-right">{brl(r.mes)}</TableCell>
                  <TableCell className="text-right">{pct(total ? r.mes / total : 0)}</TableCell>
                  <TableCell className="text-right font-medium">{brl(r.ano)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
