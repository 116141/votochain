/**
 * Serviço de Orquestração Blockchain (Camadas 2, 3, 4 e 5)
 * Gere o ciclo de vida da eleição na EVM Hardhat com contas institucionais separadas:
 *  - CNE, DGAPE, Mix-Net Exit Relay e Comité de Guardiões (Shamir 2-de-3).
 */

const crypto = require("crypto");
const hre = require("hardhat");
const {
  CIRCULOS_CABO_VERDE,
  TIPOS_ELEICAO,
  ESTADOS_ELEICAO,
  gerarCadernoExperimentalDGAPE
} = require("../config/caboverde.config");
const { calcularDHondt, calcularResultadoPresidencial } = require("./dhondt.service");
const { shamirSplit, shamirCombine, cifrarBoletimAES, decifrarBoletimAES } = require("./crypto.service");
const { MIXNET_RELAYS, encaminharViaMixNet, executarEmbaralhamentoMixNet } = require("./mixnet.service");

const state = {
  votoChain: null,
  tipoEleicaoAtual: "legislativas",
  configEleicao: TIPOS_ELEICAO.legislativas,
  contaCNE: null,
  contaDGAPE: null,
  contaRelay: null,
  guardioesMeta: [],
  chaveCifragemSessao: null,
  fragmentosSubmetidos: [],
  mixNetResultado: null,
  resultadoDetalhado: null,
  cadernoDGAPE: [],
  logsTransacoes: [],
  ultimoFluxoVoto: null
};

function gerarCreds(codigo, electionId) {
  const clean = String(codigo || "").trim().toUpperCase();
  const credencialHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`CRED_${clean}`));
  const nullifierHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`NULLIFIER_${clean}_ELECTION_${electionId}`));
  return { clean, credencialHash, nullifierHash };
}

function registarLog(ator, acao, gas, txHash) {
  state.logsTransacoes.unshift({
    ator,
    acao,
    gas: Number(gas || 0),
    txHash: txHash || "—",
    hora: new Date().toLocaleTimeString("pt-PT")
  });
}

async function inicializarEleicao(tipoChave = "legislativas") {
  state.tipoEleicaoAtual = TIPOS_ELEICAO[tipoChave] ? tipoChave : "legislativas";
  state.configEleicao = TIPOS_ELEICAO[state.tipoEleicaoAtual];
  state.logsTransacoes = [];
  state.fragmentosSubmetidos = [];
  state.mixNetResultado = null;
  state.resultadoDetalhado = null;
  state.ultimoFluxoVoto = null;

  const signers = await hre.ethers.getSigners();
  state.contaCNE = signers[0];
  state.contaDGAPE = signers[1];
  state.contaRelay = signers[2];

  const chaveMestre = crypto.randomBytes(32);
  state.chaveCifragemSessao = Buffer.from(chaveMestre);
  const shares = shamirSplit(chaveMestre, 3, 2);

  state.guardioesMeta = [
    {
      id: 1,
      instituicao: "CNE — Comissão Nacional de Eleições",
      sigla: "CNE",
      signer: signers[3],
      address: await signers[3].getAddress(),
      share: shares[0],
      submetido: false,
      txHash: null
    },
    {
      id: 2,
      instituicao: "Tribunal Constitucional de Cabo Verde",
      sigla: "TC",
      signer: signers[4],
      address: await signers[4].getAddress(),
      share: shares[1],
      submetido: false,
      txHash: null
    },
    {
      id: 3,
      instituicao: "Observatório da Sociedade Civil / Uni-CV",
      sigla: "OSC",
      signer: signers[5],
      address: await signers[5].getAddress(),
      share: shares[2],
      submetido: false,
      txHash: null
    }
  ];

  const Factory = await hre.ethers.getContractFactory("VotoChainCore", state.contaCNE);
  state.votoChain = await Factory.deploy(state.configEleicao.id, state.configEleicao.titulo);
  await state.votoChain.waitForDeployment();
  const depRec = await state.votoChain.deploymentTransaction().wait();
  registarLog("CNE", `Deploy VotoChainCore (${state.configEleicao.chave})`, depRec.gasUsed, depRec.hash);

  const txDgape = await state.votoChain.connect(state.contaCNE).definirDGAPE(await state.contaDGAPE.getAddress());
  const recDgape = await txDgape.wait();
  registarLog("CNE", "definirDGAPE() — Separação institucional Art. 95.º", recDgape.gasUsed, recDgape.hash);

  const txGuard = await state.votoChain
    .connect(state.contaCNE)
    .configurarGuardioes(state.guardioesMeta.map(g => g.address), 2);
  const recGuard = await txGuard.wait();
  registarLog("CNE", "configurarGuardioes(3 guardiões, quórum 2-de-3)", recGuard.gasUsed, recGuard.hash);

  const nomes = state.configEleicao.candidatos.map(c => `${c.sigla} — ${c.nome}`);
  const lemas = state.configEleicao.candidatos.map(c => c.lema);
  const txConf = await state.votoChain.connect(state.contaCNE).configurarCandidatos(nomes, lemas);
  const recConf = await txConf.wait();
  registarLog("CNE", `configurarCandidatos(${nomes.length} opções fictícias)`, recConf.gasUsed, recConf.hash);

  state.cadernoDGAPE = gerarCadernoExperimentalDGAPE().map(item => {
    const { credencialHash, nullifierHash } = gerarCreds(item.codigo, state.configEleicao.id);
    return { ...item, credencialHash, nullifierHash, jaVotou: false };
  });

  const txLote = await state.votoChain.connect(state.contaDGAPE).registarCredenciaisComCirculosEmLote(
    state.cadernoDGAPE.map(c => c.credencialHash),
    state.cadernoDGAPE.map(c => c.circuloId)
  );
  const recLote = await txLote.wait();
  registarLog(
    "DGAPE",
    `registarCredenciaisComCirculosEmLote(${state.cadernoDGAPE.length} eleitores — 13 círculos)`,
    recLote.gasUsed,
    recLote.hash
  );

  const txAbrir = await state.votoChain.connect(state.contaCNE).abrirEleicao();
  const recAbrir = await txAbrir.wait();
  registarLog("CNE", "abrirEleicao() — Urna aberta", recAbrir.gasUsed, recAbrir.hash);

  return {
    contrato: await state.votoChain.getAddress(),
    cne: await state.contaCNE.getAddress(),
    dgape: await state.contaDGAPE.getAddress(),
    relay: await state.contaRelay.getAddress()
  };
}

