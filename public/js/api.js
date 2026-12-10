/**
 * Cliente HTTP REST da API VotoChain (/api/*)
 * Deteta automaticamente se existe backend Hardhat local; caso contrário (ex.: deploy estático na Vercel),
 * delega de forma transparente para o motor criptográfico browser-ready (demo-engine.js).
 */

import { demoEngine } from "./demo-engine.js";

let modoClientSide = null; // null = ainda não detetado, true = Vercel/estático, false = Hardhat local

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("application/json")) {
    throw new Error("BACKEND_UNAVAILABLE");
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.erro || "Erro na comunicação com a EVM.");
  return data;
}

async function callOrFallback(backendFn, clientFn) {
  if (modoClientSide === true) return clientFn();
  try {
    const res = await backendFn();
    modoClientSide = false;
    return res;
  } catch (err) {
    if (err.message === "BACKEND_UNAVAILABLE" || err.name === "TypeError") {
      modoClientSide = true;
      return clientFn();
    }
    throw err;
  }
}

export const api = {
  isClientSide: () => modoClientSide === true,
  obterEstado: () => callOrFallback(() => request("/api/estado"), () => demoEngine.obterEstado()),
  selecionarEleicao: (tipo) =>
    callOrFallback(
      () => request("/api/eleicao/selecionar", { method: "POST", body: JSON.stringify({ tipo }) }),
      () => demoEngine.selecionarEleicao(tipo)
    ),
  reiniciarEleicao: (tipo) =>
    callOrFallback(
      () => request("/api/eleicao/reiniciar", { method: "POST", body: JSON.stringify({ tipo }) }),
      () => demoEngine.reiniciarEleicao(tipo)
    ),
  resetTotalBD: () =>
    callOrFallback(
      () => request("/api/admin/reset-total", { method: "POST", body: "{}" }),
      () => demoEngine.resetTotalBD()
    ),
  criarEleicao: (nome, tipoRegra) =>
    callOrFallback(
      () => request("/api/eleicao/criar", { method: "POST", body: JSON.stringify({ nome, tipoRegra }) }),
      () => demoEngine.criarEleicao({ nome, tipoRegra })
    ),
  adicionarCandidato: (partidoSigla, nomeCandidato, lema) =>
    callOrFallback(
      () => request("/api/eleicao/candidato", { method: "POST", body: JSON.stringify({ partidoSigla, nomeCandidato, lema }) }),
      () => demoEngine.adicionarCandidato({ partidoSigla, nomeCandidato, lema })
    ),
  sortearBoletim: () =>
    callOrFallback(() => request("/api/eleicao/sortear", { method: "POST", body: "{}" }), () => demoEngine.sortearBoletim()),
  selarBoletim: () =>
    callOrFallback(() => request("/api/eleicao/selar", { method: "POST", body: "{}" }), () => demoEngine.selarBoletim()),
  votar: (credencial, candidatoId) =>
    callOrFallback(
      () => request("/api/votar", { method: "POST", body: JSON.stringify({ credencial, candidatoId }) }),
      () => demoEngine.votar(credencial, candidatoId)
    ),
  simularLote: () =>
    callOrFallback(() => request("/api/demo/simular-lote", { method: "POST", body: "{}" }), () => demoEngine.simularLote()),
  registarDGAPE: (credencial, circuloId) =>
    callOrFallback(
      () => request("/api/dgape/registar", { method: "POST", body: JSON.stringify({ credencial, circuloId }) }),
      () => demoEngine.registarDGAPE(credencial, circuloId)
    ),
  importarLoteDGAPE: (registos) =>
    callOrFallback(
      () => request("/api/dgape/importar-lote", { method: "POST", body: JSON.stringify({ registos }) }),
      () => demoEngine.importarLoteDGAPE(registos)
    ),
  acaoCNE: (acao) =>
    callOrFallback(
      () => request("/api/admin/acao", { method: "POST", body: JSON.stringify({ acao }) }),
      () => demoEngine.acaoCNE(acao)
    ),
  aprovarGuardiao: (guardiaoId) =>
    callOrFallback(
      () => request("/api/guardiao/aprovar", { method: "POST", body: JSON.stringify({ guardiaoId }) }),
      () => demoEngine.aprovarGuardiao(guardiaoId)
    ),
  apurarFinal: () =>
    callOrFallback(() => request("/api/admin/apurar", { method: "POST", body: "{}" }), () => demoEngine.apurarFinal()),
  verificarRecibo: (hash) =>
    callOrFallback(
      () => request("/api/auditoria/verificar?hash=" + encodeURIComponent(hash)),
      () => demoEngine.verificarRecibo(hash)
    ),
  registarOcorrencia: (autor, tipo, descricao) =>
    callOrFallback(
      () => request("/api/auditoria/ocorrencia", { method: "POST", body: JSON.stringify({ autor, tipo, descricao }) }),
      () => demoEngine.registarOcorrencia({ autor, tipo, descricao })
    ),
  descarregarAta: () => {
    if (modoClientSide) {
      const json = demoEngine.gerarAtaJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Ata_Eleitoral_VotoChain.json";
      a.click();
      URL.revokeObjectURL(url);
    } else {
      window.open("/api/auditoria/ata", "_blank");
    }
  }
};
