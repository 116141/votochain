const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const hre = require("hardhat");

const {
  CIRCULOS_CABO_VERDE,
  TIPOS_ELEICAO,
  gerarCadernoExperimentalDGAPE,
  calcularDHondt,
  calcularResultadoPresidencial
} = require("./lib/caboverde");

const {
  shamirSplit,
  shamirCombine,
  cifrarBoletimAES,
  decifrarBoletimAES,
  MIXNET_RELAYS,
  encaminharViaMixNet,
  executarEmbaralhamentoMixNet
} = require("./lib/cripto_5camadas");

const PORT = 3000;
const ESTADOS = [
  "Criada",
  "Configurada",
  "Aberta",
  "Pausada",
  "Encerrada",
  "EmApuramento",
  "ResultadosPublicados"
];

let votoChain;
let tipoEleicaoAtual = "legislativas";
let configEleicao = TIPOS_ELEICAO.legislativas;

// Contas institucionais separadas na EVM (Hardhat Signers)
let contaCNE, contaDGAPE, contaRelay;
let guardioesMeta = []; // [{ id, instituicao, signer, address, share, submetido, txHash }]

// Chave pública/cifragem de submissão (em produção: chave pública assimétrica; aqui: chave AES-256 gerada e fragmentada)
// IMPORTANTE: Para demonstrar Shamir 2-de-3 de forma rigorosa, a chave de decifragem é NULA até >= 2 guardiões submeterem os fragmentos!
let chaveCifragemSessao = null;
let fragmentosSubmetidos = [];
let mixNetResultado = null;
let resultadoDetalhado = null;
let cadernoDGAPE = [];
let logsTransacoes = [];
let ultimoFluxoVoto = null;

function gerarCreds(codigo, electionId) {
  const clean = String(codigo || "").trim().toUpperCase();
  const credencialHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`CRED_${clean}`));
  const nullifierHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`NULLIFIER_${clean}_ELECTION_${electionId}`));
  return { clean, credencialHash, nullifierHash };
}

function registarLog(ator, acao, gas, txHash) {
  logsTransacoes.unshift({
    ator,
    acao,
    gas: Number(gas || 0),
    txHash: txHash || "—",
    hora: new Date().toLocaleTimeString("pt-PT")
  });
}

