/**
 * RefeitórioPro — Backend de Persistência em Google Sheets (Google Apps Script)
 * Compatível com runtime V8 e legado (Rhino).
 * Inclui trava de versão (optimistic concurrency) para impedir sobrescrita acidental.
 *
 * Planilha vinculada no Google Drive:
 * https://docs.google.com/spreadsheets/d/1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E/edit
 */

var DEFAULT_SPREADSHEET_ID = "1rnXfDA_DhBG52E5nRxGeucmvz6SIwCZ8iFjsq2rgl4E";
var SCHEMA_VERSION = "1.1.0";
var MAX_CHUNK_SIZE = 45000;

var TABS = {
  CONFIG: "Config_Resumo",
  CENTERS: "Centros_Custo",
  WORKFORCE: "Efetivo_Mensal",
  NOTES: "Lancamentos_NFe",
  CLOSINGS: "Fechamentos",
  PRODUCTS: "Produtos",
  ALIASES: "Aliases",
  IMPORTS: "Historico_Importacoes",
  STATE: "Estado_JSON"
};

function getSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  var propId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  return SpreadsheetApp.openById(propId || DEFAULT_SPREADSHEET_ID);
}

function getOrCreateSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  }
  return sheet;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized_(incomingToken) {
  var expected = PropertiesService.getScriptProperties().getProperty("SYNC_TOKEN");
  if (!expected) return true;
  return String(incomingToken || "") === String(expected);
}

function readConfigMap_(ss) {
  var sheet = ss.getSheetByName(TABS.CONFIG);
  var map = {};
  if (!sheet) return map;
  var lastRow = Math.min(sheet.getLastRow(), 20);
  if (lastRow < 2) return map;
  var rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i][0] || "").trim();
    if (k) map[k] = rows[i][1];
  }
  return map;
}

function updateConfigKeys_(ss, updates) {
  var sheet = getOrCreateSheet_(ss, TABS.CONFIG, ["Chave", "Valor"]);
  var lastRow = Math.max(sheet.getLastRow(), 7);
  var rawKeys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  var keys = [];
  for (var i = 0; i < rawKeys.length; i++) {
    keys.push(String(rawKeys[i][0] || "").trim());
  }

  var updateNames = Object.keys(updates);
  for (var j = 0; j < updateNames.length; j++) {
    var key = updateNames[j];
    var idx = keys.indexOf(key);
    if (idx >= 0) {
      sheet.getRange(idx + 2, 2).setValue(updates[key]);
    } else {
      var nextRow = keys.length + 2;
      sheet.getRange(nextRow, 1, 1, 2).setValues([[key, updates[key]]]);
      keys.push(key);
    }
  }
}

