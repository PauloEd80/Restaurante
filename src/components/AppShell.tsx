import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, FileCode2, Truck, Building2, UtensilsCrossed, CalendarDays, LineChart, CalendarRange } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { useApp } from "@/lib/store";
import { MONTHS } from "@/lib/data";
import { GoogleSheetsSyncDialog } from "@/components/GoogleSheetsSyncDialog";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, SidebarFooter, useSidebar,
} from "@/components/ui/sidebar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const items = [
  { title: "Dashboard Geral", url: "/", icon: LayoutDashboard },
  { title: "Visão Anual (Consolidado)", url: "/anual", icon: CalendarRange },
  { title: "Leitor de NF-e (XML)", url: "/nfe", icon: FileCode2 },
  { title: "Gastos por Produto", url: "/precos", icon: LineChart },
  { title: "Despesas por Fornecedor", url: "/fornecedores", icon: Truck },
  { title: "Rateio por Competência", url: "/rateio-competencia", icon: CalendarDays },
  { title: "Setores & Centros de Custo", url: "/centros-custo", icon: Building2 },
] as const;

function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const path = useRouterState({ select: (r) => r.location.pathname });
  const { month, year } = useApp();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-2">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <UtensilsCrossed className="size-5" />
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <div className="font-display text-sm font-bold">RefeitórioPro</div>
              <div className="text-xs text-sidebar-foreground/60">Gestão Financeira</div>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navegação</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((it) => (
                <SidebarMenuItem key={it.url}>
                  <SidebarMenuButton asChild isActive={path === it.url} tooltip={it.title}>
                    <Link to={it.url}>
                      <it.icon className="size-4" />
                      <span>{it.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center gap-2 rounded-lg bg-sidebar-accent p-2 text-sidebar-accent-foreground">
          <CalendarDays className="size-4 shrink-0 text-sidebar-primary" />
          {!collapsed && (
            <div className="text-xs">
              <div className="text-sidebar-foreground/60">Mês ativo</div>
              <div className="font-semibold">{MONTHS[month]}/{year}</div>
            </div>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function MonthFilter() {
  const { month, setMonth, year, setYear, availableYears, addYear } = useApp();
  const nextNewYear = (availableYears[availableYears.length - 1] ?? year) + 1;

  const handleYearChange = (value: string) => {
    if (value === "__add_year__") {
      addYear(nextNewYear);
      setYear(nextNewYear);
      setMonth(0);
      toast.success(`Exercício ${nextNewYear} criado e selecionado.`);
      return;
    }
    setYear(Number(value));
  };

  return (
    <div className="flex items-center gap-1.5">
      <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
        <SelectTrigger className="w-28 bg-card" aria-label="Selecionar mês"><SelectValue /></SelectTrigger>
        <SelectContent>
          {MONTHS.map((m, i) => (
            <SelectItem key={m} value={String(i)}>{m}/{year}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={String(year)} onValueChange={handleYearChange}>
        <SelectTrigger className="w-24 bg-card" aria-label="Selecionar ano"><SelectValue /></SelectTrigger>
        <SelectContent>
          {availableYears.map((y) => (
            <SelectItem key={y} value={String(y)}>{y}</SelectItem>
          ))}
          <SelectItem value="__add_year__">+ Ano {nextNewYear}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { year } = useApp();
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur">
            <SidebarTrigger />
            <span className="hidden text-sm text-muted-foreground sm:block">Restaurante Corporativo · Exercício {year}</span>
            <div className="ml-auto flex items-center gap-2">
              <GoogleSheetsSyncDialog />
              <MonthFilter />
            </div>
          </header>
          <main className="flex-1 p-4 md:p-8">{children}</main>
        </div>
      </div>
    </SidebarProvider>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">{title}</h1><p className="mt-1 text-sm text-muted-foreground">{subtitle}</p></div>
      {action}
    </div>
  );
}
