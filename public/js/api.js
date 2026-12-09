/**
 * Cliente HTTP REST da API VotoChain (/api/*)
 */

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.erro || "Erro na comunicação com a EVM.");
  return data;
}

export const api = {
  obterEstado: () => request("/api/estado"),
  selecionarEleicao: (tipo) => request("/api/eleicao/selecionar", { method: "POST", body: JSON.stringify({ tipo }) }),
  reiniciarEleicao: (tipo) => request("/api/eleicao/reiniciar", { method: "POST", body: JSON.stringify({ tipo }) }),
  votar: (credencial, candidatoId) => request("/api/votar", { method: "POST", body: JSON.stringify({ credencial, candidatoId }) }),
  simularLote: () => request("/api/demo/simular-lote", { method: "POST", body: "{}" }),
  registarDGAPE: (credencial, circuloId) => request("/api/dgape/registar", { method: "POST", body: JSON.stringify({ credencial, circuloId }) }),
  acaoCNE: (acao) => request("/api/admin/acao", { method: "POST", body: JSON.stringify({ acao }) }),
  aprovarGuardiao: (guardiaoId) => request("/api/guardiao/aprovar", { method: "POST", body: JSON.stringify({ guardiaoId }) }),
  apurarFinal: () => request("/api/admin/apurar", { method: "POST", body: "{}" }),
  verificarRecibo: (hash) => request("/api/auditoria/verificar?hash=" + encodeURIComponent(hash))
};