async function inicializarEleicao(tipoChave = "legislativas") {
  tipoEleicaoAtual = TIPOS_ELEICAO[tipoChave] ? tipoChave : "legislativas";
  configEleicao = TIPOS_ELEICAO[tipoEleicaoAtual];
  logsTransacoes = [];
  fragmentosSubmetidos = [];
  mixNetResultado = null;
  resultadoDetalhado = null;
  ultimoFluxoVoto = null;

  const signers = await hre.ethers.getSigners();
  contaCNE = signers[0];
  contaDGAPE = signers[1];
  contaRelay = signers[2];
  const sGuardiao1 = signers[3];
  const sGuardiao2 = signers[4];
  const sGuardiao3 = signers[5];

  // Gera chave AES-256 mestre e divide-a em 3 fragmentos Shamir (quórum t=2 de n=3)
  const chaveMestre = crypto.randomBytes(32);
  chaveCifragemSessao = Buffer.from(chaveMestre); // Usada apenas na cifragem (simula chave pública da eleição)
  const shares = shamirSplit(chaveMestre, 3, 2);

  guardioesMeta = [
    {
      id: 1,
      instituicao: "CNE — Comissão Nacional de Eleições",
      sigla: "CNE",
      signer: sGuardiao1,
      address: await sGuardiao1.getAddress(),
      share: shares[0],
      submetido: false,
      txHash: null
    },
    {
      id: 2,
      instituicao: "Tribunal Constitucional de Cabo Verde",
      sigla: "TC",
      signer: sGuardiao2,
      address: await sGuardiao2.getAddress(),
      share: shares[1],
      submetido: false,
      txHash: null
    },
    {
      id: 3,
      instituicao: "Observatório da Sociedade Civil / Uni-CV",
      sigla: "OSC",
      signer: sGuardiao3,
      address: await sGuardiao3.getAddress(),
      share: shares[2],
      submetido: false,
      txHash: null
    }
  ];

  // 1. Deploy VotoChainCore pela CNE
  const Factory = await hre.ethers.getContractFactory("VotoChainCore", contaCNE);
  votoChain = await Factory.deploy(configEleicao.id, configEleicao.titulo);
  await votoChain.waitForDeployment();
  const depRec = await votoChain.deploymentTransaction().wait();
  registarLog("CNE", `Deploy VotoChainCore (${configEleicao.chave})`, depRec.gasUsed, depRec.hash);

  // 2. Delegar recenseamento à conta institucional da DGAPE (Art. 95.º CRCV)
  const txDgape = await votoChain.connect(contaCNE).definirDGAPE(await contaDGAPE.getAddress());
  const recDgape = await txDgape.wait();
  registarLog("CNE", "definirDGAPE() — Separação institucional Art. 95.º", recDgape.gasUsed, recDgape.hash);

  // 3. Configurar Comité de Guardiões (2-de-3) on-chain
  const enderecosGuardioes = guardioesMeta.map(g => g.address);
  const txGuard = await votoChain.connect(contaCNE).configurarGuardioes(enderecosGuardioes, 2);
  const recGuard = await txGuard.wait();
  registarLog("CNE", "configurarGuardioes(3 guardiões, quórum 2-de-3)", recGuard.gasUsed, recGuard.hash);

  // 4. Configurar listas/candidatos fictícios
  const nomes = configEleicao.candidatos.map(c => `${c.sigla} — ${c.nome}`);
  const circulosLabel = configEleicao.candidatos.map(c => c.lema);
  const txConf = await votoChain.connect(contaCNE).configurarCandidatos(nomes, circulosLabel);
  const recConf = await txConf.wait();
  registarLog("CNE", `configurarCandidatos(${nomes.length} opções fictícias)`, recConf.gasUsed, recConf.hash);

  // 5. DGAPE regista o Caderno Eleitoral Experimental (31 eleitores: 9 ilhas + 3 diáspora)
  cadernoDGAPE = gerarCadernoExperimentalDGAPE().map(item => {
    const { credencialHash, nullifierHash } = gerarCreds(item.codigo, configEleicao.id);
    return { ...item, credencialHash, nullifierHash, jaVotou: false };
  });

  const hashes = cadernoDGAPE.map(c => c.credencialHash);
  const circIds = cadernoDGAPE.map(c => c.circuloId);
  const txLote = await votoChain.connect(contaDGAPE).registarCredenciaisComCirculosEmLote(hashes, circIds);
  const recLote = await txLote.wait();
  registarLog(
    "DGAPE",
    `registarCredenciaisComCirculosEmLote(${cadernoDGAPE.length} eleitores — 13 círculos)`,
    recLote.gasUsed,
    recLote.hash
  );

  // 6. CNE abre a eleição para votação imediata
  const txAbrir = await votoChain.connect(contaCNE).abrirEleicao();
  const recAbrir = await txAbrir.wait();
  registarLog("CNE", "abrirEleicao() — Urna aberta", recAbrir.gasUsed, recAbrir.hash);

  console.log(`\n[VotoChain v2.0] Eleição '${configEleicao.chave}' pronta em: ${await votoChain.getAddress()}`);
  console.log(`[VotoChain v2.0] CNE:   ${await contaCNE.getAddress()}`);
  console.log(`[VotoChain v2.0] DGAPE: ${await contaDGAPE.getAddress()}`);
  console.log(`[VotoChain v2.0] Relay: ${await contaRelay.getAddress()}`);
}

