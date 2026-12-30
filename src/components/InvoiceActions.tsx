import { useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useApp } from "@/lib/store";
import type { NFe } from "@/lib/nfe";

export function DeleteInvoiceButton({ note, onDeleted }: { note: NFe; onDeleted?: () => void }) {
  const { removeNota } = useApp();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button variant="ghost" size="icon" aria-label={`Excluir nota ${note.numero}`} onClick={(e) => e.stopPropagation()}><Trash2 className="size-4 text-destructive" /></Button></AlertDialogTrigger>
      <AlertDialogContent onClick={(e) => e.stopPropagation()}>
        <AlertDialogHeader><AlertDialogTitle>Excluir a NF {note.numero}?</AlertDialogTitle><AlertDialogDescription>O custo de {note.emitente} será removido e todos os indicadores serão recalculados. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { removeNota(note.id); onDeleted?.(); toast.success("Nota excluída. Indicadores recalculados."); }}>Excluir nota</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RestoreDataButton() {
  const { resetData } = useApp();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button variant="outline" size="sm"><RotateCcw className="mr-2 size-4" />Restaurar Dados Originais da Planilha</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Restaurar os dados originais?</AlertDialogTitle><AlertDialogDescription>Os lançamentos manuais, XMLs, produtos importados e edições de colaboradores ou dias úteis serão apagados. As 595 notas e os parâmetros originais da planilha serão restaurados.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => { resetData(); toast.success("Dados originais da planilha restaurados."); }}>Restaurar dados</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
