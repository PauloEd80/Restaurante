import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { NFe } from "./nfe";
import { competenceKey, currentYearMonth, getWorkforce, mergeNotes, nonnegativeInteger, noteCompetence, type Category, type Workforce } from "./data";
import { uniquePurchases, type ProductPurchase } from "./produtos";
import { canonicalKey } from "./precos";

import { competenceWorkforce, snapshotNote, saveWorkforceNotes } from "./competencia";
import { reconcileSuppliers, type SupplierMonth } from "./fornecedor-planilha";
import {
  DEFAULT_WEB_APP_URL,
  loadFromGoogleSheets,
  loadSyncConfig,
  pingGoogleSheets,
  saveSyncConfig,
  saveToGoogleSheets,
  type GoogleSheetsSyncConfig,
  type LoadResult,
  type PingResult,
  type RemoteAppState,
  type SaveResult,
  type SyncStatus,
} from "./google-sheets-sync";

export interface SupplierImport { arquivo: string; data: string; rows: SupplierMonth[] }
export interface Closing { fechado: boolean; netfoods?: number; mantimentos?: number }

interface Ctx {
  competenceWorkforce: (key: string) => Workforce;
  saveWorkforce: (key: string, w: Workforce, recalculate: boolean) => void;
  competenceKeys: string[];
  supplierImports: SupplierImport[];
  importSuppliers: (rows: SupplierMonth[], arquivo: string) => void;
  year: number;
  setYear: (y: number) => void;
  availableYears: number[];
  addYear: (y: number) => void;
  month: number;
  setMonth: (m: number) => void;
  activeCompetence: string;
  notas: NFe[];
  addNotas: (n: NFe[]) => void;
  updateNota: (n: NFe) => void;
  removeNota: (id: string) => void;
  resetData: () => void;
  aliases: Record<string, string>;
  setAlias: (origem: string, padrao: string) => void;
  removeAlias: (origem: string) => void;
  productCategories: Record<string, Category>;
  setProductCategory: (macro: string, category: Category) => void;
  workforce: (month: number, targetYear?: number) => Workforce;
  setHead: (month: number, index: number, value: number, targetYear?: number) => void;
  setTotalHeads: (month: number, value: number, targetYear?: number) => void;
  setDays: (month: number, value: number, targetYear?: number) => void;
  closings: Partial<Record<string, Closing>>;
  setClosing: (month: number, c: Partial<Closing>, targetYear?: number) => void;
  products: ProductPurchase[];
  productsReplaceXml: boolean;
  saveProducts: (rows: ProductPurchase[], replace: boolean) => void;
  // Sincronização com Google Sheets (via Google Apps Script)
  syncConfig: GoogleSheetsSyncConfig;
  updateSyncConfig: (next: GoogleSheetsSyncConfig) => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  pullFromCloud: (opts?: { silent?: boolean; configOverride?: GoogleSheetsSyncConfig }) => Promise<LoadResult>;
  pushToCloud: (source?: string, configOverride?: GoogleSheetsSyncConfig, opts?: { force?: boolean }) => Promise<SaveResult>;
  testCloudConnection: (configOverride?: GoogleSheetsSyncConfig) => Promise<PingResult>;
}

const C = createContext<Ctx | null>(null);
const LEDGER_KEY = "rc-ledger-2026-v1";
const LEGACY_KEY = "rc-nfe-2026";
const ALIAS_KEY = "rc-aliases-2026";
const CATEGORY_KEY = "rc-product-categories-2026";
const WORKFORCE_KEY = "rc-workforce-2026";
const CLOSING_KEY = "rc-closings-2026";
const PRODUCT_KEY = "rc-products-2026";
const SUPPLIER_IMPORTS_KEY = "rc-supplier-imports-2026";
const EXTRA_YEARS_KEY = "rc-extra-years-v1";

