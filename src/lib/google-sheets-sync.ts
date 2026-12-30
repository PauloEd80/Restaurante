import type { NFe } from "./nfe";
import type { Category, Workforce } from "./data";
import type { ProductPurchase } from "./produtos";
import type { SupplierMonth } from "./fornecedor-planilha";

export const DEFAULT_SPREADSHEET_ID = "1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E";
export const DEFAULT_SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit`;
export const DEFAULT_WEB_APP_URL =
  "https://script.google.com/macros/s/AKfycbz7i4cIg8mzUCpT-FVToh487JOCPfxNGYzSAJdhdJD1AyeGT4VP3jeAkTzwSs0Qc7ifjQ/exec";

export interface PersistedClosing {
  fechado: boolean;
  netfoods?: number;
  mantimentos?: number;
}

export interface PersistedSupplierImport {
  arquivo: string;
  data: string;
  rows: SupplierMonth[];
}

export interface RemoteAppState {
  notas: NFe[];
  workforces: Partial<Record<string, Workforce>>;
  closings: Partial<Record<string, PersistedClosing>>;
  aliases: Record<string, string>;
  productCategories?: Record<string, Category>;
  productBase: { rows: ProductPurchase[]; replaceXml: boolean };
  supplierImports: PersistedSupplierImport[];
  extraYears?: number[];
}

export interface GoogleSheetsSyncConfig {
  webAppUrl: string;
  token: string;
  autoSync: boolean;
}

export type SyncStatus = "unconfigured" | "idle" | "loading" | "saving" | "synced" | "error";

export interface PingResult {
  ok: boolean;
  spreadsheetId?: string;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  updatedAt?: string | null;
  totalChunks?: number;
  error?: string;
}

export interface LoadResult {
  ok: boolean;
  empty?: boolean;
  updatedAt?: string | null;
  state?: RemoteAppState | null;
  error?: string;
}

export interface SaveResult {
  ok: boolean;
  conflict?: boolean;
  serverUpdatedAt?: string | null;
  updatedAt?: string;
  counts?: Record<string, number>;
  error?: string;
}

export interface SaveOptions {
  expectedUpdatedAt?: string | null;
  force?: boolean;
}

const CONFIG_STORAGE_KEY = "rc-google-sheets-sync-config-v1";
const REQUEST_TIMEOUT_MS = 20000;

export function getEnvDefaultConfig(): GoogleSheetsSyncConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return {
    webAppUrl: env.VITE_GOOGLE_APPS_SCRIPT_URL?.trim() || DEFAULT_WEB_APP_URL,
    token: (env.VITE_GOOGLE_APPS_SCRIPT_TOKEN ?? "").trim(),
    autoSync: true,
  };
}

export function loadSyncConfig(): GoogleSheetsSyncConfig {
  const fallback = getEnvDefaultConfig();
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GoogleSheetsSyncConfig>;
    return {
      webAppUrl: typeof parsed.webAppUrl === "string" && parsed.webAppUrl.trim() ? parsed.webAppUrl.trim() : fallback.webAppUrl,
      token: typeof parsed.token === "string" ? parsed.token.trim() : fallback.token,
      autoSync: true,
    };
  } catch {
    return fallback;
  }
}

export function saveSyncConfig(config: GoogleSheetsSyncConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CONFIG_STORAGE_KEY,
      JSON.stringify({
        webAppUrl: config.webAppUrl.trim() || DEFAULT_WEB_APP_URL,
        token: config.token.trim(),
        autoSync: true,
      }),
    );
  } catch {
    // Ignora falhas de quota/modo privado
  }
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: "follow" });
  } finally {
    clearTimeout(timer);
  }
}

function buildActionUrl(baseUrl: string, action: "ping" | "load", token?: string): string {
  const url = new URL(baseUrl.trim());
  url.searchParams.set("action", action);
  if (token?.trim()) url.searchParams.set("token", token.trim());
  url.searchParams.set("_t", String(Date.now()));
  return url.toString();
}

export async function pingGoogleSheets(config: GoogleSheetsSyncConfig): Promise<PingResult> {
  const url = config.webAppUrl.trim() || DEFAULT_WEB_APP_URL;
  try {
    const res = await fetchWithTimeout(buildActionUrl(url, "ping", config.token), {
      method: "GET",
    });
    if (!res.ok) return { ok: false, error: `Erro HTTP ${res.status} ao contatar o Google Apps Script.` };
    return (await res.json()) as PingResult;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Falha ao conectar com o Google Apps Script." };
  }
}

export async function loadFromGoogleSheets(config: GoogleSheetsSyncConfig): Promise<LoadResult> {
  const url = config.webAppUrl.trim() || DEFAULT_WEB_APP_URL;
  try {
    const res = await fetchWithTimeout(buildActionUrl(url, "load", config.token), {
      method: "GET",
    });
    if (!res.ok) return { ok: false, error: `Erro HTTP ${res.status} ao ler a planilha.` };
    return (await res.json()) as LoadResult;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Falha ao carregar dados da planilha." };
  }
}

export async function saveToGoogleSheets(
  config: GoogleSheetsSyncConfig,
  state: RemoteAppState,
  source = "RefeitórioPro Web",
  options?: SaveOptions,
): Promise<SaveResult> {
  const url = config.webAppUrl.trim() || DEFAULT_WEB_APP_URL;
  try {
    // text/plain evita preflight CORS (OPTIONS), que o Google Apps Script não suporta.
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "save",
        token: config.token.trim() || undefined,
        source,
        expectedUpdatedAt: options?.expectedUpdatedAt ?? null,
        force: Boolean(options?.force),
        state,
      }),
    });
    if (!res.ok) return { ok: false, error: `Erro HTTP ${res.status} ao gravar na planilha.` };
    return (await res.json()) as SaveResult;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Falha ao salvar dados na planilha." };
  }
}
