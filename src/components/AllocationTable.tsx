import { COST_CENTERS, allocate, brl, pct } from "@/lib/data";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function AllocationTable({ total, heads, onHeadChange, savedValues }: { total: number; heads: number[]; savedValues?: number[]; onHeadChange?: (index: number, value: number) => void }) {
  const centers = COST_CENTERS.map((c, index) => ({ ...c, index, colaboradores: heads[index] ?? 0 }));
  const totalHeads = centers.reduce((sum, c) => sum + c.colaboradores, 0);
  const values = savedValues ?? allocate(total, centers);
  const rows = centers.map((c, i) => ({ ...c, value: values[i] ?? 0 })).sort((a, b) => b.value - a.value || b.colaboradores - a.colaboradores || a.codigo.localeCompare(b.codigo));
  return (
    <Table className="min-w-[680px]">
      <TableHeader><TableRow>
        <TableHead>Código CC</TableHead><TableHead>Nome do setor</TableHead><TableHead className="w-28">Colaboradores</TableHead><TableHead>Participação no efetivo</TableHead><TableHead className="text-right">Valor rateado no mês</TableHead>
      </TableRow></TableHeader>
      <TableBody>{rows.map((c) => {
        const share = totalHeads ? c.colaboradores / totalHeads : 0;
        return <TableRow key={c.codigo}>
          <TableCell className="font-mono text-muted-foreground">{c.codigo}</TableCell>
          <TableCell className="font-medium">{c.setor}</TableCell>
          <TableCell>{onHeadChange ? <Input aria-label={`Colaboradores ${c.codigo}`} type="number" min={0} step={1} value={c.colaboradores} onChange={(e) => onHeadChange(c.index, Number(e.target.value))} className="h-8 w-20" /> : c.colaboradores}</TableCell>
          <TableCell><div className="flex items-center gap-3"><Progress value={share * 100} className="h-2 w-24" /><span className="w-14 tabular-nums">{pct(share)}</span></div></TableCell>
          <TableCell className="text-right font-medium tabular-nums">{brl(c.value)}</TableCell>
        </TableRow>;
      })}</TableBody>
      <TableFooter><TableRow><TableCell colSpan={2}>Total</TableCell><TableCell>{totalHeads}</TableCell><TableCell>{pct(totalHeads ? 1 : 0)}</TableCell><TableCell className="text-right tabular-nums">{brl(values.reduce((sum, v) => sum + v, 0))}</TableCell></TableRow></TableFooter>
    </Table>
  );
}