import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApp } from "@/lib/store";
import { CATEGORIES, brl, isNetfoods, noteCompetence, normalizeCompetence, type Category } from "@/lib/data";
import { classify, FIXED_NATUREZA, itemDiscount, noteDiscount, noteGrossValue, type NFe, type NFeItem } from "@/lib/nfe";
import { decimal, parseProductDate, productNetTotal, productTotal, UNITS } from "@/lib/produtos";

interface ItemDraft {
  descricao: string;
  macro: string;
  marca: string;
  categoria: Category;
  categoriaManual: boolean;
  unidade: string;
  quantidade: string;
  valorUnitario: string;
  desconto: string;
  observacao: string;
}

const emptyItem = (): ItemDraft => ({
  descricao: "",
  macro: "",
  marca: "",
  categoria: "Mercearia",
  categoriaManual: false,
  unidade: "KG",
  quantidade: "",
  valorUnitario: "",
  desconto: "0",
  observacao: "",
});
const money = (value: number) => Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (noteId: string) => void;
  note?: NFe | null;
  defaultMonth: number;
  defaultYear?: number;
}

export function InvoiceFormDialog({ open, onOpenChange, onSaved, note, defaultMonth, defaultYear }: Props) {
  const { year: activeYear, notas, products, addNotas, updateNota } = useApp();
  const targetYear = defaultYear ?? activeYear;
  const [step, setStep] = useState(1);
  const [numero, setNumero] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [emissao, setEmissao] = useState("");
  const [competencia, setCompetencia] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [tipoCusto, setTipoCusto] = useState<"Netfoods" | "Mantimentos">("Mantimentos");
  const [desconto, setDesconto] = useState("0");
  const [observacoes, setObservacoes] = useState("");
  const [semItens, setSemItens] = useState(false);
  const [total, setTotal] = useState("");
  const [itens, setItens] = useState<ItemDraft[]>([emptyItem()]);
  const [error, setError] = useState("");

  const suppliers = useMemo(() => [...new Set([...notas.map((n) => n.emitente), ...products.map((p) => p.fornecedor)])].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR")), [notas, products]);
  const macros = useMemo(() => [...new Set([...notas.flatMap((n) => n.itens.map((i) => i.macro || i.descricao)), ...products.map((p) => p.macro)])].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR")), [notas, products]);

  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const isCurrentMonth = now.getFullYear() === targetYear && now.getMonth() === defaultMonth;
    const defaultDay = isCurrentMonth ? String(now.getDate()).padStart(2, "0") : "01";
    const mm = String(defaultMonth + 1).padStart(2, "0");
    setStep(1);
    setError("");
    setNumero(note?.numero ?? "");
    setFornecedor(note?.emitente ?? "");
    setEmissao(note?.dataEmissao.slice(0, 10) ?? `${targetYear}-${mm}-${defaultDay}`);
    setCompetencia(note ? noteCompetence(note) ?? "" : `${targetYear}.${mm}`);
    setVencimento(note?.vencimento?.slice(0, 10) ?? "");
    setTipoCusto(note?.tipoCusto ?? (note && isNetfoods(note.emitente) ? "Netfoods" : "Mantimentos"));
    setDesconto(note ? money(noteDiscount(note)) : "0");
    setObservacoes(note?.observacoes ?? "");
    setSemItens(note ? note.itens.length === 0 : false);
    setTotal(note ? money(noteGrossValue(note)) : "");
    setItens(
      note?.itens.length
        ? note.itens.map((i) => ({
            descricao: i.descricao,
            macro: i.macro ?? i.descricao,
            marca: i.marca ?? "",
            categoria: i.categoria ?? classify(i.descricao, i.ncm ?? ""),
            categoriaManual: true,
            unidade: i.unidade === "UN" ? "Unidade" : i.unidade,
            quantidade: String(i.quantidade),
            valorUnitario: money(i.valorUnitario),
            desconto: money(itemDiscount(i)),
            observacao: i.observacao ?? "",
          }))
        : [emptyItem()],
    );
  }, [open, note, defaultMonth, targetYear]);

  const itemGross = (item: ItemDraft) => productTotal(decimal(item.quantidade), decimal(item.valorUnitario));
  const itemDiscountVal = (item: ItemDraft) => {
    const d = decimal(item.desconto);
    return Number.isFinite(d) && d > 0 ? Math.round(d * 100) / 100 : 0;
  };
  const itemNet = (item: ItemDraft) => productNetTotal(decimal(item.quantidade), decimal(item.valorUnitario), itemDiscountVal(item));

  const itemsDiscountsTotal = productTotal(1, itens.reduce((sum, item) => sum + itemDiscountVal(item), 0));
  const itemsNetTotal = productTotal(1, itens.reduce((sum, item) => sum + (Number.isFinite(itemNet(item)) ? itemNet(item) : 0), 0));
  const grossTotal = semItens ? decimal(total) : itemsNetTotal;
  const discountValue = Math.max(0, Number.isFinite(decimal(desconto)) ? Math.round(decimal(desconto) * 100) / 100 : 0);
  const netTotal = Math.max(0, Math.round(((Number.isFinite(grossTotal) ? grossTotal : 0) - discountValue) * 100) / 100);

  function updateItem(index: number, field: keyof ItemDraft, value: string | boolean) {
    setItens((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, [field]: value } as ItemDraft;
        if (field === "descricao" && typeof value === "string" && !item.categoriaManual) {
          next.categoria = classify(value, "");
        }
        if (field === "categoria") {
          next.categoriaManual = true;
        }
        return next;
      }),
    );
  }

  function validateHeader() {
    if (!numero.trim()) return "Informe o número da nota fiscal.";
    if (!fornecedor.trim()) return "Informe o fornecedor.";
    if (!parseProductDate(emissao)) return "Informe uma data de emissão válida.";
    if (!normalizeCompetence(competencia)) return "Informe a Competência no formato AAAA.MM.";
    if (vencimento && !parseProductDate(vencimento)) return "Informe uma data de vencimento válida.";
    return "";
  }

  function nextStep() {
    const message = validateHeader();
    if (message) { setError(message); return; }
    setError("");
    setStep(2);
  }

  function save() {
    const headerError = validateHeader();
    if (headerError) { setError(headerError); setStep(1); return; }
    if (semItens && (!Number.isFinite(decimal(total)) || decimal(total) <= 0)) { setError("Informe um valor bruto maior que zero."); return; }
    if (!Number.isFinite(decimal(desconto)) || decimal(desconto) < 0) { setError("O desconto da nota não pode ser negativo."); return; }
    if (discountValue > (Number.isFinite(grossTotal) ? grossTotal : 0)) { setError("O desconto da nota não pode ser maior que o subtotal."); return; }
    if (!semItens) {
      if (!itens.length) { setError("Adicione ao menos um produto ou lance apenas o valor total."); return; }
      for (const [index, item] of itens.entries()) {
        if (!item.descricao.trim() || !item.macro.trim()) { setError(`Item ${index + 1}: informe a descrição e a Macro.`); return; }
        if (!Number.isFinite(decimal(item.quantidade)) || decimal(item.quantidade) <= 0) { setError(`Item ${index + 1}: a quantidade deve ser maior que zero.`); return; }
        if (!Number.isFinite(decimal(item.valorUnitario)) || decimal(item.valorUnitario) < 0) { setError(`Item ${index + 1}: informe um valor unitário válido.`); return; }
        const rawItemDesc = decimal(item.desconto);
        if (item.desconto.trim() && (!Number.isFinite(rawItemDesc) || rawItemDesc < 0)) { setError(`Item ${index + 1}: o desconto do produto não pode ser negativo.`); return; }
        if (itemDiscountVal(item) > (Number.isFinite(itemGross(item)) ? itemGross(item) : 0)) { setError(`Item ${index + 1}: o desconto do produto não pode ser maior que o valor bruto do item.`); return; }
      }
    }
    const savedItems: NFeItem[] = semItens
      ? []
      : itens.map((item) => {
          const descVal = itemDiscountVal(item);
          const obsVal = item.observacao.trim();
          return {
            descricao: item.descricao.trim(),
            ncm: "",
            quantidade: decimal(item.quantidade),
            unidade: item.unidade,
            valorUnitario: decimal(item.valorUnitario),
            ...(descVal > 0 ? { desconto: descVal } : {}),
            valorTotal: itemNet(item),
            categoria: item.categoria,
            macro: item.macro.trim(),
            marca: item.marca.trim() || "Não se aplica",
            ...(obsVal ? { observacao: obsVal } : {}),
          };
        });
    const origem = note?.origem ?? "manual";
    const saved: NFe = {
      id: note?.id ?? `manual-${crypto.randomUUID()}`,
      arquivo: note?.arquivo ?? "Lançamento manual",
      numero: numero.trim(),
      dataEmissao: emissao,
      emitente: fornecedor.trim(),
      cnpj: note?.cnpj ?? "",
      valorTotal: netTotal,
      desconto: discountValue,
      observacoes: observacoes.trim(),
      natureza: FIXED_NATUREZA,
      itens: savedItems,
      origem,
      tipoCusto,
      ...(origem === "planilha" && note?.mesLancamento !== undefined ? { mesLancamento: note.mesLancamento } : {}),
      competencia,
      ...(vencimento ? { vencimento: `${vencimento}T00:00:00` } : {}),
      ...(note?.xmlId ? { xmlId: note.xmlId } : {}),
      ...(note?.avisos?.length ? { avisos: note.avisos.filter((a) => !a.startsWith("Data")) } : {}),
    };
    if (note && notas.some((n) => n.id === note.id)) updateNota(saved); else addNotas([saved]);
    onSaved?.(saved.id);
    toast.success(note ? "Nota atualizada em todas as telas." : "Custo lançado em todas as telas.");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="font-display">{note ? "Editar nota fiscal / custo" : "Lançar custo / nota fiscal"}</DialogTitle>
          <DialogDescription>Etapa {step} de 2 · {step === 1 ? "Cabeçalho da NF" : semItens ? "Valor total e desconto da NF" : "Itens, categorias, descontos e observações"}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2" aria-label="Etapas do cadastro">
          <span className={`h-1 flex-1 rounded-full ${step >= 1 ? "bg-primary" : "bg-muted"}`} />
          <span className={`h-1 flex-1 rounded-full ${step >= 2 ? "bg-primary" : "bg-muted"}`} />
        </div>
        {step === 1 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">NF<Input autoFocus value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ex.: 12345" /></label>
            <label className="space-y-1 text-sm font-medium">Fornecedor<Input list="invoice-suppliers" value={fornecedor} onChange={(e) => { const value = e.target.value; setFornecedor(value); if (isNetfoods(value)) setTipoCusto("Netfoods"); }} placeholder="Buscar ou digitar novo fornecedor" autoComplete="off" /></label>
            <datalist id="invoice-suppliers">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
            <label className="space-y-1 text-sm font-medium">Emissão<Input type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} /></label>
            <label className="space-y-1 text-sm font-medium">Vencimento<Input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} /></label>
            <label className="space-y-1 text-sm font-medium">Competência<Input aria-label="Competência" required placeholder={`${targetYear}.01`} value={competencia} onChange={(e) => setCompetencia(e.target.value)} /></label>
            <label className="space-y-1 text-sm font-medium">Natureza contábil (fixa)<Input value={FIXED_NATUREZA} readOnly className="bg-muted font-mono" /></label>
            <div className="space-y-1 text-sm font-medium sm:col-span-2">Classificação<Select value={tipoCusto} onValueChange={(v) => setTipoCusto(v as "Netfoods" | "Mantimentos")}><SelectTrigger aria-label="Classificação da nota"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Mantimentos">Mantimentos</SelectItem><SelectItem value="Netfoods">Netfoods</SelectItem></SelectContent></Select></div>
          </div>
        ) : (
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={semItens} onCheckedChange={(checked) => { setSemItens(checked === true); setError(""); }} />Lançar apenas o valor total da NF (sem detalhar itens)</label>
            {semItens ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1 text-sm font-medium">Valor Bruto (R$)<Input autoFocus inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0,00" /></label>
                <label className="block space-y-1 text-sm font-medium">Desconto da NF (R$)<Input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0,00" /></label>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Produtos</h3><Button type="button" variant="outline" size="sm" onClick={() => setItens((prev) => [...prev, emptyItem()])}><Plus className="mr-1 size-4" />Adicionar Produto</Button></div>
                <datalist id="invoice-macros">{macros.map((m) => <option key={m} value={m} />)}</datalist>
                <div className="divide-y rounded-lg border px-4">
                  {itens.map((item, index) => (
                    <div key={index} className="space-y-3 py-4">
                      <div className="flex items-center justify-between"><p className="text-sm font-semibold">Item {index + 1}</p><Button type="button" variant="ghost" size="icon" aria-label={`Remover produto ${index + 1}`} onClick={() => setItens((prev) => prev.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button></div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="space-y-1 text-sm">Descrição do Produto<Input value={item.descricao} onChange={(e) => updateItem(index, "descricao", e.target.value)} /></label>
                        <label className="space-y-1 text-sm">Macro<Input list="invoice-macros" value={item.macro} onChange={(e) => updateItem(index, "macro", e.target.value)} /></label>
                        <label className="space-y-1 text-sm">Marca<Input value={item.marca} onChange={(e) => updateItem(index, "marca", e.target.value)} /></label>
                        <div className="space-y-1 text-sm">
                          Categoria (manual)
                          <Select value={item.categoria} onValueChange={(v) => updateItem(index, "categoria", v as Category)}>
                            <SelectTrigger aria-label={`Categoria do item ${index + 1}`}><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                        <div className="space-y-1 text-sm">Unidade<Select value={item.unidade} onValueChange={(v) => updateItem(index, "unidade", v)}><SelectTrigger aria-label={`Unidade do item ${index + 1}`}><SelectValue /></SelectTrigger><SelectContent>{UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent></Select></div>
                        <label className="space-y-1 text-sm">Quantidade<Input inputMode="decimal" value={item.quantidade} onChange={(e) => updateItem(index, "quantidade", e.target.value)} /></label>
                        <label className="space-y-1 text-sm">Valor Unitário (R$)<Input inputMode="decimal" value={item.valorUnitario} onChange={(e) => updateItem(index, "valorUnitario", e.target.value)} /></label>
                        <label className="space-y-1 text-sm">Desconto Produto (R$)<Input inputMode="decimal" value={item.desconto} onChange={(e) => updateItem(index, "desconto", e.target.value)} placeholder="0,00" /></label>
                        <div className="space-y-1 text-sm"><p>Valor Total (R$)</p><output className="flex h-9 items-center font-semibold">{brl(Number.isFinite(itemNet(item)) ? itemNet(item) : 0)}</output></div>
                      </div>
                      <label className="block space-y-1 text-sm">
                        Observação / Descrição complementar do produto (opcional)
                        <Input
                          value={item.observacao}
                          onChange={(e) => updateItem(index, "observacao", e.target.value)}
                          placeholder="Ex.: embalagem avariada, lote promocional, corte especial..."
                        />
                      </label>
                    </div>
                  ))}
                </div>
                <label className="block max-w-xs space-y-1 text-sm font-medium">Desconto geral da NF (R$)<Input inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value)} placeholder="0,00" /></label>
              </>
            )}

            <label className="block space-y-1 text-sm font-medium">
              Observações da Nota Fiscal (opcional)
              <textarea
                rows={3}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Anotações internas sobre a nota fiscal..."
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </label>

            <div className="grid gap-2 rounded-lg bg-muted p-3 text-sm sm:grid-cols-4">
              <p>Subtotal itens: <strong>{brl(Number.isFinite(grossTotal) ? grossTotal : 0)}</strong></p>
              <p>Desc. produtos: <strong>- {brl(itemsDiscountsTotal)}</strong></p>
              <p>Desc. da NF: <strong>- {brl(discountValue)}</strong></p>
              <p>Valor líquido (rateio): <strong className="text-primary">{brl(netTotal)}</strong></p>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2">
          {step === 2 && <Button type="button" variant="ghost" onClick={() => { setStep(1); setError(""); }}><ArrowLeft className="mr-1 size-4" />Voltar</Button>}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          {step === 1 ? <Button type="button" onClick={nextStep}>Continuar para itens</Button> : <Button type="button" onClick={save}>{note ? "Salvar alterações" : "Salvar lançamento"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
