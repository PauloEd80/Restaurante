import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_WEB_APP_URL,
  loadFromGoogleSheets,
  loadSyncConfig,
  pingGoogleSheets,
  saveSyncConfig,
  saveToGoogleSheets,
  type RemoteAppState,
} from "@/lib/google-sheets-sync";

const emptyState: RemoteAppState = {
  notas: [],
  workforces: {},
  closings: {},
  aliases: {},
  productCategories: {},
  productBase: { rows: [], replaceXml: false },
  supplierImports: [],
};

describe("google-sheets-sync", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sempre inicia conectado com a URL padrão e autoSync ativo", () => {
    const loaded = loadSyncConfig();
    expect(loaded.webAppUrl).toBe(DEFAULT_WEB_APP_URL);
    expect(loaded.autoSync).toBe(true);
  });

  it("persiste e recupera configuração de sincronização mantendo autoSync sempre ativo", () => {
    saveSyncConfig({
      webAppUrl: "  https://script.google.com/macros/s/demo/exec  ",
      token: " segredo ",
      autoSync: false,
    });

    const loaded = loadSyncConfig();
    expect(loaded).toEqual({
      webAppUrl: "https://script.google.com/macros/s/demo/exec",
      token: "segredo",
      autoSync: true,
    });
  });

  it("envia GET com action=ping e token na query string", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, spreadsheetName: "RefeitórioPro" }), { status: 200 }),
    );

    const res = await pingGoogleSheets({
      webAppUrl: "https://script.google.com/macros/s/demo/exec",
      token: "abc123",
      autoSync: true,
    });

    expect(res.ok).toBe(true);
    expect(res.spreadsheetName).toBe("RefeitórioPro");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain("action=ping");
    expect(calledUrl).toContain("token=abc123");
  });

  it("carrega estado remoto via GET action=load", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, empty: false, updatedAt: "2026-12-24T12:00:00Z", state: emptyState }), { status: 200 }),
    );

    const res = await loadFromGoogleSheets({
      webAppUrl: "https://script.google.com/macros/s/demo/exec",
      token: "",
      autoSync: true,
    });

    expect(res.ok).toBe(true);
    expect(res.empty).toBe(false);
    expect(res.state?.notas).toEqual([]);
  });

  it("salva estado remoto via POST com text/plain e envia expectedUpdatedAt para proteção contra sobrescrita", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, updatedAt: "2026-12-24T12:05:00Z" }), { status: 200 }),
    );

    const res = await saveToGoogleSheets(
      { webAppUrl: "https://script.google.com/macros/s/demo/exec", token: "tk", autoSync: true },
      emptyState,
      "Teste Unitário",
      { expectedUpdatedAt: "2026-12-24T12:00:00Z" },
    );

    expect(res.ok).toBe(true);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("text/plain;charset=utf-8");
    const parsedBody = JSON.parse(String(init?.body));
    expect(parsedBody.action).toBe("save");
    expect(parsedBody.token).toBe("tk");
    expect(parsedBody.source).toBe("Teste Unitário");
    expect(parsedBody.expectedUpdatedAt).toBe("2026-12-24T12:00:00Z");
    expect(parsedBody.force).toBe(false);
  });
});
