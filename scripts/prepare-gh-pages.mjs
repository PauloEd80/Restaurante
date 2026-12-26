import fs from "node:fs";
import path from "node:path";

/**
 * Prepara o diretório de saída estático para publicação no GitHub Pages:
 * 1. Localiza o artefato SPA gerado pelo Vite/TanStack Start (dist/client ou dist);
 * 2. Garante index.html (copiando _shell.html quando aplicável) e gera 404.html para
 *    que o recarregamento direto em qualquer rota (/anual, /nfe, /precos etc.) funcione;
 * 3. Grava o arquivo .nojekyll para preservar assets com prefixo "_".
 */
const candidates = [
  path.resolve("dist/client"),
  path.resolve(".output/public"),
  path.resolve("dist"),
];

const targetDir = candidates.find((dir) => fs.existsSync(dir));
if (!targetDir) {
  console.error("[prepare-gh-pages] Nenhum diretório de build encontrado em:", candidates.join(", "));
  process.exit(1);
}

const indexPath = path.join(targetDir, "index.html");
const shellPath = path.join(targetDir, "_shell.html");
const notFoundPath = path.join(targetDir, "404.html");
const noJekyllPath = path.join(targetDir, ".nojekyll");

if (!fs.existsSync(indexPath) && fs.existsSync(shellPath)) {
  fs.copyFileSync(shellPath, indexPath);
  console.log("[prepare-gh-pages] _shell.html copiado para index.html");
}

if (fs.existsSync(indexPath)) {
  fs.copyFileSync(indexPath, notFoundPath);
  console.log("[prepare-gh-pages] 404.html gerado para fallback SPA em:", targetDir);
} else {
  console.warn("[prepare-gh-pages] Aviso: index.html não encontrado em:", targetDir);
}

fs.writeFileSync(noJekyllPath, "");
console.log("[prepare-gh-pages] .nojekyll gravado em:", targetDir);
