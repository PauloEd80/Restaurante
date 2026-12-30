import { useEffect, useState } from "react";
import { Cloud, CloudUpload, CloudDownload, CheckCircle2, AlertCircle, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/lib/store";
import { DEFAULT_SPREADSHEET_URL, DEFAULT_WEB_APP_URL } from "@/lib/google-sheets-sync";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const [url, setUrl] = useState(syncConfig.webAppUrl || DEFAULT_WEB_APP_URL);
  const [token, setToken] = useState(syncConfig.token);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setUrl(syncConfig.webAppUrl || DEFAULT_WEB_APP_URL);
      setToken(syncConfig.token);
    }
  }, [open, syncConfig]);

  const effectiveConfig = () => ({
    webAppUrl: url.trim() || DEFAULT_WEB_APP_URL,
    token: token.trim(),
    autoSync: true,
  });

  const handleSaveConfig = () => {
    updateSyncConfig(effectiveConfig());
    toast.success("Configuração do servidor atualizada.");
  };

  const handleTest = async () => {
    setBusy(true);
    const cfg = effectiveConfig();
    updateSyncConfig(cfg);
    const res = await testCloudConnection(cfg);
    setBusy(false);
    if (res.ok) {
      toast.success(`Servidor online: ${res.spreadsheetName ?? "Google Sheets"}`);
    } else {
      toast.error(res.error ?? "Não foi possível conectar ao servidor.");
    }
  };

  const handlePull = async () => {
    setBusy(true);
    const cfg = effectiveConfig();
    updateSyncConfig(cfg);
    const res = await pullFromCloud({ silent: false, configOverride: cfg });
    setBusy(false);
    if (res.ok) {
      toast.success(res.empty ? "Servidor conectado, ainda sem estado salvo." : "Dados atualizados do servidor com sucesso!");
    } else {
      toast.error(res.error ?? "Erro ao atualizar dados do servidor.");
    }
  };

  const handlePush = async () => {
    setBusy(true);
    const cfg = effectiveConfig();
    updateSyncConfig(cfg);
    const res = await pushToCloud("Sincronização manual", cfg);
    setBusy(false);
    if (res.ok) {
      toast.success("Alterações salvas no servidor (Google Sheets)!");
    } else {
      toast.error(res.error ?? "Erro ao salvar alterações no servidor.");
    }
  };

  const statusMeta = {
    unconfigured: { label: "Conectando...", icon: Loader2, variant: "secondary" as const },
    idle: { label: "Servidor", icon: Cloud, variant: "outline" as const },
    loading: { label: "Atualizando...", icon: Loader2, variant: "secondary" as const },
    saving: { label: "Salvando...", icon: Loader2, variant: "secondary" as const },
    synced: { label: "Sincronizado", icon: CheckCircle2, variant: "secondary" as const },
    error: { label: "Sem conexão", icon: AlertCircle, variant: "destructive" as const },
  }[syncStatus];

  const StatusIcon = statusMeta.icon;
  const spinning = syncStatus === "loading" || syncStatus === "saving" || syncStatus === "unconfigured";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 bg-card" title="Status da sincronização com o servidor (Google Sheets)">
          <StatusIcon className={`size-4 ${spinning ? "animate-spin" : ""}`} />
          <span className="hidden md:inline">{statusMeta.label}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle>Servidor em Nuvem · Google Sheets</DialogTitle>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          </div>
          <DialogDescription>
            Todas as alterações são salvas automaticamente na planilha do Google Drive e atualizadas entre dispositivos com proteção contra sobrescrita.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {lastSyncedAt && (
            <p className="text-xs text-muted-foreground">
              Última sincronização com o servidor: <strong>{new Date(lastSyncedAt).toLocaleString("pt-BR")}</strong>
            </p>
          )}

          {syncError && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              {syncError}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handlePull} disabled={busy}>
              <CloudDownload className="mr-1.5 size-4" />
              Atualizar do servidor
            </Button>
            <Button type="button" size="sm" onClick={handlePush} disabled={busy}>
              <CloudUpload className="mr-1.5 size-4" />
              Salvar agora
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleTest} disabled={busy}>
              Testar conexão
            </Button>
          </div>

          <details className="rounded-lg border p-3 text-xs">
            <summary className="cursor-pointer font-medium text-muted-foreground">
              Configurações avançadas do servidor
            </summary>
            <div className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="gas-url" className="text-xs">URL do Web App (Google Apps Script)</Label>
                <Input
                  id="gas-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gas-token" className="text-xs">Token de segurança (opcional)</Label>
                <Input
                  id="gas-token"
                  type="password"
                  placeholder="Preencha apenas se definiu SYNC_TOKEN no Apps Script"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="text-xs"
                />
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={handleSaveConfig} disabled={busy}>
                Salvar URL / Token
              </Button>
            </div>
          </details>

          <div className="border-t pt-3 text-xs text-muted-foreground">
            <a
              href={DEFAULT_SPREADSHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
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
