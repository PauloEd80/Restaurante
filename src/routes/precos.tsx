import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Line, LineChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Search, TrendingDown, TrendingUp, Minus, History, Link2, Trash2, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { PageHeader } from "@/components/AppShell";
import { useApp } from "@/lib/store";
import { CATEGORIES, brl, pct, type Category } from "@/lib/data";
import { buildProductHistory, canonicalKey, normalizeName, xmlPurchases, type ProdutoHistorico, type PriceStatus } from "@/lib/precos";
import { exportFilteredProductsXlsx, exportPriceVariationXlsx } from "@/lib/export-excel";
import { ProductEntryControls, PurchaseTable } from "@/components/ProductEntryControls";
import { productDate, uniquePurchases } from "@/lib/produtos";

export const Route = createFileRoute("/precos")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Controle de Gastos por Produto · RefeitórioPro" },
      { name: "description", content: "Compras por produto, importação Excel e CSV, lançamentos manuais e histórico de preços por Macro." },
      { property: "og:title", content: "Controle de Gastos por Produto · RefeitórioPro" },
      { property: "og:description", content: "Quantidades, gastos e evolução de preços por Macro e unidade de compra." },
    ],
  }),
  component: PrecosPage,
});

function StatusBadge({ status }: { status: PriceStatus }) {
  if (status === "acima")
    return <Badge className="border-transparent bg-destructive/15 text-destructive hover:bg-destructive/15"><TrendingUp className="mr-1 size-3" />Acima da média</Badge>;
  if (status === "abaixo")
    return <Badge className="border-transparent bg-success/15 text-success hover:bg-success/15"><TrendingDown className="mr-1 size-3" />Abaixo da média</Badge>;
  return <Badge className="border-transparent bg-warning/15 text-warning hover:bg-warning/15"><Minus className="mr-1 size-3" />Na média</Badge>;
}

