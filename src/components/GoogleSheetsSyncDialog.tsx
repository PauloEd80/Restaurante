import { useEffect, useState } from "react";
import { Cloud, CloudOff, CloudUpload, CloudDownload, CheckCircle2, AlertCircle, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/lib/store";
import { DEFAULT_SPREADSHEET_URL } from "@/lib/google-sheets-sync";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

export function GoogleSheetsSyncDialog() {
  const {
    syncConfig,
    updateSyncConfig,
    syncStatus,
    lastSyncedAt,
    syncError,
    pullFromCloud,
    pushToCloud,
    testCloudConnection,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(syncConfig.webAppUrl);
  const [token, setToken] = useState(syncConfig.token);
  const [autoSync, setAutoSync] = useState(syncConfig.autoSync);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setUrl(syncConfig.webAppUrl);
      setToken(syncConfig.token);
      setAutoSync(syncConfig.autoSync);
    }
  }, [open, syncConfig]);

  const handleSaveConfig = () => {
    updateSyncConfig({ webAppUrl: url.trim(), token: token.trim(), autoSync });
    toast.success("Configuração do Google Sheets salva neste navegador.");
  };

  const handleTest = async () => {
    setBusy(true);
    updateSyncConfig({ webAppUrl: url.trim(), token: token.trim(), autoSync });
    const res = await testCloudConnection({ webAppUrl: url.trim(), token: token.trim(), autoSync });
    setBusy(false);
    if (res.ok) {
      toast.success(`Conectado à planilha: ${res.spreadsheetName ?? "Google Sheets"}`);
    } else {
      toast.error(res.error ?? "Não foi possível conectar ao Google Apps Script.");
    }
  };

  const handlePull = async () => {
    setBusy(true);
    updateSyncConfig({ webAppUrl: url.trim(), token: token.trim(), autoSync });
    const res = await pullFromCloud({ silent: false, configOverride: { webAppUrl: url.trim(), token: token.trim(), autoSync } });
    setBusy(false);
    if (res.ok) {
      toast.success(res.empty ? "Planilha conectada, ainda sem estado salvo. Use 'Salvar na planilha' para enviar a base inicial." : "Dados carregados do Google Sheets com sucesso!");
    } else {
      toast.error(res.error ?? "Erro ao carregar dados do Google Sheets.");
    }
  };

  const handlePush = async () => {
    setBusy(true);
    updateSyncConfig({ webAppUrl: url.trim(), token: token.trim(), autoSync });
    const res = await pushToCloud("Sincronização manual", { webAppUrl: url.trim(), token: token.trim(), autoSync });
    setBusy(false);
    if (res.ok) {
      toast.success("Alterações salvas no Google Sheets!");
    } else {
      toast.error(res.error ?? "Erro ao salvar alterações no Google Sheets.");
    }
  };

  const statusMeta = {
    unconfigured: { label: "Local", icon: CloudOff, variant: "outline" as const },
    idle: { label: "Sheets", icon: Cloud, variant: "outline" as const },
    loading: { label: "Carregando...", icon: Loader2, variant: "secondary" as const },
    saving: { label: "Salvando...", icon: Loader2, variant: "secondary" as const },
    synced: { label: "Sincronizado", icon: CheckCircle2, variant: "secondary" as const },
    error: { label: "Erro Sync", icon: AlertCircle, variant: "destructive" as const },
  }[syncStatus];

  const StatusIcon = statusMeta.icon;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 bg-card" title="Sincronização com Google Sheets (Drive)">
          <StatusIcon className={`size-4 ${syncStatus === "loading" || syncStatus === "saving" ? "animate-spin" : ""}`} />
          <span className="hidden md:inline">{statusMeta.label}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2">
            <span>Banco de Dados · Google Sheets</span>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          </DialogTitle>
          <DialogDescription>
            Vincule a URL do Web App do Google Apps Script para ler e gravar automaticamente todas as alterações na sua planilha do Google Drive.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="gas-url">URL do Web App (Google Apps Script)</Label>
            <Input
              id="gas-url"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gas-token">Token de segurança (opcional)</Label>
            <Input
              id="gas-token"
              type="password"
              placeholder="Preencha apenas se definiu SYNC_TOKEN no Apps Script"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <div className="text-sm font-medium">Sincronização automática</div>
              <div className="text-xs text-muted-foreground">
                Salva na planilha do Drive automaticamente após cada alteração.
              </div>
            </div>
            <Switch checked={autoSync} onCheckedChange={setAutoSync} />
          </div>

          {lastSyncedAt && (
            <p className="text-xs text-muted-foreground">
              Última sincronização: {new Date(lastSyncedAt).toLocaleString("pt-BR")}
            </p>
          )}

          {syncError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
              {syncError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={handleSaveConfig} disabled={busy}>
              Salvar configuração
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleTest} disabled={busy || !url.trim()}>
              Testar conexão
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handlePull} disabled={busy || !url.trim()}>
              <CloudDownload className="mr-1.5 size-4" />
              Carregar do Drive
            </Button>
            <Button type="button" size="sm" onClick={handlePush} disabled={busy || !url.trim()}>
              <CloudUpload className="mr-1.5 size-4" />
              Salvar na planilha
            </Button>
          </div>

          <div className="border-t pt-3 text-xs text-muted-foreground">
            <a
              href={DEFAULT_SPREADSHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              Abrir planilha banco de dados no Google Drive
              <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
