/**
 * Serviço Criptográfico (Camada 3 — Privacidade e Sigilo)
 * - Partilha de Segredos de Shamir (t-de-n) em GF(2^8) (polinómio AES 0x11B)
 * - Cifragem autenticada AES-256-GCM com IV + salt aleatório
 */

const crypto = require("crypto");

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(function initGF256() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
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

function shamirSplit(secretBuf, n = 3, t = 2) {
  if (t < 2 || n < t) throw new Error("Parâmetros Shamir inválidos.");
  const shares = Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    bytes: Buffer.alloc(secretBuf.length)
  }));

  for (let byteIdx = 0; byteIdx < secretBuf.length; byteIdx++) {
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
        lagrange = gfMul(lagrange, gfDiv(xj, xi ^ xj));
      }
      secretByte ^= gfMul(yi, lagrange);
    }
    out[byteIdx] = secretByte;
  }
  return out;
}

function cifrarBoletimAES(candidatoId, circuloId, chaveEleicao) {
  const iv = crypto.randomBytes(12);
  const salt = crypto.randomBytes(16).toString("hex");
  const plaintext = JSON.stringify({
    candidatoId: Number(candidatoId),
    circuloId: Number(circuloId || 1),
    salt
  });
  const cipher = crypto.createCipheriv("aes-256-gcm", chaveEleicao, iv);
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

module.exports = {
  shamirSplit,
  shamirCombine,
  cifrarBoletimAES,
  decifrarBoletimAES
};