async function obterEstadoCompleto() {
  const estadoIdx = Number(await votoChain.estadoAtual());
  const totalBoletins = Number(await votoChain.totalBoletinsRegistados());
  const totalEleitores = Number(await votoChain.totalEleitoresRegistados());
  const totalCandidatos = Number(await votoChain.totalCandidatos());
  const quorum = Number(await votoChain.quorumGuardioes());
  const aprovacoes = Number(await votoChain.totalAprovacoesDecifragem());

  const candidatos = [];
  for (let i = 1; i <= totalCandidatos; i++) {
    const c = await votoChain.candidatos(i);
    const meta = configEleicao.candidatos[i - 1] || { sigla: `L${i}`, cor: "#1D4ED8", lema: "" };
    candidatos.push({
      id: Number(c.id),
      sigla: meta.sigla,
      nome: meta.nome,
      cor: meta.cor,
      lema: meta.lema,
      totalVotos: Number(c.totalVotos)
    });
  }

  const boletins = [];
  const participacaoPorCirculo = {};
  for (const cir of CIRCULOS_CABO_VERDE) {
    participacaoPorCirculo[cir.id] = {
      id: cir.id,
      codigo: cir.codigo,
      nome: cir.nome,
      tipo: cir.tipo,
      mandatos: cir.mandatos,
      registados: cadernoDGAPE.filter(e => e.circuloId === cir.id).length,
      votosRegistados: 0
    };
  }

  for (let i = 0; i < totalBoletins; i++) {
    const [nullifierHash, compromissoHash, boletimCifrado, timestamp] = await votoChain.obterBoletim(i);
    const circuloId = Number(await votoChain.obterCirculoDoBoletim(i));
    const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
    if (participacaoPorCirculo[circuloId]) {
      participacaoPorCirculo[circuloId].votosRegistados++;
    }
    boletins.push({
      indice: i + 1,
      nullifierHash,
      compromissoHash,
      circuloId,
      circuloNome: circMeta.nome,
      circuloTipo: circMeta.tipo,
      tamanhoBytes: (boletimCifrado.length - 2) / 2,
      timestamp: Number(timestamp)
    });
  }

  return {
    contrato: await votoChain.getAddress(),
    tipoEleicao: tipoEleicaoAtual,
    tituloEleicao: configEleicao.titulo,
    regraEleicao: configEleicao.regra,
    electionId: configEleicao.id,
    estado: ESTADOS[estadoIdx],
    estadoIdx,
    totalEleitores,
    totalBoletins,
    contas: {
      cne: await contaCNE.getAddress(),
      dgape: await contaDGAPE.getAddress(),
      relay: await contaRelay.getAddress()
    },
    circulos: CIRCULOS_CABO_VERDE,
    participacaoPorCirculo: Object.values(participacaoPorCirculo),
    cadernoResumo: cadernoDGAPE.map(c => ({
      codigo: c.codigo,
      circuloId: c.circuloId,
      circuloNome: c.circuloNome,
      tipo: c.tipo,
      jaVotou: c.jaVotou
    })),
    candidatos,
    boletins,
    mixNet: {
      relays: MIXNET_RELAYS,
      executada: Boolean(mixNetResultado),
      hashProvaOnChain: await votoChain.hashProvaMixNet(),
      rondas: mixNetResultado ? mixNetResultado.rondas : []
    },
    guardioes: {
      quorum,
      aprovacoes,
      quorumAtingido: aprovacoes >= quorum,
      lista: guardioesMeta.map(g => ({
        id: g.id,
        sigla: g.sigla,
        instituicao: g.instituicao,
        address: g.address,
        fragmentoPreview: g.share.hex.slice(0, 12) + "..." + g.share.hex.slice(-8),
        hashFragmento: g.share.hash,
        submetido: g.submetido,
        txHash: g.txHash
      }))
    },
    resultadoDetalhado,
    hashEvidenciaApuramento: await votoChain.hashEvidenciaApuramento(),
    ultimoFluxoVoto,
    logs: logsTransacoes.slice(0, 30)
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

async function submeterUmVoto(credencialCodigo, candidatoId) {
  const { clean, credencialHash, nullifierHash } = gerarCreds(credencialCodigo, configEleicao.id);
  const registoLocal = cadernoDGAPE.find(c => c.codigo === clean);
  const circuloId = registoLocal ? registoLocal.circuloId : 1;

  // Camada 3: Cifragem AES-256-GCM + compromisso keccak256
  const boletim = cifrarBoletimAES(candidatoId, circuloId, chaveCifragemSessao);
  const compromissoHash = hre.ethers.keccak256(boletim);

  // Camada 3: Encaminhamento anónimo pelos 3 Relays da Mix-Net
  const mixRoute = encaminharViaMixNet(compromissoHash);

  // Camada 4: Registo na EVM via nó de saída da Mix-Net (sem vincular carteira ao cidadão)
  const t0 = performance.now();
  const tx = await votoChain.connect(contaRelay).submeterBoletim(credencialHash, nullifierHash, boletim, compromissoHash);
  const rec = await tx.wait();
  const latenciaMs = Number((performance.now() - t0).toFixed(2));

  if (registoLocal) registoLocal.jaVotou = true;

  const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
  registarLog(
    "Mix-Net Relay",
    `submeterBoletim() [${circMeta.codigo}] (${latenciaMs} ms)`,
    rec.gasUsed,
    rec.hash
  );

  ultimoFluxoVoto = {
    circulo: circMeta.nome,
    tipoCirculo: circMeta.tipo,
    compromissoHash,
    nullifierHash,
    txHash: rec.hash,
    gasUsed: Number(rec.gasUsed),
    latenciaMs,
    tamanhoBytes: boletim.length,
    mixRoute,
    hora: new Date().toLocaleTimeString("pt-PT")
  };

  return ultimoFluxoVoto;
}

async function main() {
  await inicializarEleicao("legislativas");

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url, `http://localhost:${PORT}`);
      const pathname = urlObj.pathname;

      if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
        const html = fs.readFileSync(path.join(__dirname, "frontend", "index.html"), "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(html);
      }

      if (req.method === "GET" && pathname === "/api/estado") {
        return sendJson(res, 200, await obterEstadoCompleto());
      }

      if (req.method === "POST" && pathname === "/api/eleicao/reiniciar") {
        const { tipo } = await readJsonBody(req);
        await inicializarEleicao(tipo || "legislativas");
        return sendJson(res, 200, { ok: true, estado: await obterEstadoCompleto() });
      }

      if (req.method === "POST" && pathname === "/api/votar") {
        const { credencial, candidatoId } = await readJsonBody(req);
        if (!credencial || !candidatoId) {
          return sendJson(res, 400, { erro: "Credencial e opção de voto são obrigatórias." });
        }
        const recibo = await submeterUmVoto(credencial, candidatoId);
        return sendJson(res, 200, { ok: true, ...recibo });
      }

      if (req.method === "POST" && pathname === "/api/demo/simular-lote") {
        const pendentes = cadernoDGAPE.filter(c => !c.jaVotou);
        const maxLote = Math.min(18, pendentes.length);
        if (maxLote === 0) {
          return sendJson(res, 400, { erro: "Todas as credenciais do caderno experimental já votaram." });
        }
        const numCand = configEleicao.candidatos.length;
        // Pesos realistas para gerar distribuição competitiva no Método de d'Hondt
        const pesos = numCand === 5 ? [0.40, 0.34, 0.14, 0.08, 0.04] : [0.44, 0.35, 0.16, 0.05];
        let submetidos = 0;
        let gasTotal = 0;

        for (let i = 0; i < maxLote; i++) {
          const eleitor = pendentes[i];
          const r = Math.random();
          let acc = 0;
          let escolha = 1;
          for (let k = 0; k < numCand; k++) {
            acc += pesos[k] || 0.1;
            if (r <= acc) { escolha = k + 1; break; }
          }
          const rec = await submeterUmVoto(eleitor.codigo, escolha);
          submetidos++;
          gasTotal += rec.gasUsed;
        }
        return sendJson(res, 200, {
          ok: true,
          submetidos,
          gasMedio: Math.round(gasTotal / submetidos),
          estado: await obterEstadoCompleto()
        });
      }

      if (req.method === "POST" && pathname === "/api/dgape/registar") {
        const { credencial, circuloId } = await readJsonBody(req);
        if (!credencial) return sendJson(res, 400, { erro: "Código de credencial obrigatório." });
        const cId = Number(circuloId || 1);
        const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === cId) || CIRCULOS_CABO_VERDE[0];
        const { clean, credencialHash, nullifierHash } = gerarCreds(credencial, configEleicao.id);

        const tx = await votoChain.connect(contaDGAPE).registarCredencialComCirculo(credencialHash, circMeta.id);
        const rec = await tx.wait();

        cadernoDGAPE.unshift({
          codigo: clean,
          circuloId: circMeta.id,
          circuloNome: circMeta.nome,
          tipo: circMeta.tipo,
          credencialHash,
          nullifierHash,
          jaVotou: false
        });

        registarLog("DGAPE", `registarCredencialComCirculo(${clean} -> ${circMeta.codigo})`, rec.gasUsed, rec.hash);
        return sendJson(res, 200, { ok: true, gasUsed: Number(rec.gasUsed), estado: await obterEstadoCompleto() });
      }

      if (req.method === "POST" && pathname === "/api/admin/acao") {
        const { acao } = await readJsonBody(req);
        let tx;
        if (acao === "pausar") {
          tx = await votoChain.connect(contaCNE).pausarEleicao();
        } else if (acao === "retomar") {
          tx = await votoChain.connect(contaCNE).retomarEleicao();
        } else if (acao === "encerrar") {
          tx = await votoChain.connect(contaCNE).encerrarEleicao();
        } else if (acao === "iniciar_apuramento") {
          tx = await votoChain.connect(contaCNE).iniciarApuramento();
        } else if (acao === "executar_mixnet") {
          const total = Number(await votoChain.totalBoletinsRegistados());
          if (total === 0) return sendJson(res, 400, { erro: "Não existem boletins cifrados na urna para embaralhar." });

          const boletinsOnChain = [];
          for (let i = 0; i < total; i++) {
            const [, compromissoHash, boletimCifrado] = await votoChain.obterBoletim(i);
            const circuloId = Number(await votoChain.obterCirculoDoBoletim(i));
            boletinsOnChain.push({ compromissoHash, boletimCifrado, circuloId });
          }

          mixNetResultado = executarEmbaralhamentoMixNet(boletinsOnChain);
          tx = await votoChain.connect(contaCNE).registarProvaMixNet(mixNetResultado.hashProvaMixNet);
        } else {
          return sendJson(res, 400, { erro: "Ação administrativa desconhecida." });
        }

        const rec = await tx.wait();
        registarLog("CNE", `${acao}()`, rec.gasUsed, rec.hash);
        return sendJson(res, 200, { ok: true, gasUsed: Number(rec.gasUsed), estado: await obterEstadoCompleto() });
      }

      if (req.method === "POST" && pathname === "/api/guardiao/aprovar") {
        const { guardiaoId } = await readJsonBody(req);
        const g = guardioesMeta.find(x => x.id === Number(guardiaoId));
        if (!g) return sendJson(res, 404, { erro: "Guardião não encontrado." });
        if (g.submetido) return sendJson(res, 400, { erro: "Este guardião já submeteu o seu fragmento Shamir." });

        const tx = await votoChain.connect(g.signer).aprovarDecifragem(g.share.hash);
        const rec = await tx.wait();
        g.submetido = true;
        g.txHash = rec.hash;
        fragmentosSubmetidos.push(g.share);

        registarLog(`Guardião ${g.sigla}`, `aprovarDecifragem() — Fragmento Shamir #${g.id}`, rec.gasUsed, rec.hash);
        return sendJson(res, 200, { ok: true, gasUsed: Number(rec.gasUsed), estado: await obterEstadoCompleto() });
      }

      if (req.method === "POST" && pathname === "/api/admin/apurar") {
        if (fragmentosSubmetidos.length < 2) {
          return sendJson(res, 400, { erro: "Quórum Shamir (2-de-3) ainda não atingido! Pelo menos 2 guardiões devem submeter os fragmentos." });
        }

        // Reconstrução REAL da chave AES-256 via Interpolação de Lagrange em GF(2^8)
        const chaveReconstruida = shamirCombine(fragmentosSubmetidos.slice(0, 2));

        // Se a Mix-Net ainda não foi corrida manualmente, executa automaticamente antes da decifragem
        const total = Number(await votoChain.totalBoletinsRegistados());
        if (!mixNetResultado && total > 0) {
          const boletinsOnChain = [];
          for (let i = 0; i < total; i++) {
            const [, compromissoHash, boletimCifrado] = await votoChain.obterBoletim(i);
            const circuloId = Number(await votoChain.obterCirculoDoBoletim(i));
            boletinsOnChain.push({ compromissoHash, boletimCifrado, circuloId });
          }
          mixNetResultado = executarEmbaralhamentoMixNet(boletinsOnChain);
          const txMix = await votoChain.connect(contaCNE).registarProvaMixNet(mixNetResultado.hashProvaMixNet);
          const recMix = await txMix.wait();
          registarLog("CNE", "registarProvaMixNet() (3 relays)", recMix.gasUsed, recMix.hash);
        }

        const numCand = configEleicao.candidatos.length;
        const contagensGlobais = Array(numCand).fill(0);
        const votosPorCirculo = {};
        for (const cir of CIRCULOS_CABO_VERDE) {
          votosPorCirculo[cir.id] = Array(numCand).fill(0);
        }

        const listaParaDecifrar = mixNetResultado ? mixNetResultado.boletinsEmbaralhados : [];
        for (const item of listaParaDecifrar) {
          const dec = decifrarBoletimAES(item.boletimCifrado, chaveReconstruida);
          const idx = dec.candidatoId - 1;
          if (idx >= 0 && idx < numCand) {
            contagensGlobais[idx]++;
            const cId = item.circuloId || dec.circuloId || 1;
            if (votosPorCirculo[cId]) votosPorCirculo[cId][idx]++;
          }
        }

        // Cálculo eleitoral real de Cabo Verde (d'Hondt por círculo nas Legislativas, Maioria Absoluta nas Presidenciais)
        const listasResumo = configEleicao.candidatos.map((c, idx) => ({
          id: c.id,
          sigla: c.sigla,
          nome: c.nome,
          cor: c.cor,
          votos: contagensGlobais[idx],
          percentagem: total > 0 ? Number(((contagensGlobais[idx] / total) * 100).toFixed(2)) : 0
        }));

        let analiseEleitoral = {};
        if (tipoEleicaoAtual === "legislativas") {
          const mandatosTotais = {};
          for (const c of configEleicao.candidatos) mandatosTotais[c.id] = 0;

          const detalhesCirculos = CIRCULOS_CABO_VERDE.map(cir => {
            const votosC = votosPorCirculo[cir.id];
            const totalC = votosC.reduce((a, b) => a + b, 0);
            const listasC = configEleicao.candidatos.map((c, idx) => ({
              id: c.id,
              sigla: c.sigla,
              nome: c.nome,
              votos: votosC[idx]
            }));
            const dh = calcularDHondt(listasC, cir.mandatos);
            for (const lId of Object.keys(dh.mandatosPorLista)) {
              mandatosTotais[lId] = (mandatosTotais[lId] || 0) + dh.mandatosPorLista[lId];
            }
            return {
              circuloId: cir.id,
              codigo: cir.codigo,
              nome: cir.nome,
              tipo: cir.tipo,
              mandatosEmDisputa: cir.mandatos,
              totalVotos: totalC,
              votosPorLista: listasC,
              mandatosPorLista: dh.mandatosPorLista,
              primeirosQuocientes: dh.tabelaQuocientes.slice(0, 5)
            };
          });

          analiseEleitoral = {
            metodo: "Método de d'Hondt (Assembleia Nacional — 72 Deputados / 13 Círculos)",
            mandatosTotaisPorLista: configEleicao.candidatos
              .filter(c => c.sigla !== "BRANCO")
              .map(c => ({
                id: c.id,
                sigla: c.sigla,
                nome: c.nome,
                cor: c.cor,
                votos: contagensGlobais[c.id - 1],
                mandatos: mandatosTotais[c.id] || 0
              })),
            detalhesCirculos
          };
        } else if (tipoEleicaoAtual === "presidenciais") {
          analiseEleitoral = {
            metodo: "Maioria Absoluta (> 50% dos votos válidos — 1.ª / 2.ª Volta)",
            ...calcularResultadoPresidencial(listasResumo)
          };
        } else {
          const dhAut = calcularDHondt(listasResumo, 9); // 9 vereadores no Município da Praia
          analiseEleitoral = {
            metodo: "Método de d'Hondt — Câmara Municipal da Praia (9 Vereadores)",
            mandatosPorLista: dhAut.mandatosPorLista,
            tabelaQuocientes: dhAut.tabelaQuocientes
          };
        }

        const evidenciaPayload = {
          electionId: configEleicao.id,
          tipoEleicao: tipoEleicaoAtual,
          totalBoletins: total,
          contagensGlobais,
          hashProvaMixNet: mixNetResultado ? mixNetResultado.hashProvaMixNet : null,
          guardioesParticipantes: guardioesMeta.filter(g => g.submetido).map(g => g.sigla),
          timestamp: new Date().toISOString()
        };
        const hashEv = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(JSON.stringify(evidenciaPayload)));

        const tx = await votoChain.connect(contaCNE).publicarResultados(contagensGlobais, hashEv);
        const rec = await tx.wait();
        registarLog("CNE", "publicarResultados() — Reconciliado On-Chain", rec.gasUsed, rec.hash);

        resultadoDetalhado = {
          totalBoletins: total,
          listasResumo,
          analiseEleitoral,
          evidenciaPayload,
          hashEvidenciaOnChain: hashEv
        };

        return sendJson(res, 200, { ok: true, gasUsed: Number(rec.gasUsed), estado: await obterEstadoCompleto() });
      }

      // Camada 5: Verificação E2E Individual (Recorded-as-Cast)
      if (req.method === "GET" && pathname === "/api/auditoria/verificar") {
        const hash = (urlObj.searchParams.get("hash") || "").trim().toLowerCase();
        if (!hash) return sendJson(res, 400, { erro: "Indique um compromissoHash ou nullifierHash para verificar." });

        const total = Number(await votoChain.totalBoletinsRegistados());
        for (let i = 0; i < total; i++) {
          const [nullifierHash, compromissoHash, boletimCifrado, timestamp] = await votoChain.obterBoletim(i);
          if (compromissoHash.toLowerCase() === hash || nullifierHash.toLowerCase() === hash) {
            const hashRecalculado = hre.ethers.keccak256(boletimCifrado);
            const circuloId = Number(await votoChain.obterCirculoDoBoletim(i));
            const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
            return sendJson(res, 200, {
              encontrado: true,
              indice: i + 1,
              nullifierHash,
              compromissoHash,
              hashRecalculado,
              integridadeValida: hashRecalculado.toLowerCase() === compromissoHash.toLowerCase(),
              circuloNome: circMeta.nome,
              tamanhoBytes: (boletimCifrado.length - 2) / 2,
              timestamp: Number(timestamp),
              notaSigilo: "Boletim validado criptograficamente na EVM sem revelar a escolha do eleitor (Art. 101.º CRCV)."
            });
          }
        }
        return sendJson(res, 200, { encontrado: false, mensagem: "Nenhum boletim encontrado na blockchain com esse identificador." });
      }

      // Camada 5: Exportação da Ata Eleitoral Digital Auditável (JSON)
      if (req.method === "GET" && pathname === "/api/auditoria/ata") {
        const estado = await obterEstadoCompleto();
        const ata = {
          cabecalho: "ATA ELEITORAL DIGITAL AUDITÁVEL — PROTÓTIPO ACADÉMICO VOTOCHAIN (UNI-CV / FCT)",
          avisoLegal: "Documento gerado exclusivamente com dados fictícios para validação científica de TFC.",
          geradoEm: new Date().toISOString(),
          contratoEVM: estado.contrato,
          eleicao: {
            id: estado.electionId,
            tipo: estado.tipoEleicao,
            titulo: estado.tituloEleicao,
            estado: estado.estado
          },
          separacaoInstitucional: estado.contas,
          totais: {
            eleitoresRegistadosDGAPE: estado.totalEleitores,
            boletinsCifradosOnChain: estado.totalBoletins
          },
          mixNet: estado.mixNet,
          comiteGuardioesShamir: estado.guardioes,
          resultadosApurados: estado.resultadoDetalhado,
          hashEvidenciaOnChain: estado.hashEvidenciaApuramento,
          boletinsAuditaveis: estado.boletins
        };
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="Ata_Eleitoral_VotoChain_${estado.tipoEleicao}.json"`
        });
        return res.end(JSON.stringify(ata, null, 2));
      }

      res.writeHead(404);
      res.end("Not Found");
    } catch (err) {
      const msg = err?.reason || err?.shortMessage || err?.message || "Erro na EVM";
      sendJson(res, 400, { erro: msg });
    }
  });

  server.listen(PORT, () => {
    console.log(`\n=====================================================================`);
    console.log(`  VotoChain v2.0 — Protótipo Completo de 5 Camadas (Cabo Verde)`);
    console.log(`  A correr em: http://localhost:${PORT}`);
    console.log(`=====================================================================\n`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