function mergeRemoteAndLocal(remote: RemoteAppState, local: RemoteAppState): RemoteAppState {
  const remoteNotas = Array.isArray(remote.notas) ? remote.notas : [];
  const localNotas = Array.isArray(local.notas) ? local.notas : [];
  const mergedNotasMap = new Map<string, NFe>();
  for (const n of remoteNotas) mergedNotasMap.set(n.id, n);
  for (const n of localNotas) {
    if (!mergedNotasMap.has(n.id) || n.origem === "manual" || n.origem === "xml" || n.origem === "pdf") {
      mergedNotasMap.set(n.id, n);
    }
  }
  const mergedProducts = uniquePurchases([
    ...(local.productBase?.rows ?? []),
    ...(remote.productBase?.rows ?? []),
  ]);
  const importSeen = new Set<string>();
  const mergedImports = [...(remote.supplierImports ?? []), ...(local.supplierImports ?? [])].filter((imp) => {
    const key = `${imp.data}::${imp.arquivo}`;
    if (importSeen.has(key)) return false;
    importSeen.add(key);
    return true;
  });
  const mergedYears = Array.from(new Set([...(remote.extraYears ?? []), ...(local.extraYears ?? [])])).sort((a, b) => a - b);

  return {
    notas: Array.from(mergedNotasMap.values()),
    workforces: { ...(remote.workforces ?? {}), ...(local.workforces ?? {}) },
    closings: { ...(remote.closings ?? {}), ...(local.closings ?? {}) },
    aliases: { ...(remote.aliases ?? {}), ...(local.aliases ?? {}) },
    productCategories: { ...(remote.productCategories ?? {}), ...(local.productCategories ?? {}) },
    productBase: {
      rows: mergedProducts,
      replaceXml: Boolean(local.productBase?.replaceXml || remote.productBase?.replaceXml),
    },
    supplierImports: mergedImports,
    extraYears: mergedYears,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const initialPeriod = currentYearMonth();
  const [year, setYear] = useState<number>(initialPeriod.year);
  const [month, setMonth] = useState<number>(initialPeriod.month);
  const [extraYears, setExtraYears] = useState<number[]>([]);
  const [supplierImports, setSupplierImports] = useState<SupplierImport[]>([]);
  const [notas, setNotas] = useState<NFe[]>(() => mergeNotes([]));
  const [aliases, setAliases] = useState<Record<string, string>>({});
  const [productCategories, setProductCategories] = useState<Record<string, Category>>({});
  const [loaded, setLoaded] = useState(false);
  const [workforces, setWorkforces] = useState<Partial<Record<string, Workforce>>>({});
  const [closings, setClosings] = useState<Partial<Record<string, Closing>>>({});
  const [productBase, setProductBase] = useState<{ rows: ProductPurchase[]; replaceXml: boolean }>({ rows: [], replaceXml: false });

  const [syncConfig, setSyncConfig] = useState<GoogleSheetsSyncConfig>(() => loadSyncConfig());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("loading");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const hydratingFromCloudRef = useRef(false);
  const hasCompletedInitialPullRef = useRef(false);
  const dirtyLocalRef = useRef(false);
  const lastServerUpdatedAtRef = useRef<string | null>(null);
  const lastFocusPullRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const buildRemoteState = useCallback((): RemoteAppState => ({
    notas,
    workforces,
    closings,
    aliases,
    productCategories,
    productBase,
    supplierImports,
    extraYears,
  }), [notas, workforces, closings, aliases, productCategories, productBase, supplierImports, extraYears]);

  const latestStateRef = useRef<RemoteAppState>(buildRemoteState());
  latestStateRef.current = buildRemoteState();

  const applyRemoteState = useCallback((remote: RemoteAppState) => {
    hydratingFromCloudRef.current = true;
    const nextWorkforces = remote.workforces ?? {};
    const nextNotas = Array.isArray(remote.notas)
      ? remote.notas.map((n) => (n.rateio ? n : snapshotNote(n, competenceWorkforce(noteCompetence(n) ?? "", nextWorkforces))))
      : mergeNotes([]);
    setNotas(nextNotas);
    setWorkforces(nextWorkforces);
    setClosings(remote.closings ?? {});
    setAliases(remote.aliases ?? {});
    setProductCategories(remote.productCategories ?? {});
    setProductBase(remote.productBase ?? { rows: [], replaceXml: false });
    setSupplierImports(Array.isArray(remote.supplierImports) ? remote.supplierImports : []);
    if (Array.isArray(remote.extraYears)) {
      setExtraYears(remote.extraYears.filter((y) => Number.isInteger(y) && y >= 2026));
    }
    setTimeout(() => {
      hydratingFromCloudRef.current = false;
    }, 120);
  }, []);

  const updateSyncConfig = useCallback((next: GoogleSheetsSyncConfig) => {
    const cleaned: GoogleSheetsSyncConfig = {
      webAppUrl: next.webAppUrl.trim() || DEFAULT_WEB_APP_URL,
      token: next.token.trim(),
      autoSync: true,
    };
    setSyncConfig(cleaned);
    saveSyncConfig(cleaned);
    setSyncError(null);
    setSyncStatus("idle");
  }, []);

  const pullFromCloud = useCallback(async (opts?: { silent?: boolean; configOverride?: GoogleSheetsSyncConfig }): Promise<LoadResult> => {
    const cfg = opts?.configOverride ?? syncConfig;
    syncInFlightRef.current = true;
    setSyncStatus("loading");
    setSyncError(null);
    try {
      const res = await loadFromGoogleSheets(cfg);
      if (!res.ok) {
        setSyncStatus("error");
        if (!opts?.silent) setSyncError(res.error ?? "Erro ao carregar do Google Sheets.");
        return res;
      }
      if (res.updatedAt) {
        lastServerUpdatedAtRef.current = res.updatedAt;
        setLastSyncedAt(res.updatedAt);
      }
      if (!res.empty && res.state) {
        if (dirtyLocalRef.current) {
          const merged = mergeRemoteAndLocal(res.state, latestStateRef.current);
          applyRemoteState(merged);
        } else {
          applyRemoteState(res.state);
        }
      }
      hasCompletedInitialPullRef.current = true;
      setSyncStatus("synced");
      return res;
    } finally {
      syncInFlightRef.current = false;
    }
  }, [syncConfig, applyRemoteState]);

  const pushToCloud = useCallback(
    async (
      source = "RefeitórioPro Web",
      configOverride?: GoogleSheetsSyncConfig,
      opts?: { force?: boolean },
    ): Promise<SaveResult> => {
      const cfg = configOverride ?? syncConfig;
      syncInFlightRef.current = true;
      setSyncStatus("saving");
      setSyncError(null);
      try {
        const res = await saveToGoogleSheets(cfg, latestStateRef.current, source, {
          expectedUpdatedAt: lastServerUpdatedAtRef.current,
          force: Boolean(opts?.force),
        });

        if (res.conflict && !opts?.force) {
          const fresh = await loadFromGoogleSheets(cfg);
          if (fresh.ok && !fresh.empty && fresh.state) {
            const merged = mergeRemoteAndLocal(fresh.state, latestStateRef.current);
            applyRemoteState(merged);
            lastServerUpdatedAtRef.current = fresh.updatedAt ?? res.serverUpdatedAt ?? null;
            const retry = await saveToGoogleSheets(cfg, merged, `${source} (mesclado)`, {
              expectedUpdatedAt: lastServerUpdatedAtRef.current,
            });
            if (retry.ok) {
              if (retry.updatedAt) {
                lastServerUpdatedAtRef.current = retry.updatedAt;
                setLastSyncedAt(retry.updatedAt);
              }
              dirtyLocalRef.current = false;
              setSyncStatus("synced");
              return retry;
            }
            setSyncStatus("error");
            setSyncError(retry.error ?? "Conflito de sincronização. Tente novamente.");
            return retry;
          }
        }

        if (!res.ok) {
          setSyncStatus("error");
          setSyncError(res.error ?? "Erro ao salvar no Google Sheets.");
          return res;
        }

        if (res.updatedAt) {
          lastServerUpdatedAtRef.current = res.updatedAt;
          setLastSyncedAt(res.updatedAt);
        }
        dirtyLocalRef.current = false;
        hasCompletedInitialPullRef.current = true;
        setSyncStatus("synced");
        return res;
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [syncConfig, applyRemoteState],
  );

  const testCloudConnection = useCallback(async (configOverride?: GoogleSheetsSyncConfig): Promise<PingResult> => {
    const cfg = configOverride ?? syncConfig;
    setSyncStatus("loading");
    setSyncError(null);
    const res = await pingGoogleSheets(cfg);
    if (!res.ok) {
      setSyncStatus("error");
      setSyncError(res.error ?? "Falha no teste de conexão.");
    } else {
      if (res.updatedAt) {
        lastServerUpdatedAtRef.current = res.updatedAt;
        setLastSyncedAt(res.updatedAt);
      }
      setSyncStatus("synced");
    }
    return res;
  }, [syncConfig]);

  // 1. Hidratação inicial do cache local (instantânea) + leitura obrigatória do servidor Google Sheets
  useEffect(() => {
    let parsedWorkforces: Partial<Record<string, Workforce>> = {};
    try {
      const rawImport = localStorage.getItem(SUPPLIER_IMPORTS_KEY);
      if (rawImport) setSupplierImports(JSON.parse(rawImport));
      const rawLedger = localStorage.getItem(LEDGER_KEY);
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (rawLedger) {
        const parsed = JSON.parse(rawLedger);
        if (Array.isArray(parsed)) setNotas(parsed);
      } else if (legacy) {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) setNotas(mergeNotes(parsed));
      }
      const rawAliases = localStorage.getItem(ALIAS_KEY);
      if (rawAliases) setAliases(JSON.parse(rawAliases));
      const rawCats = localStorage.getItem(CATEGORY_KEY);
      if (rawCats) setProductCategories(JSON.parse(rawCats));
      const rawWorkforces = localStorage.getItem(WORKFORCE_KEY);
      if (rawWorkforces) {
        parsedWorkforces = JSON.parse(rawWorkforces);
        setWorkforces(parsedWorkforces);
      }
      const rawClosings = localStorage.getItem(CLOSING_KEY);
      if (rawClosings) setClosings(JSON.parse(rawClosings));
      const rawProducts = localStorage.getItem(PRODUCT_KEY);
      if (rawProducts) setProductBase(JSON.parse(rawProducts));
      const rawYears = localStorage.getItem(EXTRA_YEARS_KEY);
      if (rawYears) {
        const parsedYears = JSON.parse(rawYears);
        if (Array.isArray(parsedYears)) setExtraYears(parsedYears.filter((y) => Number.isInteger(y) && y >= 2026));
      }
    } catch {}
    setNotas((prev) => prev.map((n) => (n.rateio ? n : snapshotNote(n, competenceWorkforce(noteCompetence(n) ?? "", parsedWorkforces)))));
    setLoaded(true);

    const cfg = loadSyncConfig();
    setSyncConfig(cfg);
    void pullFromCloud({ silent: true, configOverride: cfg });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Atualização automática ao voltar para a aba em qualquer dispositivo
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!hasCompletedInitialPullRef.current || dirtyLocalRef.current || syncInFlightRef.current) return;
      const now = Date.now();
      if (now - lastFocusPullRef.current < 15000) return;
      lastFocusPullRef.current = now;
      void pullFromCloud({ silent: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pullFromCloud]);

  // 3. Persistência local imediata + gravação automática segura no Google Sheets
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(SUPPLIER_IMPORTS_KEY, JSON.stringify(supplierImports));
      localStorage.setItem(LEDGER_KEY, JSON.stringify(notas));
      localStorage.setItem(ALIAS_KEY, JSON.stringify(aliases));
      localStorage.setItem(CATEGORY_KEY, JSON.stringify(productCategories));
      localStorage.setItem(WORKFORCE_KEY, JSON.stringify(workforces));
      localStorage.setItem(CLOSING_KEY, JSON.stringify(closings));
      localStorage.setItem(PRODUCT_KEY, JSON.stringify(productBase));
      localStorage.setItem(EXTRA_YEARS_KEY, JSON.stringify(extraYears));
    } catch {}

    if (!hasCompletedInitialPullRef.current || !dirtyLocalRef.current || hydratingFromCloudRef.current) {
      return;
    }

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      void pushToCloud("Auto-sync RefeitórioPro");
    }, 1200);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [notas, aliases, productCategories, workforces, closings, productBase, supplierImports, extraYears, loaded, pushToCloud]);

  const markDirty = () => {
    dirtyLocalRef.current = true;
  };

  const availableYears = useMemo(() => {
    const nowYear = currentYearMonth().year;
    const set = new Set<number>([2026, nowYear, nowYear + 1, year, ...extraYears]);
    for (const n of notas) {
      const comp = noteCompetence(n);
      if (comp) {
        const y = Number(comp.slice(0, 4));
        if (Number.isInteger(y) && y >= 2026) set.add(y);
      }
    }
    for (const k of Object.keys(workforces)) {
      if (k.includes(".")) {
        const y = Number(k.slice(0, 4));
        if (Number.isInteger(y) && y >= 2026) set.add(y);
      }
    }
    for (const k of Object.keys(closings)) {
      if (k.includes(".")) {
        const y = Number(k.slice(0, 4));
        if (Number.isInteger(y) && y >= 2026) set.add(y);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [year, extraYears, notas, workforces, closings]);

  const addYear = useCallback((nextYear: number) => {
    if (!Number.isInteger(nextYear) || nextYear < 2026 || nextYear > 2100) return;
    markDirty();
    setExtraYears((prev) => (prev.includes(nextYear) ? prev : [...prev, nextYear].sort((a, b) => a - b)));
  }, []);

  const storageKeyForMonth = (m: number, targetYear: number) =>
    targetYear === 2026 ? String(m) : competenceKey(targetYear, m);

  const setTotalHeads = (monthIndex: number, value: number, targetYear = year) => {
    markDirty();
    const key = storageKeyForMonth(monthIndex, targetYear);
    setWorkforces((prev) => {
      const current = getWorkforce(monthIndex, prev, targetYear);
      const difference = nonnegativeInteger(value) - current.heads.reduce((sum, n) => sum + n, 0);
      const index = current.heads.reduce((largest, n, i) => (n > (current.heads[largest] ?? 0) ? i : largest), 0);
      return { ...prev, [key]: { ...current, informado: true, heads: current.heads.map((n, i) => (i === index ? Math.max(0, n + difference) : n)) } };
    });
  };

  const setProductCategory = useCallback((macro: string, category: Category) => {
    markDirty();
    const key = canonicalKey(macro, aliases);
    setProductCategories((prev) => ({ ...prev, [key]: category }));
    setNotas((prev) =>
      prev.map((nota) => {
        if (!nota.itens.length) return nota;
        let changed = false;
        const nextItens = nota.itens.map((item) => {
          if (canonicalKey(item.macro ?? item.descricao, aliases) === key && item.categoria !== category) {
            changed = true;
            return { ...item, categoria: category };
          }
          return item;
        });
        return changed ? { ...nota, itens: nextItens } : nota;
      }),
    );
    setProductBase((prev) => ({
      ...prev,
      rows: prev.rows.map((row) =>
        canonicalKey(row.macro, aliases) === key ? { ...row, categoria: category } : row,
      ),
    }));
  }, [aliases]);

  const competenceKeys = useMemo(() => {
    const allYearMonths = availableYears.flatMap((y) =>
      Array.from({ length: 12 }, (_, m) => competenceKey(y, m)),
    );
    return [
      ...new Set([
        ...allYearMonths,
        ...Object.keys(workforces).filter((k) => k.includes(".")),
        ...notas.map((n) => noteCompetence(n)).filter((k): k is string => !!k),
      ]),
    ].sort();
  }, [availableYears, workforces, notas]);

  const activeCompetence = competenceKey(year, month);

  return (
    <C.Provider value={{
      year,
      setYear,
      availableYears,
      addYear,
      month,
      setMonth,
      activeCompetence,
      notas,
      competenceWorkforce: (key) => competenceWorkforce(key, workforces),
      competenceKeys,
      saveWorkforce: (key, w, recalculate) => {
        markDirty();
        const keyYear = Number(key.slice(0, 4));
        if (Number.isInteger(keyYear) && keyYear >= 2026) {
          setExtraYears((prev) => (prev.includes(keyYear) ? prev : [...prev, keyYear].sort((a, b) => a - b)));
        }
        setWorkforces((prev) => ({ ...prev, [key.startsWith("2026.") ? String(Number(key.slice(5)) - 1) : key]: w }));
        setNotas((prev) => saveWorkforceNotes(prev, key, w, recalculate));
      },
      supplierImports,
      importSuppliers: (rows, arquivo) => {
        markDirty();
        setNotas((prev) => reconcileSuppliers(rows, prev).map((n) => (n.rateio ? n : snapshotNote(n, competenceWorkforce(noteCompetence(n) ?? "", workforces)))));
        setSupplierImports((prev) => [...prev, { rows, arquivo, data: new Date().toISOString() }]);
      },
      addNotas: (incoming) => {
        markDirty();
        setNotas((prev) => mergeNotes(incoming.map((n) => snapshotNote(n, competenceWorkforce(noteCompetence(n) ?? "", workforces))), prev));
      },
      updateNota: (note) => {
        markDirty();
        setNotas((prev) => prev.map((n) => (n.id === note.id ? (n.valorTotal === note.valorTotal && noteCompetence(n) === noteCompetence(note) ? { ...note, ...(n.rateio ? { rateio: n.rateio, rateioGravadoEm: n.rateioGravadoEm ?? "" } : {}) } : snapshotNote(note, competenceWorkforce(noteCompetence(note) ?? "", workforces))) : n)));
      },
      removeNota: (id) => {
        markDirty();
        setNotas((prev) => prev.filter((n) => n.id !== id));
      },
      resetData: () => {
        markDirty();
        setNotas(mergeNotes([]).map((n) => snapshotNote(n, competenceWorkforce(noteCompetence(n) ?? "", {}))));
        setWorkforces({});
        setSupplierImports([]);
        setClosings({});
        setAliases({});
        setProductCategories({});
        setExtraYears([]);
        setProductBase({ rows: [], replaceXml: false });
      },
      products: productBase.rows,
      productsReplaceXml: productBase.replaceXml,
      saveProducts: (rows, replace) => {
        markDirty();
        setProductBase((prev) => ({ rows: uniquePurchases(replace ? rows : [...prev.rows, ...rows]), replaceXml: replace || prev.replaceXml }));
      },
      workforce: (m, targetYear = year) => getWorkforce(m, workforces, targetYear),
      setHead: (m, index, value, targetYear = year) => {
        markDirty();
        const key = storageKeyForMonth(m, targetYear);
        setWorkforces((prev) => {
          const current = getWorkforce(m, prev, targetYear);
          return { ...prev, [key]: { ...current, informado: true, heads: current.heads.map((n, i) => (i === index ? nonnegativeInteger(value) : n)) } };
        });
      },
      setTotalHeads,
      setDays: (m, value, targetYear = year) => {
        markDirty();
        const key = storageKeyForMonth(m, targetYear);
        setWorkforces((prev) => ({ ...prev, [key]: { ...getWorkforce(m, prev, targetYear), informado: true, diasUteis: nonnegativeInteger(value) } }));
      },
      closings,
      setClosing: (m, c, targetYear = year) => {
        markDirty();
        const key = storageKeyForMonth(m, targetYear);
        setClosings((prev) => ({ ...prev, [key]: { fechado: false, ...prev[key], ...c } }));
      },
      aliases,
      setAlias: (origem, padrao) => {
        markDirty();
        setAliases((prev) => {
          const next = { ...prev };
          if (padrao && padrao !== origem) next[origem] = padrao; else delete next[origem];
          return next;
        });
      },
      removeAlias: (origem) => {
        markDirty();
        setAliases((prev) => { const next = { ...prev }; delete next[origem]; return next; });
      },
      productCategories,
      setProductCategory,
      syncConfig,
      updateSyncConfig,
      syncStatus,
      lastSyncedAt,
      syncError,
      pullFromCloud,
      pushToCloud,
      testCloudConnection,
    }}>
      {children}
    </C.Provider>
  );
}

export function useApp() {
  const context = useContext(C);
  if (!context) throw new Error("useApp fora do provider");
  return context;
}
