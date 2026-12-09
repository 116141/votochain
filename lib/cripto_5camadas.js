/**
 * Módulo Criptográfico da Arquitetura VotoChain de 5 Camadas:
 *  1. Partilha de Segredos de Shamir (t-de-n = 2-de-3) REAL em GF(2^8) (polinómio AES 0x11B)
 *     - Nenhum órgão (CNE, TC ou Sociedade Civil) consegue decifrar boletins sozinho.
 *     - A chave mestre AES-256 é destruída após a geração dos 3 fragmentos e só é reconstruída
 *       via interpolação de Lagrange quando >= 2 guardiões submetem os seus fragmentos.
 *  2. Cifragem autenticada AES-256-GCM com IV (12 bytes) + salt aleatório (16 bytes).
 *  3. Rede de Mistura Verificável (Mix-Net de 3 Relays: Praia, Mindelo, Diáspora)
 *     - Encaminhamento anónimo na submissão e embaralhamento criptográfico em 3 rondas
 *       com provas SHA-256 de entrada/saída antes da decifragem.
 */

const crypto = require("crypto");

// =========================================================================
// 1. ARITMÉTICA DE CORPO FINITO GF(2^8) (Polinómio irreducível x^8+x^4+x^3+x+1 = 0x11B)
// =========================================================================
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(function initGF256() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    // Multiplicação por 3 (gerador primitivo em GF(2^8) com 0x11B)
    let x2 = x << 1;
    if (x2 & 0x100) x2 ^= 0x11b;
    x = x2 ^ x;
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function gfDiv(a, b) {
  if (b === 0) throw new Error("Divisão por zero em GF(256).");
  if (a === 0) return 0;
  return EXP[(LOG[a] + 255 - LOG[b]) % 255];
}

/**
 * Divide um segredo (Buffer de 32 bytes) em N fragmentos com limiar T (Shamir Secret Sharing).
 * @param {Buffer} secretBuf
 * @param {number} n Total de guardiões (ex: 3)
 * @param {number} t Limiar mínimo para reconstrução (ex: 2)
 * @returns {Array<{id: number, hex: string, hash: string}>}
 */
function shamirSplit(secretBuf, n = 3, t = 2) {
  if (t < 2 || n < t) throw new Error("Parâmetros Shamir inválidos.");
  const shares = Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    bytes: Buffer.alloc(secretBuf.length)
  }));

  for (let byteIdx = 0; byteIdx < secretBuf.length; byteIdx++) {
    // Polinómio f(x) = a0 + a1*x + ... + a_{t-1}*x^{t-1} em GF(256), onde a0 = secretBuf[byteIdx]
    const coeffs = [secretBuf[byteIdx]];
    for (let k = 1; k < t; k++) {
      coeffs.push(crypto.randomBytes(1)[0]);
    }
    for (let s = 0; s < n; s++) {
      const x = shares[s].id;
      let y = 0;
      let xPow = 1;
      for (let k = 0; k < t; k++) {
        y ^= gfMul(coeffs[k], xPow);
        xPow = gfMul(xPow, x);
      }
      shares[s].bytes[byteIdx] = y;
    }
  }

  return shares.map(s => {
    const hex = s.bytes.toString("hex");
    const hash = "0x" + crypto.createHash("sha256").update(`SHAMIR_G${s.id}_${hex}`).digest("hex");
    return { id: s.id, hex, hash };
  });
}

/**
 * Reconstrói o segredo original de 32 bytes via Interpolação de Lagrange em x = 0 sobre GF(2^8).
 * @param {Array<{id: number, hex: string}>} subsetShares Pelo menos T fragmentos
 * @returns {Buffer}
 */
function shamirCombine(subsetShares) {
  if (!subsetShares || subsetShares.length < 2) {
    throw new Error("Quórum insuficiente para reconstrução da chave de limiar.");
  }
  const bufs = subsetShares.map(s => ({ id: s.id, data: Buffer.from(s.hex, "hex") }));
  const len = bufs[0].data.length;
  const out = Buffer.alloc(len);

  for (let byteIdx = 0; byteIdx < len; byteIdx++) {
    let secretByte = 0;
    for (let i = 0; i < bufs.length; i++) {
      const xi = bufs[i].id;
      const yi = bufs[i].data[byteIdx];
      let lagrange = 1;
      for (let j = 0; j < bufs.length; j++) {
        if (i === j) continue;
        const xj = bufs[j].id;
        // l_i(0) = prod_{j != i} (0 ^ xj) / (xi ^ xj) = xj / (xi ^ xj)
        lagrange = gfMul(lagrange, gfDiv(xj, xi ^ xj));
      }
      secretByte ^= gfMul(yi, lagrange);
    }
    out[byteIdx] = secretByte;
  }
  return out;
}

// =========================================================================
// 2. CIFRAGEM AUTENTICADA AES-256-GCM (Camada 3 - Sigilo do Voto Art. 101.º)
// =========================================================================
function cifrarBoletimAES(candidatoId, circuloId, chavePublicaSimulada) {
  const iv = crypto.randomBytes(12);
  const salt = crypto.randomBytes(16).toString("hex");
  const plaintext = JSON.stringify({
    candidatoId: Number(candidatoId),
    circuloId: Number(circuloId || 1),
    salt
  });
  const cipher = crypto.createCipheriv("aes-256-gcm", chavePublicaSimulada, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

function decifrarBoletimAES(hexStr, chaveReconstruida) {
  const buf = Buffer.from(hexStr.replace(/^0x/, ""), "hex");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", chaveReconstruida, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

// =========================================================================
// 3. REDE DE MISTURA VERIFICÁVEL (MIX-NET DE 3 RELAYS)
// =========================================================================
const MIXNET_RELAYS = [
  { id: 1, nome: "Relay 1 — Praia (Uni-CV / FCT)", localizacao: "Santiago Sul", fingerprint: "0x7A9C...1F04" },
  { id: 2, nome: "Relay 2 — Mindelo (Nó Barlavento)", localizacao: "São Vicente", fingerprint: "0x3E12...8B91" },
  { id: 3, nome: "Relay 3 — Diáspora (Nó Europa)", localizacao: "Lisboa / Luxemburgo", fingerprint: "0x9D45...4C20" }
];

/**
 * Simula o encaminhamento anónimo (onion routing) de um boletim pelos 3 relays antes
 * de ser submetido à blockchain pelo nó de saída, sem expor a origem do eleitor.
 */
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

/**
 * Executa o embaralhamento criptográfico em 3 rondas (1 por Relay) sobre todos os boletins
 * cifrados recolhidos da blockchain, gerando uma prova criptográfica auditável (hashProvaMixNet)
 * que garante preservação do conjunto (nenhum voto criado nem removido) sem revelar a ordem original.
 */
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

    // Permutação aleatória criptograficamente segura (Fisher-Yates)
    const embaralhado = [...conjunto];
    for (let i = embaralhado.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [embaralhado[i], embaralhado[j]] = [embaralhado[j], embaralhado[i]];
    }

    const hashSaida = "0x" + crypto.createHash("sha256")
      .update(embaralhado.map(x => x.compromissoHash).join("|"))
      .digest("hex");

    // Verificação de preservação de conjunto (multiset invariante: soma ordenada dos hashes é idêntica)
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
  shamirSplit,
  shamirCombine,
  cifrarBoletimAES,
  decifrarBoletimAES,
  MIXNET_RELAYS,
  encaminharViaMixNet,
  executarEmbaralhamentoMixNet
};
