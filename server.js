const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const hre = require("hardhat");

const PORT = 3000;
const ELECTION_ID = 202601;
const CHAVE_ELEICAO = crypto.randomBytes(32);

const NOMES = ["Lista A", "Lista B", "Lista C", "Lista D"];
const CIRCULOS = ["Santiago (Praia)", "São Vicente (Mindelo)", "Sal (Espargos)", "Fogo (São Filipe)"];
const ESTADOS = [
  "Criada",
  "Configurada",
  "Aberta",
  "Pausada",
  "Encerrada",
  "EmApuramento",
  "ResultadosPublicados"
];

let votoChain, admin, relay;
let logsTransacoes = [];

function cifrarBoletim(candidatoId) {
  const iv = crypto.randomBytes(12);
  const salt = crypto.randomBytes(16).toString("hex");
  const plaintext = JSON.stringify({ candidatoId: Number(candidatoId), salt });
  const cipher = crypto.createCipheriv("aes-256-gcm", CHAVE_ELEICAO, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

function decifrarBoletim(hexStr) {
  const buf = Buffer.from(hexStr.replace(/^0x/, ""), "hex");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", CHAVE_ELEICAO, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

function gerarCreds(codigo) {
  const clean = String(codigo || "").trim().toUpperCase();
  const credencialHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`CRED_${clean}`));
  const nullifierHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`NULLIFIER_${clean}_ELECTION_${ELECTION_ID}`));
  return { credencialHash, nullifierHash };
}

async function inicializarBlockchain() {
  const signers = await hre.ethers.getSigners();
  admin = signers[0];
  relay = signers[1];

  const Factory = await hre.ethers.getContractFactory("VotoChainCore");
  votoChain = await Factory.deploy(ELECTION_ID, "Eleição Experimental VotoChain — Cabo Verde");
  await votoChain.waitForDeployment();

  const txConf = await votoChain.configurarCandidatos(NOMES, CIRCULOS);
  const recConf = await txConf.wait();
  logsTransacoes.unshift({
    acao: "configurarCandidatos (4 listas)",
    gas: Number(recConf.gasUsed),
    txHash: recConf.hash,
    hora: new Date().toLocaleTimeString()
  });

  // Pré-regista 5 credenciais experimentais de demonstração
  const demoCreds = ["CV-2026-001", "CV-2026-002", "CV-2026-003", "CV-2026-004", "CV-2026-005"];
  const hashes = demoCreds.map(c => gerarCreds(c).credencialHash);
  const txLote = await votoChain.registarCredenciaisEmLote(hashes);
  const recLote = await txLote.wait();
  logsTransacoes.unshift({
    acao: "registarCredenciaisEmLote (CV-2026-001 a 005)",
    gas: Number(recLote.gasUsed),
    txHash: recLote.hash,
    hora: new Date().toLocaleTimeString()
  });

  // Abre automaticamente para facilitar teste imediato
  const txAbrir = await votoChain.abrirEleicao();
  const recAbrir = await txAbrir.wait();
  logsTransacoes.unshift({
    acao: "abrirEleicao()",
    gas: Number(recAbrir.gasUsed),
    txHash: recAbrir.hash,
    hora: new Date().toLocaleTimeString()
  });

  console.log(`\n[VotoChain] Contrato VotoChainCore implantado em: ${await votoChain.getAddress()}`);
  console.log(`[VotoChain] Credenciais demo prontas: ${demoCreds.join(", ")}`);
}

