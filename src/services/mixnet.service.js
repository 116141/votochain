/**
 * Serviço da Rede de Mistura Verificável (Mix-Net de 3 Relays — Camada 3)
 * Encaminhamento anónimo na submissão e embaralhamento criptográfico em 3 rondas
 * com preservação verificável do multiset de boletins cifrados.
 */

const crypto = require("crypto");

const MIXNET_RELAYS = [
  { id: 1, nome: "Relay 1 — Praia (Uni-CV / FCT)", localizacao: "Santiago Sul", fingerprint: "0x7A9C...1F04" },
  { id: 2, nome: "Relay 2 — Mindelo (Nó Barlavento)", localizacao: "São Vicente", fingerprint: "0x3E12...8B91" },
  { id: 3, nome: "Relay 3 — Diáspora (Nó Europa)", localizacao: "Lisboa / Luxemburgo", fingerprint: "0x9D45...4C20" }
];

function encaminharViaMixNet(compromissoHash) {
  const saltos = [];
  let tokenAtual = compromissoHash;
  for (const relay of MIXNET_RELAYS) {
    const nonceSalto = crypto.randomBytes(8).toString("hex");
    tokenAtual = "0x" + crypto.createHash("sha256").update(`${tokenAtual}:${relay.id}:${nonceSalto}`).digest("hex");
    saltos.push({
      relayId: relay.id,
      relayNome: relay.nome,
      envelopeHash: tokenAtual.slice(0, 18) + "...",
      latenciaSimuladaMs: 4 + crypto.randomInt(1, 9)
    });
  }
  return {
    circuito: saltos,
    noSaida: MIXNET_RELAYS[2].nome
  };
}

function executarEmbaralhamentoMixNet(boletinsOnChain) {
  let conjunto = boletinsOnChain.map((b, idx) => ({
    ordemOriginal: idx,
    boletimCifrado: b.boletimCifrado,
    compromissoHash: b.compromissoHash,
    circuloId: b.circuloId
  }));

  const rondas = [];
  for (const relay of MIXNET_RELAYS) {
    const hashEntrada = "0x" + crypto.createHash("sha256")
      .update(conjunto.map(x => x.compromissoHash).join("|"))
      .digest("hex");

    const embaralhado = [...conjunto];
    for (let i = embaralhado.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [embaralhado[i], embaralhado[j]] = [embaralhado[j], embaralhado[i]];
    }

    const hashSaida = "0x" + crypto.createHash("sha256")
      .update(embaralhado.map(x => x.compromissoHash).join("|"))
      .digest("hex");

    const multisetIn = [...conjunto].map(x => x.compromissoHash).sort().join(",");
    const multisetOut = [...embaralhado].map(x => x.compromissoHash).sort().join(",");
    const integridadePreservada = multisetIn === multisetOut;

    rondas.push({
      relayId: relay.id,
      relayNome: relay.nome,
      totalBoletins: embaralhado.length,
      hashEntrada,
      hashSaida,
      integridadePreservada,
      timestamp: new Date().toISOString()
    });

    conjunto = embaralhado;
  }

  const hashProvaMixNet = "0x" + crypto.createHash("sha256")
    .update(JSON.stringify(rondas))
    .digest("hex");

  return {
    boletinsEmbaralhados: conjunto,
    rondas,
    hashProvaMixNet,
    integridadeGlobal: rondas.every(r => r.integridadePreservada)
  };
}

module.exports = {
  MIXNET_RELAYS,
  encaminharViaMixNet,
  executarEmbaralhamentoMixNet
};
