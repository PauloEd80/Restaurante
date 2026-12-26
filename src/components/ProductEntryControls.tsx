import { useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useApp } from "@/lib/store";
import { brl } from "@/lib/data";
import { normalizeName, xmlPurchases } from "@/lib/precos";
import { PRODUCT_COLUMNS, UNITS, decimal, parseProductDate, parseProductSheet, productDate, productTotal, purchaseKey, uniquePurchases, validatePurchase, type ProductPurchase } from "@/lib/produtos";
import template from "@/assets/modelo-produtos.xlsx.asset.json";

export function PurchaseTable({ rows }: { rows: ProductPurchase[] }) {
  return <Table>
    <TableHeader><TableRow>{PRODUCT_COLUMNS.map((c, i) => <TableHead key={c} className={i >= 7 ? "text-right whitespace-nowrap" : "whitespace-nowrap"}>{c}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.map((p, i) => <TableRow key={i}>
      <TableCell>{p.fornecedor}</TableCell><TableCell>{p.notaFiscal}</TableCell><TableCell className="whitespace-nowrap">{productDate(p.emissao)}</TableCell><TableCell>{p.descricao}</TableCell><TableCell>{p.marca}</TableCell><TableCell>{p.macro}</TableCell><TableCell>{p.unidade}</TableCell><TableCell className="text-right">{p.quantidade.toLocaleString("pt-BR")}</TableCell><TableCell className="text-right whitespace-nowrap">{brl(p.valorUnitario)}</TableCell><TableCell className="text-right whitespace-nowrap">{brl(p.valorTotal)}</TableCell>
    </TableRow>)}</TableBody>
  </Table>;
}

type Draft = { descricao: string; macro: string; marca: string; unidade: string; quantidade: string; valorUnitario: string };
const emptyItem = (): Draft => ({ descricao: "", macro: "", marca: "Não se aplica", unidade: "KG", quantidade: "", valorUnitario: "" });
type Preview = ReturnType<typeof parseProductSheet>;

export function ProductEntryControls() {
  const { products, productsReplaceXml, notas, aliases, saveProducts } = useApp();
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mode, setMode] = useState("add");
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [emissao, setEmissao] = useState("");
  const [items, setItems] = useState<Draft[]>([emptyItem()]);
  const base = useMemo(() => uniquePurchases([...products, ...(productsReplaceXml ? [] : xmlPurchases(notas, aliases))]), [products, productsReplaceXml, notas, aliases]);
  const keys = useMemo(() => new Set(base.map(purchaseKey)), [base]);
  const suppliers = useMemo(() => [...new Set([...notas.map((n) => n.emitente), ...products.map((p) => p.fornecedor)])].sort(), [notas, products]);
  const macros = useMemo(() => [...new Set(base.map((p) => p.macro))].sort(), [base]);
  const eligible = preview?.rows.filter((p) => mode === "replace" || !keys.has(purchaseKey(p))) ?? [];
  const updateItem = (index: number, field: keyof Draft, value: string) => setItems((prev) => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  const draftTotal = (d: Draft) => { const value = productTotal(decimal(d.quantidade), decimal(d.valorUnitario)); return Number.isFinite(value) ? value : 0; };

  async function importFile(file: File) {
    setBusy(true); setError(""); setMessage("");
    try {
      if (!/\.(xlsx|csv)$/i.test(file.name)) throw new Error("Selecione um arquivo .xlsx ou .csv.");
      if (file.size > 20 * 1024 * 1024) throw new Error("O arquivo excede 20 MB. Divida a planilha em arquivos menores.");
      setPreview(parseProductSheet(await file.arrayBuffer())); setMode("add");
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível ler a planilha."); }
    finally { setBusy(false); }
  }
  function saveManual() {
    const rows = items.map((item) => ({ fornecedor: fornecedor.trim(), notaFiscal: notaFiscal.trim(), emissao: parseProductDate(emissao), descricao: item.descricao.trim(), macro: item.macro.trim(), marca: item.marca.trim() || "Não se aplica", unidade: item.unidade, quantidade: decimal(item.quantidade), valorUnitario: decimal(item.valorUnitario), valorTotal: draftTotal(item) }));
    for (const [i, p] of rows.entries()) {
      const error = validatePurchase(p);
      if (error) { setFormError(`Item ${i + 1}: ${error}`); return; }
    }
    const unique = uniquePurchases(rows).filter((p) => !keys.has(purchaseKey(p)));
    if (!unique.length) { setFormError("Todos os itens já existem na base. Nenhum lançamento foi duplicado."); return; }
    saveProducts(unique, false); setManual(false); setError("");
    setMessage(`${unique.length} lançamento(s) salvo(s).${rows.length > unique.length ? ` ${rows.length - unique.length} duplicado(s) ignorado(s).` : ""}`);
  }
  return <>
    <div className="mb-5 flex flex-wrap gap-2">
      <input ref={fileInput} type="file" accept=".xlsx,.csv" aria-label="Arquivo de produtos" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = ""; }} />
      <Button disabled={busy} onClick={() => fileInput.current?.click()}><FileSpreadsheet className="mr-2 size-4" />{busy ? "Lendo planilha…" : "Importar Planilha (.xlsx)"}</Button>
      <Button variant="outline" onClick={() => { setFornecedor(""); setNotaFiscal(""); setEmissao(""); setItems([emptyItem()]); setFormError(""); setManual(true); }}><Plus className="mr-2 size-4" />Novo Lançamento Manual</Button>
      <Button variant="ghost" asChild><a href={template.url} download="modelo-produtos.xlsx"><Download className="mr-2 size-4" />Baixar Planilha Modelo (.xlsx)</a></Button>
    </div>
    {message && <p role="status" className="mb-4 text-sm text-success">{message}</p>}
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}

    <Dialog open={preview !== null} onOpenChange={(o) => { if (!o) setPreview(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader><DialogTitle>Pré-visualização da Importação</DialogTitle><DialogDescription>Controle de Gastos por Produto</DialogDescription></DialogHeader>
        {preview && <>
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm"><p><strong>{preview.rows.length}</strong> linha(s) válida(s)</p><p>Total: <strong>{brl(productTotal(1, preview.rows.reduce((s, p) => s + p.valorTotal, 0)))}</strong></p><p>{preview.errors.length} linha(s) inválida(s)</p></div>
          <PurchaseTable rows={preview.rows.slice(0, 5)} />
          {(preview.errors.length > 0 || preview.warnings.length > 0) && <details className="text-sm"><summary className="cursor-pointer text-warning">Ocorrências da planilha ({preview.errors.length + preview.warnings.length})</summary><ul className="mt-2 max-h-32 space-y-1 overflow-y-auto">{[...preview.errors, ...preview.warnings].map((s, i) => <li key={i}>{s}</li>)}</ul></details>}
          <Select value={mode} onValueChange={setMode}><SelectTrigger aria-label="Modo da importação"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="add">Adicionar aos dados existentes</SelectItem><SelectItem value="replace">Substituir base atual</SelectItem></SelectContent></Select>
          {mode === "replace" && <p className="text-sm text-destructive">A base de produtos atual será substituída. As notas e despesas financeiras serão preservadas.</p>}
          <p className="text-sm text-muted-foreground">{eligible.length} lançamento(s) a importar · {preview.duplicates + (preview.rows.length - eligible.length)} duplicado(s) ignorado(s)</p>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setPreview(null)}>Cancelar</Button><Button disabled={eligible.length === 0} onClick={() => { saveProducts(eligible, mode === "replace"); setMessage(`${eligible.length} lançamento(s) importado(s). Histórico atualizado.`); setPreview(null); }}>{mode === "replace" ? "Confirmar substituição" : "Confirmar importação"}</Button></div>
        </>}
      </DialogContent>
    </Dialog>

    <Dialog open={manual} onOpenChange={setManual}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader><DialogTitle>Novo Lançamento Manual</DialogTitle><DialogDescription>Compra de produtos</DialogDescription></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); saveManual(); }} className="space-y-6">
          <section><h2 className="mb-3 font-semibold">Dados da Nota</h2><div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm">Fornecedor<Input required list="product-suppliers" value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} placeholder="Buscar fornecedor…" autoComplete="off" /></label>
            <label className="space-y-1 text-sm">Nota fiscal<Input required value={notaFiscal} onChange={(e) => setNotaFiscal(e.target.value)} /></label>
            <label className="space-y-1 text-sm">Emissão<Input required value={emissao} onChange={(e) => setEmissao(e.target.value)} placeholder="DD/MM/AAAA" inputMode="numeric" /></label>
          </div></section>
          <datalist id="product-suppliers">{suppliers.map((s) => <option key={s} value={s} />)}</datalist><datalist id="product-macros">{macros.map((s) => <option key={normalizeName(s)} value={s} />)}</datalist>
          <section><div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">Itens da Compra</h2><Button type="button" variant="outline" size="sm" onClick={() => setItems((prev) => [...prev, emptyItem()])}><Plus className="mr-1 size-4" />Adicionar item</Button></div>
            <div className="divide-y">{items.map((item, i) => <div key={i} className="space-y-3 py-4 first:pt-0">
              <div className="flex items-center justify-between"><h3 className="text-sm font-medium">Item {i + 1}</h3><Button type="button" variant="ghost" size="icon" disabled={items.length === 1} aria-label={`Remover item ${i + 1}`} title="Remover item" onClick={() => setItems((prev) => prev.filter((_, k) => k !== i))}><Trash2 className="size-4" /></Button></div>
              <div className="grid gap-3 sm:grid-cols-3">{([['descricao', 'Descrição do produto'], ['macro', 'Macro'], ['marca', 'Marca']] as const).map(([field, label]) => <label key={field} className="space-y-1 text-sm">{label}<Input aria-label={`${label} ${i + 1}`} required={field !== "marca"} value={item[field]} onChange={(e) => updateItem(i, field, e.target.value)} {...(field === "macro" ? { list: "product-macros" } : {})} /></label>)}</div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div className="space-y-1 text-sm"><p>Unidade</p><Select value={item.unidade} onValueChange={(v) => updateItem(i, "unidade", v)}><SelectTrigger aria-label={`Unidade ${i + 1}`}><SelectValue /></SelectTrigger><SelectContent>{UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent></Select></div>
                <label className="space-y-1 text-sm">Quantidade<Input aria-label={`Quantidade ${i + 1}`} required inputMode="decimal" value={item.quantidade} onChange={(e) => updateItem(i, "quantidade", e.target.value)} /></label>
                <label className="space-y-1 text-sm">Valor por unidade (R$)<Input aria-label={`Valor por unidade ${i + 1}`} required inputMode="decimal" value={item.valorUnitario} onChange={(e) => updateItem(i, "valorUnitario", e.target.value)} /></label>
                <div className="space-y-1 text-sm"><p>Valor total (R$)</p><output aria-label={`Valor total ${i + 1}`} className="flex h-9 items-center font-semibold">{brl(draftTotal(item))}</output></div>
              </div>
            </div>)}</div>
          </section>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm">Total da compra: <strong>{brl(productTotal(1, items.reduce((s, item) => s + draftTotal(item), 0)))}</strong></p><div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setManual(false)}>Cancelar</Button><Button type="submit">Salvar lançamentos</Button></div></div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}