async function obterEstadoCompleto() {
  const estadoIdx = Number(await votoChain.estadoAtual());
  const totalBoletins = Number(await votoChain.totalBoletinsRegistados());
  const totalEleitores = Number(await votoChain.totalEleitoresRegistados());
  const totalCandidatos = Number(await votoChain.totalCandidatos());

  const candidatos = [];
  for (let i = 1; i <= totalCandidatos; i++) {
    const c = await votoChain.candidatos(i);
    candidatos.push({
      id: Number(c.id),
      nome: c.nome,
      circulo: c.circulo,
      totalVotos: Number(c.totalVotos)
    });
  }

  const boletins = [];
  for (let i = 0; i < totalBoletins; i++) {
    const [nullifierHash, compromissoHash, boletimCifrado, timestamp] = await votoChain.obterBoletim(i);
    boletins.push({
      indice: i + 1,
      nullifierHash,
      compromissoHash,
      tamanhoBytes: (boletimCifrado.length - 2) / 2,
      timestamp: Number(timestamp)
    });
  }

  return {
    contrato: await votoChain.getAddress(),
    electionId: ELECTION_ID,
    estado: ESTADOS[estadoIdx],
    estadoIdx,
    totalEleitores,
    totalBoletins,
    candidatos,
    boletins,
    hashEvidenciaApuramento: await votoChain.hashEvidenciaApuramento(),
    logs: logsTransacoes.slice(0, 15)
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => (data += chunk));
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

async function main() {
  await inicializarBlockchain();

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
        const html = fs.readFileSync(path.join(__dirname, "frontend", "index.html"), "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(html);
      }

      if (req.method === "GET" && req.url === "/api/estado") {
        return sendJson(res, 200, await obterEstadoCompleto());
      }

      if (req.method === "POST" && req.url === "/api/votar") {
        const { credencial, candidatoId } = await readJsonBody(req);
        if (!credencial || !candidatoId) {
          return sendJson(res, 400, { erro: "Credencial e candidato são obrigatórios." });
        }
        const { credencialHash, nullifierHash } = gerarCreds(credencial);
        const boletim = cifrarBoletim(candidatoId);
        const compromissoHash = hre.ethers.keccak256(boletim);

        const t0 = performance.now();
        const tx = await votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, boletim, compromissoHash);
        const rec = await tx.wait();
        const latenciaMs = Number((performance.now() - t0).toFixed(2));

        logsTransacoes.unshift({
          acao: `submeterBoletim() via relay (${latenciaMs} ms)`,
          gas: Number(rec.gasUsed),
          txHash: rec.hash,
          hora: new Date().toLocaleTimeString()
        });

        return sendJson(res, 200, {
          ok: true,
          compromissoHash,
          nullifierHash,
          txHash: rec.hash,
          gasUsed: Number(rec.gasUsed),
          latenciaMs
        });
      }

      if (req.method === "POST" && req.url === "/api/registar") {
        const { credencial } = await readJsonBody(req);
        const { credencialHash } = gerarCreds(credencial);
        const tx = await votoChain.registarCredencial(credencialHash);
        const rec = await tx.wait();
        logsTransacoes.unshift({
          acao: `registarCredencial(${credencial})`,
          gas: Number(rec.gasUsed),
          txHash: rec.hash,
          hora: new Date().toLocaleTimeString()
        });
        return sendJson(res, 200, { ok: true, gasUsed: Number(rec.gasUsed) });
      }

      if (req.method === "POST" && req.url === "/api/admin/acao") {
        const { acao } = await readJsonBody(req);
        let tx;
        if (acao === "pausar") tx = await votoChain.pausarEleicao();
        else if (acao === "retomar") tx = await votoChain.retomarEleicao();
        else if (acao === "encerrar") tx = await votoChain.encerrarEleicao();
        else if (acao === "apurar") {
          const estadoAtual = Number(await votoChain.estadoAtual());
          if (estadoAtual === 4) {
            const txIni = await votoChain.iniciarApuramento();
            await txIni.wait();
          }
          const total = Number(await votoChain.totalBoletinsRegistados());
          const contagens = [0, 0, 0, 0];
          for (let i = 0; i < total; i++) {
            const [, , boletimCifrado] = await votoChain.obterBoletim(i);
            const dec = decifrarBoletim(boletimCifrado);
            contagens[dec.candidatoId - 1]++;
          }
          const hashEv = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(JSON.stringify({ contagens, total })));
          tx = await votoChain.publicarResultados(contagens, hashEv);
        } else {
          return sendJson(res, 400, { erro: "Ação desconhecida." });
        }
        const rec = await tx.wait();
        logsTransacoes.unshift({
          acao: `${acao}()`,
          gas: Number(rec.gasUsed),
          txHash: rec.hash,
          hora: new Date().toLocaleTimeString()
        });
        return sendJson(res, 200, { ok: true, gasUsed: Number(rec.gasUsed), estado: await obterEstadoCompleto() });
      }

      res.writeHead(404);
      res.end("Not Found");
    } catch (err) {
      const msg = err?.reason || err?.shortMessage || err?.message || "Erro na EVM";
      sendJson(res, 400, { erro: msg });
    }
  });

  server.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`  VotoChain Protótipo Interativo a correr em:`);
    console.log(`  http://localhost:${PORT}`);
    console.log(`=============================================================\n`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
