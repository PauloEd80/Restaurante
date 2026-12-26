import { useState } from "react";
import { Copy, FileSpreadsheet, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brl, noteCompetence } from "@/lib/data";
import { allocationCopy, allocationMirror, allocationMirrorTotals, formatCompetence, formatDocumentDate } from "@/lib/espelho";
import { exportAllocationMirrorXlsx } from "@/lib/export-excel";
import { noteDiscount, noteGrossValue, noteNatureza, type NFe } from "@/lib/nfe";

interface Props {
  note: NFe | null;
  onOpenChange: (open: boolean) => void;
}

export function InvoiceAllocationMirror({ note, onOpenChange }: Props) {
  const [copying, setCopying] = useState(false);
  const rows = note ? allocationMirror(note) : [];
  const totals = allocationMirrorTotals(rows);
  const desconto = note ? noteDiscount(note) : 0;
  const bruto = note ? noteGrossValue(note) : 0;
  const natureza = note ? noteNatureza(note) : "20401018";

  async function copyTable() {
    if (!note) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(allocationCopy(rows, note));
      toast.success("Tabela e bloco contábil copiados para colar no Excel/ERP.");
    } catch {
      toast.error("Não foi possível copiar automaticamente. Permita o acesso à área de transferência.");
    } finally {
      setCopying(false);
    }
  }

  function downloadExcel() {
    if (!note) return;
    exportAllocationMirrorXlsx(note, rows);
    toast.success("Excel do espelho de rateio gerado!");
  }

  return (
    <Dialog open={!!note} onOpenChange={onOpenChange}>
      <DialogContent className="print-rateio max-h-[94vh] overflow-y-auto bg-card p-4 text-card-foreground sm:max-w-4xl sm:p-6">
        <DialogHeader className="print-hidden pr-8">
          <DialogTitle className="font-display">Espelho de Rateio da Nota Fiscal</DialogTitle>
          <DialogDescription>Documento contábil com o efetivo e os valores líquidos gravados no lançamento.</DialogDescription>
        </DialogHeader>

        {note && <div className="space-y-4">
          <div className="grid gap-1 border-y-2 border-foreground/70 py-3 text-sm font-bold sm:grid-cols-2 sm:text-base">
            <p>Nota fiscal: <span className="font-mono">{note.numero}</span></p>
            <p className="sm:text-right">Competência: {formatCompetence(noteCompetence(note))}</p>
          </div>

          {!note.rateio?.length && <p role="status" className="print-hidden rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">Rateio pendente: informe o efetivo desta competência e escolha recalcular as notas já lançadas.</p>}

          <div className="overflow-x-auto">
            <Table className="min-w-[620px] border text-sm">
              <TableHeader>
                <TableRow className="bg-muted hover:bg-muted">
                  <TableHead className="border-r font-bold text-foreground">Centro de Custo</TableHead>
                  <TableHead className="border-r font-bold text-foreground">Setor / Departamento</TableHead>
                  <TableHead className="border-r text-right font-bold text-foreground">Valor Rateado (R$)</TableHead>
                  <TableHead className="text-right font-bold text-foreground">Qtd funcionários</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => <TableRow key={row.codigo}>
                  <TableCell className="border-r py-2 font-mono">{row.codigo}</TableCell>
                  <TableCell className="border-r py-2">{row.setor}</TableCell>
                  <TableCell className="border-r py-2 text-right tabular-nums">{brl(row.valor)}</TableCell>
                  <TableCell className="py-2 text-right tabular-nums">{row.colaboradores}</TableCell>
                </TableRow>)}
              </TableBody>
              <TableFooter>
                <TableRow className="bg-muted font-bold hover:bg-muted">
                  <TableCell colSpan={2} className="border-r">TOTAL</TableCell>
                  <TableCell className="border-r text-right tabular-nums">{brl(totals.valor)}</TableCell>
                  <TableCell className="text-right tabular-nums">{totals.colaboradores}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          <section className="border" aria-labelledby="accounting-summary-title">
            <h3 id="accounting-summary-title" className="border-b bg-muted px-4 py-2 text-center text-sm font-bold uppercase tracking-wide">Referente à despesas do restaurante</h3>
            <dl className="grid gap-x-6 gap-y-3 p-4 text-sm sm:grid-cols-2">
              <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="font-semibold">Nota Fiscal:</dt><dd>{note.numero}</dd></div>
              <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="font-semibold">Natureza:</dt><dd className="font-mono font-semibold">{natureza}</dd></div>
              <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="font-semibold">Vencimento:</dt><dd>{formatDocumentDate(note.vencimento)}</dd></div>
              <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="font-semibold">Fornecedor:</dt><dd className="break-words">{note.emitente}</dd></div>
              <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="font-semibold">Valor Líquido:</dt><dd className="font-bold tabular-nums">{brl(note.valorTotal)}</dd></div>
              {desconto > 0 && (
                <div className="grid grid-cols-[7.5rem_1fr] gap-2"><dt className="font-semibold">Desconto:</dt><dd className="tabular-nums">- {brl(desconto)} (Bruto: {brl(bruto)})</dd></div>
              )}
              {note.observacoes?.trim() && (
                <div className="grid grid-cols-[7.5rem_1fr] gap-2 sm:col-span-2"><dt className="font-semibold">Observações:</dt><dd className="whitespace-pre-wrap break-words">{note.observacoes.trim()}</dd></div>
              )}
            </dl>
          </section>
        </div>}

        <DialogFooter className="print-hidden flex-wrap gap-2 sm:space-x-0">
          <Button type="button" onClick={downloadExcel} disabled={!note}><FileSpreadsheet className="mr-2 size-4" />Baixar Excel do Rateio (.xlsx)</Button>
          <Button type="button" variant="outline" onClick={copyTable} disabled={!note || copying}><Copy className="mr-2 size-4" />{copying ? "Copiando..." : "Copiar Tabela"}</Button>
          <Button type="button" variant="outline" onClick={() => window.print()} disabled={!note}><Printer className="mr-2 size-4" />Imprimir / Salvar PDF</Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}><X className="mr-2 size-4" />Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