function fmtVar(v: number) {
  return `${v > 0 ? "+" : ""}${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function PrecosPage() {
  const { notas, aliases, setAlias, removeAlias, productCategories, setProductCategory, products, productsReplaceXml, availableYears: appYears } = useApp();
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState<string>("todas");
  const [status, setStatus] = useState<string>("todos");
  const [selKey, setSelKey] = useState<string | null>(null);
  const [aliasOpen, setAliasOpen] = useState(false);
  const [aliasDrafts, setAliasDrafts] = useState<Record<string, string>>({});

  // Filtros de exportação avançada de gastos por produto (.xlsx)
  const [exportStartDate, setExportStartDate] = useState("");
  const [exportEndDate, setExportEndDate] = useState("");
  const [exportYear, setExportYear] = useState("todos");
  const [exportMacro, setExportMacro] = useState("todos");

  const produtos = useMemo(
    () => buildProductHistory(notas, aliases, products, productsReplaceXml, productCategories),
    [notas, aliases, products, productsReplaceXml, productCategories],
  );

  const sel = useMemo(
    () => (selKey ? produtos.find((p) => p.key === selKey) ?? null : null),
    [produtos, selKey],
  );

  const allPurchases = useMemo(() => {
    const invoiceRecords = xmlPurchases(notas.filter((n) => !productsReplaceXml || n.origem === "manual"), aliases);
    return uniquePurchases([...products, ...invoiceRecords]).map((r) => {
      const override = productCategories[canonicalKey(r.macro, aliases)];
      return override ? { ...r, categoria: override } : r;
    });
  }, [notas, aliases, products, productsReplaceXml, productCategories]);

  const availableYears = useMemo(() => {
    const years = new Set<string>(appYears.map(String));
    for (const r of allPurchases) {
      const y = r.emissao?.slice(0, 4);
      if (y && /^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort();
  }, [allPurchases, appYears]);

  const macroOptions = useMemo(
    () => Array.from(new Set(allPurchases.map((r) => r.macro).filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [allPurchases],
  );

  const exportRows = useMemo(() => {
    const normMacro = exportMacro === "todos" ? "" : normalizeName(exportMacro);
    return allPurchases.filter((r) => {
      const iso = r.emissao?.slice(0, 10) ?? "";
      if (exportYear !== "todos" && !iso.startsWith(exportYear)) return false;
      if (exportStartDate && iso < exportStartDate) return false;
      if (exportEndDate && iso > exportEndDate) return false;
      if (normMacro && normalizeName(r.macro) !== normMacro) return false;
      return true;
    });
  }, [allPurchases, exportYear, exportStartDate, exportEndDate, exportMacro]);

  const filtrados = useMemo(() => {
    const q = normalizeName(busca);
    return produtos.filter((p) => {
      if (q && !normalizeName(p.nome).includes(q)) return false;
      if (cat !== "todas" && p.categoria !== cat) return false;
      if (status !== "todos" && p.status !== status) return false;
      return true;
    });
  }, [produtos, busca, cat, status]);

  const counts = useMemo(
    () => ({
      acima: produtos.filter((p) => p.status === "acima").length,
      abaixo: produtos.filter((p) => p.status === "abaixo").length,
      media: produtos.filter((p) => p.status === "media").length,
    }),
    [produtos],
  );

  const nomesBrutos = useMemo(() => {
    const set = new Map<string, string>();
    notas.forEach((n) => n.itens.forEach((i) => set.set(normalizeName(i.descricao), i.descricao.trim())));
    products.forEach((p) => set.set(normalizeName(p.macro), p.macro));
    return Array.from(set.entries()).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [notas, products]);

  function handleQuickCategoryChange(product: ProdutoHistorico, nextCategory: Category) {
    setProductCategory(product.nome, nextCategory);
    toast.success(`"${product.nome}" classificado como ${nextCategory}.`);
  }

  function handleExportProducts() {
    if (!exportRows.length) {
      toast.error("Nenhuma compra encontrada para os filtros selecionados.");
      return;
    }
    const label = exportMacro !== "todos" ? exportMacro : exportYear !== "todos" ? exportYear : "todos";
    exportFilteredProductsXlsx(exportRows, label);
    toast.success(`Planilha exportada com ${exportRows.length} linha(s).`);
  }

  function handleExportVariation(mode: "complete" | "filtered") {
    const target = mode === "complete" ? produtos : filtrados;
    if (!target.length) {
      toast.error("Não há itens para exportar com o filtro atual.");
      return;
    }
    exportPriceVariationXlsx(target, mode, status === "todos" ? "filtrados" : status);
    toast.success(mode === "complete" ? "Relatório completo (3 abas) exportado!" : "Relatório do filtro ativo exportado!");
  }

  return (
    <>
      <PageHeader title="Controle de Gastos por Produto" subtitle="Compras, classificação rápida e histórico de preços · Macro e unidade" />
      <ProductEntryControls />

      {produtos.length === 0 ? (
        <Card className="shadow-soft">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Nenhuma compra de produto cadastrada.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="shadow-soft"><CardContent className="p-5"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Itens com aumento</p><p className="mt-2 font-display text-2xl font-bold text-destructive">{counts.acima}</p><p className="mt-1 text-xs text-muted-foreground">Variação acima de +3%</p></CardContent></Card>
            <Card className="shadow-soft"><CardContent className="p-5"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Itens estáveis</p><p className="mt-2 font-display text-2xl font-bold text-warning">{counts.media}</p><p className="mt-1 text-xs text-muted-foreground">Variação entre -3% e +3%</p></CardContent></Card>
            <Card className="shadow-soft"><CardContent className="p-5"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Itens em queda</p><p className="mt-2 font-display text-2xl font-bold text-success">{counts.abaixo}</p><p className="mt-1 text-xs text-muted-foreground">Variação abaixo de -3%</p></CardContent></Card>
          </div>

          <Card className="mt-6 shadow-soft">
            <CardHeader>
              <CardTitle className="font-display text-lg">Exportação Avançada de Gastos por Produto (.xlsx)</CardTitle>
              <CardDescription>Combine período, ano e produto para baixar a planilha filtrada com linha de totalização ({exportRows.length} linha(s) correspondente(s)).</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                <label className="space-y-1 text-xs font-medium">Data Inicial<Input type="date" value={exportStartDate} onChange={(e) => setExportStartDate(e.target.value)} /></label>
                <label className="space-y-1 text-xs font-medium">Data Final<Input type="date" value={exportEndDate} onChange={(e) => setExportEndDate(e.target.value)} /></label>
                <div className="space-y-1 text-xs font-medium">
                  <span>Ano</span>
                  <Select value={exportYear} onValueChange={setExportYear}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os anos</SelectItem>
                      {availableYears.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 text-xs font-medium">
                  <span>Produto / Macro</span>
                  <Select value={exportMacro} onValueChange={setExportMacro}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os produtos</SelectItem>
                      {macroOptions.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button type="button" className="w-full" onClick={handleExportProducts}>
                    <FileSpreadsheet className="mr-2 size-4" />Exportar Gastos por Produto (.xlsx)
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-6 shadow-soft">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="font-display">Monitoramento de itens</CardTitle>
                <CardDescription>{filtrados.length} de {produtos.length} produto(s) · Clique na categoria de qualquer linha para reclassificar na hora</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => handleExportVariation("complete")}>
                  <FileSpreadsheet className="mr-2 size-4" />Exportar Variação (3 abas)
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExportVariation("filtered")}>
                  <FileSpreadsheet className="mr-2 size-4" />Exportar Filtro Ativo
                </Button>
                <Button variant="outline" size="sm" onClick={() => { setAliasDrafts({}); setAliasOpen(true); }}>
                  <Link2 className="mr-2 size-4" />Padronizar nomes
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex flex-col gap-3 md:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto (ex: Alcatra, Arroz, Óleo…)" className="pl-9" />
                </div>
                <Select value={cat} onValueChange={setCat}>
                  <SelectTrigger className="w-full md:w-56"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as categorias</SelectItem>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="w-full md:w-52"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os status</SelectItem>
                    <SelectItem value="acima">Itens com Aumento</SelectItem>
                    <SelectItem value="abaixo">Itens em Queda</SelectItem>
                    <SelectItem value="media">Itens Estáveis</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Macro</TableHead><TableHead>Categoria (clique p/ alterar)</TableHead><TableHead>Último Fornecedor</TableHead>
                    <TableHead className="text-right whitespace-nowrap">Quantidade Total</TableHead><TableHead className="text-right whitespace-nowrap">Total Gasto</TableHead>
                    <TableHead className="text-right">Último Preço</TableHead><TableHead className="text-right">Preço Médio</TableHead>
                    <TableHead className="text-right">Variação</TableHead><TableHead>Status</TableHead><TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.map((p) => (
                    <TableRow key={p.key} className="cursor-pointer" onClick={() => setSelKey(p.key)}>
                      <TableCell className="font-medium">{p.nome}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Select value={p.categoria} onValueChange={(v) => handleQuickCategoryChange(p, v as Category)}>
                          <SelectTrigger
                            aria-label={`Categoria de ${p.nome}`}
                            className="h-8 w-44 text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-sm">{p.ultimoFornecedor}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{p.quantidadeTotal.toLocaleString("pt-BR")} {p.unidade}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">{brl(p.totalGasto)}</TableCell>
                      <TableCell className="text-right">{brl(p.ultimoPreco)}<span className="text-xs text-muted-foreground">/{p.unidade}</span></TableCell>
                      <TableCell className="text-right">{brl(p.precoMedio)}</TableCell>
                      <TableCell className={`text-right font-medium ${p.variacao > 0.03 ? "text-destructive" : p.variacao < -0.03 ? "text-success" : "text-warning"}`}>{fmtVar(p.variacao)}</TableCell>
                      <TableCell><StatusBadge status={p.status} /></TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setSelKey(p.key); }}>
                          <History className="mr-1 size-4" />Ver Histórico
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filtrados.length === 0 && (
                    <TableRow><TableCell colSpan={10} className="py-8 text-center text-sm text-muted-foreground">Nenhum produto encontrado com os filtros atuais.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      {/* Detalhe do produto */}
      <Dialog open={!!sel} onOpenChange={(o) => !o && setSelKey(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          {sel && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
                  <DialogTitle className="flex flex-wrap items-center gap-2 font-display">{sel.nome} <StatusBadge status={sel.status} /></DialogTitle>
                  <Select value={sel.categoria} onValueChange={(v) => handleQuickCategoryChange(sel, v as Category)}>
                    <SelectTrigger aria-label="Alterar categoria do produto" className="h-8 w-52 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <DialogDescription>
                  {sel.categoria} · {sel.compras.length} compra(s) · Média {brl(sel.precoMedio)}/{sel.unidade} · Menor preço {brl(sel.menorPreco)}
                </DialogDescription>
              </DialogHeader>

              <div className="h-64">
                <ResponsiveContainer>
                  <LineChart data={sel.compras.map((c) => ({ data: c.data ? productDate(c.data) : "—", preco: c.precoUnitario }))} margin={{ left: 8, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="data" fontSize={11} stroke="var(--muted-foreground)" />
                    <YAxis fontSize={11} stroke="var(--muted-foreground)" tickFormatter={(v) => `R$${v}`} domain={["auto", "auto"]} />
                    <Tooltip formatter={(v: number) => [brl(v), "Preço unitário"]} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
                    <ReferenceLine y={sel.precoMedio} stroke="var(--muted-foreground)" strokeDasharray="6 4" label={{ value: `Média ${brl(sel.precoMedio)}`, position: "insideTopRight", fontSize: 11, fill: "var(--muted-foreground)" }} />
                    <Line type="monotone" dataKey="preco" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 4, fill: "var(--chart-1)" }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {sel.maisBarato && sel.diferencaFornecedores !== null && (
                <section className="border-y py-4 text-sm">
                  <p className="font-semibold">Comparativo entre fornecedores</p>
                  <p className="mt-1 text-muted-foreground">
                    <strong className="text-foreground">{sel.maisBarato.fornecedor}</strong> vendeu mais barato ({brl(sel.maisBarato.precoMedio)}/{sel.unidade}) —{" "}
                    {pct(sel.diferencaFornecedores)} abaixo do fornecedor mais caro.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sel.fornecedores.map((f) => (
                      <Badge key={f.fornecedor} variant="secondary">{f.fornecedor}: {brl(f.precoMedio)} ({f.compras}×)</Badge>
                    ))}
                  </div>
                </section>
              )}

              <PurchaseTable
                rows={[...sel.compras].reverse().map((c) => ({
                  fornecedor: c.fornecedor,
                  notaFiscal: c.nf,
                  emissao: c.data,
                  descricao: c.descricao,
                  marca: c.marca,
                  macro: sel.nome,
                  unidade: c.unidade,
                  quantidade: c.quantidade,
                  valorUnitario: c.precoUnitario,
                  ...(c.desconto ? { desconto: c.desconto } : {}),
                  valorTotal: c.valorTotal,
                  categoria: sel.categoria,
                  ...(c.observacao ? { observacao: c.observacao } : {}),
                }))}
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Padronização de nomes */}
      <Dialog open={aliasOpen} onOpenChange={setAliasOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">Vincular / Padronizar nomes</DialogTitle>
            <DialogDescription>
              Una variações de nome (ex: "ALCATRA RESF" e "ALCATRA BOVINA KG") em um único produto. Deixe em branco para manter o nome original.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {nomesBrutos.map(([norm, original]) => (
              <div key={norm} className="flex flex-wrap items-center gap-3">
                <div className="flex-1">
                  <p className="text-sm font-medium">{original}</p>
                  {aliases[norm] && <p className="text-xs text-muted-foreground">→ padronizado como <strong>{aliases[norm]}</strong></p>}
                </div>
                <Input
                  className="w-full sm:w-56"
                  placeholder="Nome padronizado…"
                  defaultValue={aliases[norm] ?? ""}
                  onChange={(e) => setAliasDrafts((d) => ({ ...d, [norm]: e.target.value }))}
                />
                {aliases[norm] && (
                  <Button variant="ghost" size="icon" aria-label="Remover vínculo" onClick={() => removeAlias(norm)}>
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            ))}
            {nomesBrutos.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Importe NF-e para ver os nomes dos produtos aqui.</p>}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAliasOpen(false)}>Cancelar</Button>
            <Button
              onClick={() => {
                Object.entries(aliasDrafts).forEach(([norm, padrao]) => setAlias(norm, normalizeName(padrao)));
                setAliasOpen(false);
              }}
            >
              Salvar vínculos
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