async function obterEstadoCompleto() {
  const { votoChain, configEleicao } = state;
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

  const participacaoPorCirculo = {};
  for (const cir of CIRCULOS_CABO_VERDE) {
    participacaoPorCirculo[cir.id] = {
      id: cir.id,
      codigo: cir.codigo,
      nome: cir.nome,
      tipo: cir.tipo,
      mandatos: cir.mandatos,
      registados: state.cadernoDGAPE.filter(e => e.circuloId === cir.id).length,
      votosRegistados: 0
    };
  }

  const boletins = [];
  for (let i = 0; i < totalBoletins; i++) {
    const [nullifierHash, compromissoHash, boletimCifrado, timestamp] = await votoChain.obterBoletim(i);
    const circuloId = Number(await votoChain.obterCirculoDoBoletim(i));
    const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
    if (participacaoPorCirculo[circuloId]) participacaoPorCirculo[circuloId].votosRegistados++;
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
    tipoEleicao: state.tipoEleicaoAtual,
    tituloEleicao: configEleicao.titulo,
    regraEleicao: configEleicao.regra,
    electionId: configEleicao.id,
    estado: ESTADOS_ELEICAO[estadoIdx],
    estadoIdx,
    totalEleitores,
    totalBoletins,
    contas: {
      cne: await state.contaCNE.getAddress(),
      dgape: await state.contaDGAPE.getAddress(),
      relay: await state.contaRelay.getAddress()
    },
    circulos: CIRCULOS_CABO_VERDE,
    participacaoPorCirculo: Object.values(participacaoPorCirculo),
    cadernoResumo: state.cadernoDGAPE.map(c => ({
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
      executada: Boolean(state.mixNetResultado),
      hashProvaOnChain: await votoChain.hashProvaMixNet(),
      rondas: state.mixNetResultado ? state.mixNetResultado.rondas : []
    },
    guardioes: {
      quorum,
      aprovacoes,
      quorumAtingido: aprovacoes >= quorum,
      lista: state.guardioesMeta.map(g => ({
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
    resultadoDetalhado: state.resultadoDetalhado,
    hashEvidenciaApuramento: await votoChain.hashEvidenciaApuramento(),
    ultimoFluxoVoto: state.ultimoFluxoVoto,
    logs: state.logsTransacoes.slice(0, 30)
  };
}

async function submeterVoto(credencialCodigo, candidatoId) {
  const { clean, credencialHash, nullifierHash } = gerarCreds(credencialCodigo, state.configEleicao.id);
  const registoLocal = state.cadernoDGAPE.find(c => c.codigo === clean);
  const circuloId = registoLocal ? registoLocal.circuloId : 1;

  const boletim = cifrarBoletimAES(candidatoId, circuloId, state.chaveCifragemSessao);
  const compromissoHash = hre.ethers.keccak256(boletim);
  const mixRoute = encaminharViaMixNet(compromissoHash);

  const t0 = performance.now();
  const tx = await state.votoChain
    .connect(state.contaRelay)
    .submeterBoletim(credencialHash, nullifierHash, boletim, compromissoHash);
  const rec = await tx.wait();
  const latenciaMs = Number((performance.now() - t0).toFixed(2));

  if (registoLocal) registoLocal.jaVotou = true;

  const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
  registarLog("Mix-Net Relay", `submeterBoletim() [${circMeta.codigo}] (${latenciaMs} ms)`, rec.gasUsed, rec.hash);

  state.ultimoFluxoVoto = {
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
  return state.ultimoFluxoVoto;
}

async function simularLoteNacional() {
  const pendentes = state.cadernoDGAPE.filter(c => !c.jaVotou);
  const maxLote = Math.min(18, pendentes.length);
  if (maxLote === 0) throw new Error("Todas as credenciais do caderno experimental já votaram.");

  const numCand = state.configEleicao.candidatos.length;
  const pesos = state.configEleicao.pesosDemo || Array(numCand).fill(1 / numCand);
  let submetidos = 0;
  let gasTotal = 0;

  for (let i = 0; i < maxLote; i++) {
    const r = Math.random();
    let acc = 0;
    let escolha = 1;
    for (let k = 0; k < numCand; k++) {
      acc += pesos[k] || 0.1;
      if (r <= acc) { escolha = k + 1; break; }
    }
    const rec = await submeterVoto(pendentes[i].codigo, escolha);
    submetidos++;
    gasTotal += rec.gasUsed;
  }

  return { submetidos, gasMedio: Math.round(gasTotal / submetidos) };
}

async function registarEleitorDGAPE(credencial, circuloId) {
  const cId = Number(circuloId || 1);
  const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === cId) || CIRCULOS_CABO_VERDE[0];
  const { clean, credencialHash, nullifierHash } = gerarCreds(credencial, state.configEleicao.id);

  const tx = await state.votoChain.connect(state.contaDGAPE).registarCredencialComCirculo(credencialHash, circMeta.id);
  const rec = await tx.wait();

  state.cadernoDGAPE.unshift({
    codigo: clean,
    circuloId: circMeta.id,
    circuloNome: circMeta.nome,
    tipo: circMeta.tipo,
    credencialHash,
    nullifierHash,
    jaVotou: false
  });
  registarLog("DGAPE", `registarCredencialComCirculo(${clean} -> ${circMeta.codigo})`, rec.gasUsed, rec.hash);
  return { gasUsed: Number(rec.gasUsed) };
}

async function executarAcaoCNE(acao) {
  let tx;
  if (acao === "pausar") tx = await state.votoChain.connect(state.contaCNE).pausarEleicao();
  else if (acao === "retomar") tx = await state.votoChain.connect(state.contaCNE).retomarEleicao();
  else if (acao === "encerrar") tx = await state.votoChain.connect(state.contaCNE).encerrarEleicao();
  else if (acao === "iniciar_apuramento") tx = await state.votoChain.connect(state.contaCNE).iniciarApuramento();
  else if (acao === "executar_mixnet") {
    const total = Number(await state.votoChain.totalBoletinsRegistados());
    if (total === 0) throw new Error("Não existem boletins cifrados na urna para embaralhar.");
    const boletinsOnChain = [];
    for (let i = 0; i < total; i++) {
      const [, compromissoHash, boletimCifrado] = await state.votoChain.obterBoletim(i);
      const circuloId = Number(await state.votoChain.obterCirculoDoBoletim(i));
      boletinsOnChain.push({ compromissoHash, boletimCifrado, circuloId });
    }
    state.mixNetResultado = executarEmbaralhamentoMixNet(boletinsOnChain);
    tx = await state.votoChain.connect(state.contaCNE).registarProvaMixNet(state.mixNetResultado.hashProvaMixNet);
  } else {
    throw new Error("Ação administrativa desconhecida.");
  }

  const rec = await tx.wait();
  registarLog("CNE", `${acao}()`, rec.gasUsed, rec.hash);
  return { gasUsed: Number(rec.gasUsed) };
}

async function aprovarGuardiao(guardiaoId) {
  const g = state.guardioesMeta.find(x => x.id === Number(guardiaoId));
  if (!g) throw new Error("Guardião não encontrado.");
  if (g.submetido) throw new Error("Este guardião já submeteu o seu fragmento Shamir.");

  const tx = await state.votoChain.connect(g.signer).aprovarDecifragem(g.share.hash);
  const rec = await tx.wait();
  g.submetido = true;
  g.txHash = rec.hash;
  state.fragmentosSubmetidos.push(g.share);

  registarLog(`Guardião ${g.sigla}`, `aprovarDecifragem() — Fragmento Shamir #${g.id}`, rec.gasUsed, rec.hash);
  return { gasUsed: Number(rec.gasUsed) };
}

async function executarApuramentoFinal() {
  if (state.fragmentosSubmetidos.length < 2) {
    throw new Error("Quórum Shamir (2-de-3) ainda não atingido! Pelo menos 2 guardiões devem submeter os fragmentos.");
  }

  const chaveReconstruida = shamirCombine(state.fragmentosSubmetidos.slice(0, 2));
  const total = Number(await state.votoChain.totalBoletinsRegistados());

  if (!state.mixNetResultado && total > 0) {
    await executarAcaoCNE("executar_mixnet");
  }

  const { configEleicao, tipoEleicaoAtual } = state;
  const numCand = configEleicao.candidatos.length;
  const contagensGlobais = Array(numCand).fill(0);
  const votosPorCirculo = {};
  for (const cir of CIRCULOS_CABO_VERDE) votosPorCirculo[cir.id] = Array(numCand).fill(0);

  const listaParaDecifrar = state.mixNetResultado ? state.mixNetResultado.boletinsEmbaralhados : [];
  for (const item of listaParaDecifrar) {
    const dec = decifrarBoletimAES(item.boletimCifrado, chaveReconstruida);
    const idx = dec.candidatoId - 1;
    if (idx >= 0 && idx < numCand) {
      contagensGlobais[idx]++;
      const cId = item.circuloId || dec.circuloId || 1;
      if (votosPorCirculo[cId]) votosPorCirculo[cId][idx]++;
    }
  }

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
    const dhAut = calcularDHondt(listasResumo, 9);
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
    hashProvaMixNet: state.mixNetResultado ? state.mixNetResultado.hashProvaMixNet : null,
    guardioesParticipantes: state.guardioesMeta.filter(g => g.submetido).map(g => g.sigla),
    timestamp: new Date().toISOString()
  };
  const hashEv = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(JSON.stringify(evidenciaPayload)));

  const tx = await state.votoChain.connect(state.contaCNE).publicarResultados(contagensGlobais, hashEv);
  const rec = await tx.wait();
  registarLog("CNE", "publicarResultados() — Reconciliado On-Chain", rec.gasUsed, rec.hash);

  const totalInscritos = Number(await state.votoChain.totalEleitoresRegistados());
  const abstencaoTotal = Math.max(0, totalInscritos - total);
  const taxaParticipacao = totalInscritos > 0 ? Number(((total / totalInscritos) * 100).toFixed(2)) : 0;
  const taxaAbstencao = totalInscritos > 0 ? Number(((abstencaoTotal / totalInscritos) * 100).toFixed(2)) : 0;
  const votosBrancos = listasResumo.filter(l => l.sigla === "BRANCO").reduce((a, l) => a + l.votos, 0);
  const votosValidos = Math.max(0, total - votosBrancos);

  state.resultadoDetalhado = {
    totalInscritos,
    totalBoletins: total,
    abstencaoTotal,
    taxaParticipacao,
    taxaAbstencao,
    votosValidos,
    votosBrancos,
    listasResumo,
    analiseEleitoral,
    evidenciaPayload,
    hashEvidenciaOnChain: hashEv
  };

  return { gasUsed: Number(rec.gasUsed) };
}

async function verificarReciboE2E(hashRaw) {
  const hash = String(hashRaw || "").trim().toLowerCase();
  if (!hash) throw new Error("Indique um compromissoHash ou nullifierHash para verificar.");

  const total = Number(await state.votoChain.totalBoletinsRegistados());
  for (let i = 0; i < total; i++) {
    const [nullifierHash, compromissoHash, boletimCifrado, timestamp] = await state.votoChain.obterBoletim(i);
    if (compromissoHash.toLowerCase() === hash || nullifierHash.toLowerCase() === hash) {
      const hashRecalculado = hre.ethers.keccak256(boletimCifrado);
      const circuloId = Number(await state.votoChain.obterCirculoDoBoletim(i));
      const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
      return {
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
      };
    }
  }
  return { encontrado: false, mensagem: "Nenhum boletim encontrado na blockchain com esse identificador." };
}

module.exports = {
  inicializarEleicao,
  obterEstadoCompleto,
  submeterVoto,
  simularLoteNacional,
  registarEleitorDGAPE,
  executarAcaoCNE,
  aprovarGuardiao,
  executarApuramentoFinal,
  verificarReciboE2E
};