function writeTable_(ss, tabName, headers, rows) {
  var sheet = getOrCreateSheet_(ss, tabName, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var numCols = Math.max(sheet.getLastColumn(), headers.length);
    sheet.getRange(2, 1, lastRow - 1, numCols).clearContent();
  }
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (!isAuthorized_(params.token)) {
      return jsonResponse_({ ok: false, error: "Token de sincronização inválido." });
    }

    var action = String(params.action || "load").toLowerCase();
    var ss = getSpreadsheet_();
    var config = readConfigMap_(ss);

    if (action === "ping") {
      return jsonResponse_({
        ok: true,
        schemaVersion: SCHEMA_VERSION,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        updatedAt: config.ultima_sincronizacao ? String(config.ultima_sincronizacao) : null,
        totalChunks: Number(config.total_chunks_estado || 0)
      });
    }

    if (action === "load") {
      var stateSheet = ss.getSheetByName(TABS.STATE);
      if (!stateSheet || stateSheet.getLastRow() < 2) {
        return jsonResponse_({
          ok: true,
          empty: true,
          schemaVersion: SCHEMA_VERSION,
          spreadsheetId: ss.getId(),
          updatedAt: config.ultima_sincronizacao ? String(config.ultima_sincronizacao) : null,
          state: null
        });
      }

      var rawRows = stateSheet.getRange(2, 1, stateSheet.getLastRow() - 1, 3).getValues();
      rawRows.sort(function (a, b) {
        return Number(a[0]) - Number(b[0]);
      });

      var parts = [];
      for (var i = 0; i < rawRows.length; i++) {
        parts.push(String(rawRows[i][2] || ""));
      }
      var joined = parts.join("");

      if (!joined) {
        return jsonResponse_({
          ok: true,
          empty: true,
          schemaVersion: SCHEMA_VERSION,
          spreadsheetId: ss.getId(),
          updatedAt: config.ultima_sincronizacao ? String(config.ultima_sincronizacao) : null,
          state: null
        });
      }

      var parsedState = JSON.parse(joined);
      var rowUpdatedAt = rawRows[0][1] ? String(rawRows[0][1]) : null;
      var cfgUpdatedAt = config.ultima_sincronizacao ? String(config.ultima_sincronizacao) : null;
      return jsonResponse_({
        ok: true,
        empty: false,
        schemaVersion: SCHEMA_VERSION,
        spreadsheetId: ss.getId(),
        updatedAt: rowUpdatedAt || cfgUpdatedAt,
        state: parsedState
      });
    }

    return jsonResponse_({ ok: false, error: "Ação GET não suportada: " + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var body = JSON.parse(rawBody);

    if (!isAuthorized_(body.token)) {
      return jsonResponse_({ ok: false, error: "Token de sincronização inválido." });
    }

    var action = String(body.action || "save").toLowerCase();
    if (action !== "save") {
      return jsonResponse_({ ok: false, error: "Ação POST não suportada: " + action });
    }

    var ss = getSpreadsheet_();
    var config = readConfigMap_(ss);
    var stateSheet = ss.getSheetByName(TABS.STATE);
    var hasExistingState = Boolean(stateSheet && stateSheet.getLastRow() >= 2 && String(stateSheet.getRange(2, 3).getValue() || "").length > 0);
    var currentUpdatedAt = "";
    if (hasExistingState) {
      var firstRowUpdated = stateSheet.getRange(2, 2).getValue();
      currentUpdatedAt = String(firstRowUpdated || config.ultima_sincronizacao || "");
    }

    var forceSave = Boolean(body.force);
    var expectedUpdatedAt = body.expectedUpdatedAt ? String(body.expectedUpdatedAt) : "";

    // Proteção contra sobrescrita cega por abas desatualizadas ou recém-abertas
    if (!forceSave && hasExistingState && currentUpdatedAt && expectedUpdatedAt !== currentUpdatedAt) {
      return jsonResponse_({
        ok: false,
        conflict: true,
        serverUpdatedAt: currentUpdatedAt,
        error: "O servidor possui alterações mais recentes. Sincronizando e mesclando antes de gravar."
      });
    }

    var state = body.state || {};
    var sourceLabel = String(body.source || "RefeitórioPro Web");
    var nowIso = new Date().toISOString();

    // 1. Snapshot integral em Estado_JSON (blocos de até 45.000 caracteres)
    var serialized = JSON.stringify(state);
    var chunks = [];
    for (var i = 0; i < serialized.length; i += MAX_CHUNK_SIZE) {
      chunks.push([chunks.length, nowIso, serialized.slice(i, i + MAX_CHUNK_SIZE)]);
    }
    writeTable_(ss, TABS.STATE, ["chunk_index", "updated_at", "payload_chunk"], chunks);

    // 2. Lancamentos_NFe
    var notas = Array.isArray(state.notas) ? state.notas : [];
    var noteRows = [];
    for (var ni = 0; ni < notas.length; ni++) {
      var n = notas[ni] || {};
      noteRows.push([
        n.id || "",
        n.competencia || "",
        n.numero || "",
        n.emitente || "",
        n.cnpj || "",
        n.tipoCusto || "",
        n.origem || "",
        n.dataEmissao || "",
        n.vencimento || "",
        Number(n.valorTotal || 0),
        Number(n.desconto || 0),
        String(n.natureza || "20401018"),
        String(n.observacoes || ""),
        Array.isArray(n.itens) ? n.itens.length : 0,
        n.rateioGravadoEm || "",
        n.arquivo || ""
      ]);
    }
    writeTable_(
      ss,
      TABS.NOTES,
      [
        "id",
        "competencia",
        "numero",
        "emitente",
        "cnpj",
        "tipo_custo",
        "origem",
        "data_emissao",
        "vencimento",
        "valor_total",
        "desconto",
        "natureza",
        "observacoes",
        "qtd_itens",
        "rateio_gravado_em",
        "arquivo"
      ],
      noteRows
    );

    // 3. Efetivo_Mensal
    var workforces = state.workforces || {};
    var wfKeys = Object.keys(workforces).sort();
    if (wfKeys.length > 0) {
      var wfRows = [];
      for (var wi = 0; wi < wfKeys.length; wi++) {
        var wfKey = wfKeys[wi];
        var w = workforces[wfKey] || {};
        var heads = Array.isArray(w.heads) ? w.heads : [];
        var totalHeads = 0;
        for (var hi = 0; hi < heads.length; hi++) {
          totalHeads += Number(heads[hi] || 0);
        }
        var compLabel = /^\d+$/.test(wfKey)
          ? "2026." + ("0" + (Number(wfKey) + 1)).slice(-2)
          : wfKey;
        wfRows.push([
          compLabel,
          totalHeads,
          Number(w.diasUteis || 0),
          Boolean(w.informado),
          JSON.stringify(heads)
        ]);
      }
      writeTable_(
        ss,
        TABS.WORKFORCE,
        ["competencia", "colaboradores_total", "dias_uteis", "informado", "heads_json"],
        wfRows
      );
    }

    // 4. Fechamentos (suporta chaves multiano "AAAA.MM" e legado numérico 0..11 de 2026)
    var closings = state.closings || {};
    var closingEntries = [];
    var rawClosingKeys = Object.keys(closings);
    for (var ci = 0; ci < rawClosingKeys.length; ci++) {
      var rawKey = rawClosingKeys[ci];
      var c = closings[rawKey] || {};
      var comp = "";
      var mesIdx = 0;
      if (/^\d{4}\.\d{2}$/.test(rawKey)) {
        comp = rawKey;
        mesIdx = Number(rawKey.slice(5, 7)) - 1;
      } else if (/^\d+$/.test(rawKey)) {
        mesIdx = Number(rawKey);
        comp = "2026." + ("0" + (mesIdx + 1)).slice(-2);
      } else {
        comp = String(rawKey);
      }
      closingEntries.push({
        mesIdx: mesIdx,
        comp: comp,
        fechado: Boolean(c.fechado),
        netfoods: c.netfoods !== undefined ? Number(c.netfoods) : "",
        mantimentos: c.mantimentos !== undefined ? Number(c.mantimentos) : ""
      });
    }
    closingEntries.sort(function (a, b) {
      return a.comp < b.comp ? -1 : a.comp > b.comp ? 1 : 0;
    });
    var closingRows = [];
    for (var ce = 0; ce < closingEntries.length; ce++) {
      var entry = closingEntries[ce];
      closingRows.push([
        entry.mesIdx,
        entry.comp,
        entry.fechado,
        entry.netfoods,
        entry.mantimentos
      ]);
    }
    writeTable_(ss, TABS.CLOSINGS, ["mes_indice", "competencia", "fechado", "netfoods", "mantimentos"], closingRows);

    // 5. Produtos
    var rawProducts = (state.productBase && Array.isArray(state.productBase.rows)) ? state.productBase.rows : [];
    var productRows = [];
    for (var pi = 0; pi < rawProducts.length; pi++) {
      var p = rawProducts[pi] || {};
      productRows.push([
        p.fornecedor || "",
        p.notaFiscal || "",
        p.emissao || "",
        p.descricao || "",
        p.marca || "",
        p.macro || "",
        p.categoria || "",
        p.unidade || "",
        Number(p.quantidade || 0),
        Number(p.valorUnitario || 0),
        Number(p.desconto || 0),
        Number(p.valorTotal || 0),
        String(p.observacao || "")
      ]);
    }
    writeTable_(
      ss,
      TABS.PRODUCTS,
      [
        "fornecedor",
        "nota_fiscal",
        "emissao",
        "descricao",
        "marca",
        "macro",
        "categoria",
        "unidade",
        "quantidade",
        "valor_unitario",
        "desconto",
        "valor_total",
        "observacao"
      ],
      productRows
    );

    // 6. Aliases
    var aliases = state.aliases || {};
    var aliasKeys = Object.keys(aliases).sort();
    var aliasRows = [];
    for (var ai = 0; ai < aliasKeys.length; ai++) {
      var origem = aliasKeys[ai];
      aliasRows.push([origem, aliases[origem]]);
    }
    writeTable_(ss, TABS.ALIASES, ["origem", "padrao"], aliasRows);

    // 7. Historico_Importacoes
    var supplierImports = Array.isArray(state.supplierImports) ? state.supplierImports : [];
    var importRows = [];
    for (var ii = 0; ii < supplierImports.length; ii++) {
      var imp = supplierImports[ii] || {};
      var rowsArr = Array.isArray(imp.rows) ? imp.rows : [];
      importRows.push([
        imp.data || "",
        imp.arquivo || "",
        rowsArr.length,
        JSON.stringify(rowsArr).slice(0, 45000)
      ]);
    }
    writeTable_(ss, TABS.IMPORTS, ["data_iso", "arquivo", "qtd_linhas", "resumo_json"], importRows);

    // 8. Metadados em Config_Resumo
    updateConfigKeys_(ss, {
      schema_version: SCHEMA_VERSION,
      app_name: "RefeitórioPro",
      spreadsheet_id: ss.getId(),
      ultima_sincronizacao: nowIso,
      origem_ultima_gravacao: sourceLabel,
      total_chunks_estado: chunks.length
    });

    return jsonResponse_({
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: nowIso,
      counts: {
        notas: noteRows.length,
        workforces: wfKeys.length,
        closings: closingRows.length,
        products: productRows.length,
        aliases: aliasRows.length,
        supplierImports: importRows.length,
        chunks: chunks.length
      }
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}
