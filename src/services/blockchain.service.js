/**
 * Serviço de Orquestração Blockchain Multi-Eleição (Camadas 2, 3, 4 e 5)
 * Mantém as 3 eleições oficiais de Cabo Verde em contratos independentes na EVM:
 *  - Todas iniciam no estado `Configurada` (nenhuma abre automaticamente).
 *  - Apenas a CNE pode abrir uma eleição (`abrirEleicao`), e apenas UMA eleição
 *    pode estar `Aberta` em simultâneo.
 *  - Alternar de eleição na interface preserva todos os votos e estados das restantes.
 */

const crypto = require("crypto");
const hre = require("hardhat");
const {
  PARTIDOS_CABO_VERDE,
  CIRCULOS_CABO_VERDE,
  TIPOS_ELEICAO,
  ESTADOS_ELEICAO,
  gerarCadernoExperimentalDGAPE
} = require("../config/caboverde.config");
const { calcularDHondt, calcularResultadoPresidencial } = require("./dhondt.service");
const { shamirSplit, shamirCombine, cifrarBoletimAES, decifrarBoletimAES } = require("./crypto.service");
const { MIXNET_RELAYS, encaminharViaMixNet, executarEmbaralhamentoMixNet } = require("./mixnet.service");

const CHAVES_ELEICOES = ["legislativas", "presidenciais", "autarquicas"];

let contaCNE = null;
let contaDGAPE = null;
let contaRelay = null;
let signersGuardioes = [];

const instancias = {}; // { legislativas: {...}, presidenciais: {...}, autarquicas: {...} }
let tipoSelecionado = "legislativas";

function getAtual() {
  return instancias[tipoSelecionado];
}

function gerarCreds(codigo, electionId) {
  const clean = String(codigo || "").trim().toUpperCase();
  const credencialHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`CRED_${clean}`));
  const nullifierHash = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`NULLIFIER_${clean}_ELECTION_${electionId}`));
  return { clean, credencialHash, nullifierHash };
}

function registarLog(inst, ator, acao, gas, txHash) {
  inst.logsTransacoes.unshift({
    ator,
    acao,
    gas: Number(gas || 0),
    txHash: txHash || "—",
    hora: new Date().toLocaleTimeString("pt-PT")
  });
}

async function criarInstanciaEleicao(tipoChave, opcoesCustom = null) {
  const isCustom = Boolean(opcoesCustom);
  const tipoRegra = isCustom ? opcoesCustom.tipoRegra : tipoChave;
  const baseCfg = TIPOS_ELEICAO[tipoRegra] || TIPOS_ELEICAO.legislativas;
  const configEleicao = isCustom
    ? {
        id: Math.floor(20260000 + Math.random() * 90000),
        chave: tipoChave,
        tipoRegra,
        titulo: opcoesCustom.nome,
        regra: baseCfg.regra,
        pesosDemo: null,
        candidatos: [] // Nasce vazia no estado Criada para a CNE associar candidatos!
      }
    : { ...baseCfg, tipoRegra, candidatos: baseCfg.candidatos.map(c => ({ ...c })) };

  const chaveMestre = crypto.randomBytes(32);
  const shares = shamirSplit(chaveMestre, 3, 2);

  const guardioesMeta = [
    {
      id: 1,
      instituicao: "CNE — Comissão Nacional de Eleições",
      sigla: "CNE",
      signer: signersGuardioes[0],
      address: await signersGuardioes[0].getAddress(),
      share: shares[0],
      submetido: false,
      txHash: null
    },
    {
      id: 2,
      instituicao: "Tribunal Constitucional de Cabo Verde",
      sigla: "TC",
      signer: signersGuardioes[1],
      address: await signersGuardioes[1].getAddress(),
      share: shares[1],
      submetido: false,
      txHash: null
    },
    {
      id: 3,
      instituicao: "Observatório da Sociedade Civil / Uni-CV",
      sigla: "OSC",
      signer: signersGuardioes[2],
      address: await signersGuardioes[2].getAddress(),
      share: shares[2],
      submetido: false,
      txHash: null
    }
  ];

  const inst = {
    tipoChave,
    tipoRegra,
    configEleicao,
    votoChain: null,
    guardioesMeta,
    chaveCifragemSessao: Buffer.from(chaveMestre),
    fragmentosSubmetidos: [],
    mixNetResultado: null,
    resultadoDetalhado: null,
    cadernoDGAPE: [],
    logsTransacoes: [],
    ocorrencias: [],
    ultimoFluxoVoto: null
  };

  const Factory = await hre.ethers.getContractFactory("VotoChainCore", contaCNE);
  inst.votoChain = await Factory.deploy(configEleicao.id, configEleicao.titulo);
  await inst.votoChain.waitForDeployment();
  const depRec = await inst.votoChain.deploymentTransaction().wait();
  registarLog(inst, "CNE", `Deploy VotoChainCore (${configEleicao.titulo})`, depRec.gasUsed, depRec.hash);

  const txDgape = await inst.votoChain.connect(contaCNE).definirDGAPE(await contaDGAPE.getAddress());
  const recDgape = await txDgape.wait();
  registarLog(inst, "CNE", "definirDGAPE() — Separação institucional Art. 95.º", recDgape.gasUsed, recDgape.hash);

  const txGuard = await inst.votoChain
    .connect(contaCNE)
    .configurarGuardioes(guardioesMeta.map(g => g.address), 2);
  const recGuard = await txGuard.wait();
  registarLog(inst, "CNE", "configurarGuardioes(3 guardiões, quórum 2-de-3)", recGuard.gasUsed, recGuard.hash);

  if (!isCustom && configEleicao.candidatos.length > 0) {
    const nomes = configEleicao.candidatos.map(c => `${c.sigla} — ${c.nome}`);
    const lemas = configEleicao.candidatos.map(c => c.lema);
    const txConf = await inst.votoChain.connect(contaCNE).configurarCandidatos(nomes, lemas);
    const recConf = await txConf.wait();
    registarLog(inst, "CNE", `configurarCandidatos(${nomes.length} opções)`, recConf.gasUsed, recConf.hash);
  }

  inst.cadernoDGAPE = gerarCadernoExperimentalDGAPE().map(item => {
    const { credencialHash, nullifierHash } = gerarCreds(item.codigo, configEleicao.id);
    return { ...item, credencialHash, nullifierHash, jaVotou: false };
  });

  const txLote = await inst.votoChain.connect(contaDGAPE).registarCredenciaisComCirculosEmLote(
    inst.cadernoDGAPE.map(c => c.credencialHash),
    inst.cadernoDGAPE.map(c => c.circuloId)
  );
  const recLote = await txLote.wait();
  registarLog(
    inst,
    "DGAPE",
    `registarCredenciaisComCirculosEmLote(${inst.cadernoDGAPE.length} eleitores — 13 círculos)`,
    recLote.gasUsed,
    recLote.hash
  );

  instancias[tipoChave] = inst;
  return inst;
}

async function inicializarEleicao(tipoPadrao = "legislativas") {
  const signers = await hre.ethers.getSigners();
  contaCNE = signers[0];
  contaDGAPE = signers[1];
  contaRelay = signers[2];
  signersGuardioes = [signers[3], signers[4], signers[5]];

  for (const chave of CHAVES_ELEICOES) {
    await criarInstanciaEleicao(chave);
  }
  tipoSelecionado = TIPOS_ELEICAO[tipoPadrao] ? tipoPadrao : "legislativas";

  return {
    contrato: await getAtual().votoChain.getAddress(),
    cne: await contaCNE.getAddress(),
    dgape: await contaDGAPE.getAddress(),
    relay: await contaRelay.getAddress()
  };
}

async function selecionarEleicao(tipoChave) {
  if (!instancias[tipoChave]) throw new Error("Tipo de eleição desconhecido.");
  tipoSelecionado = tipoChave;
  return obterEstadoCompleto();
}

async function reiniciarEleicaoAtual(tipoChave) {
  const alvo = instancias[tipoChave] ? tipoChave : tipoSelecionado;
  if (TIPOS_ELEICAO[alvo]) {
    await criarInstanciaEleicao(alvo);
  } else {
    const antiga = instancias[alvo];
    await criarInstanciaEleicao(alvo, { nome: antiga.configEleicao.titulo, tipoRegra: antiga.tipoRegra });
  }
  tipoSelecionado = alvo;
  return obterEstadoCompleto();
}

async function resetTotalBD() {
  for (const k of Object.keys(instancias)) delete instancias[k];
  for (const chave of CHAVES_ELEICOES) {
    await criarInstanciaEleicao(chave);
  }
  tipoSelecionado = "legislativas";
  return obterEstadoCompleto();
}

async function importarLoteDGAPE(registos) {
  const inst = getAtual();
  if (!Array.isArray(registos) || registos.length === 0) {
    throw new Error("Nenhum registo válido encontrado no ficheiro CSV.");
  }
  let importados = 0;
  let ignorados = 0;
  let gasTotal = 0;
  for (const item of registos) {
    const clean = String(item.credencial || "").trim().toUpperCase();
    if (!clean || inst.cadernoDGAPE.some(c => c.codigo === clean)) {
      ignorados++;
      continue;
    }
    const res = await registarEleitorDGAPE(clean, item.circuloId || 1);
    gasTotal += res.gasUsed;
    importados++;
  }
  if (importados === 0) {
    throw new Error(`Nenhuma credencial nova importada (${ignorados} duplicadas ou inválidas).`);
  }
  return { importados, ignorados, gasUsed: gasTotal };
}

async function criarNovaEleicao({ nome, tipoRegra }) {
  const cleanNome = String(nome || "").trim();
  if (!cleanNome) throw new Error("Indique o nome da nova eleição.");
  const regra = ["legislativas", "presidenciais", "autarquicas"].includes(tipoRegra) ? tipoRegra : "legislativas";
  const chave = `custom_${Date.now()}`;
  await criarInstanciaEleicao(chave, { nome: cleanNome, tipoRegra: regra });
  tipoSelecionado = chave;
  return obterEstadoCompleto();
}

async function adicionarCandidatoEleicao({ partidoSigla, nomeCandidato, lema }) {
  const inst = getAtual();
  const estadoIdx = Number(await inst.votoChain.estadoAtual());
  if (estadoIdx !== 0) {
    throw new Error("O boletim desta eleição já foi selado (imutável — RF02). Crie uma nova eleição para adicionar candidatos.");
  }
  const cleanNome = String(nomeCandidato || "").trim();
  if (!cleanNome) throw new Error("Indique o nome do candidato ou cabeça de lista.");

  const partido = PARTIDOS_CABO_VERDE.find(p => p.sigla === partidoSigla) || PARTIDOS_CABO_VERDE[PARTIDOS_CABO_VERDE.length - 1];
  const novoId = inst.configEleicao.candidatos.length + 1;
  inst.configEleicao.candidatos.push({
    id: novoId,
    sigla: partido.sigla,
    partidoNome: partido.nome,
    nome: `${cleanNome} (${partido.sigla === "INDEP" ? "Independente" : partido.sigla})`,
    cor: partido.cor,
    logo: partido.logo,
    lema: String(lema || "").trim() || `${partido.nome} — Candidatura admitida`
  });
  return obterEstadoCompleto();
}

async function sortearOrdemBoletim() {
  const inst = getAtual();
  const estadoIdx = Number(await inst.votoChain.estadoAtual());
  if (estadoIdx !== 0) throw new Error("O sorteio só pode ser executado antes de selar o boletim.");
  if (inst.configEleicao.candidatos.length < 2) throw new Error("Adicione pelo menos 2 candidatos antes de sortear.");

  const arr = inst.configEleicao.candidatos;
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  arr.forEach((c, idx) => (c.id = idx + 1));
  registarLog(inst, "CNE / TC", `Sorteio público da ordem do boletim (${arr.length} candidaturas)`, 0, "Off-chain");
  return obterEstadoCompleto();
}

async function selarConfiguracaoBoletim() {
  const inst = getAtual();
  const estadoIdx = Number(await inst.votoChain.estadoAtual());
  if (estadoIdx !== 0) throw new Error("Esta eleição já tem o boletim selado.");
  if (inst.configEleicao.candidatos.length < 2) {
    throw new Error("Associe pelo menos 2 candidatos/partidos antes de selar o boletim.");
  }

  // Inclui automaticamente Voto em Branco conforme o Código Eleitoral
  const temBranco = inst.configEleicao.candidatos.some(c => c.sigla === "BRANCO");
  if (!temBranco) {
    inst.configEleicao.candidatos.push({
      id: inst.configEleicao.candidatos.length + 1,
      sigla: "BRANCO",
      nome: "Voto em Branco",
      cor: "#64748B",
      logo: "/img/branco.svg",
      lema: "Expressão democrática prevista no Código Eleitoral"
    });
  }

  const nomes = inst.configEleicao.candidatos.map(c => `${c.sigla} — ${c.nome}`);
  const lemas = inst.configEleicao.candidatos.map(c => c.lema);
  const txConf = await inst.votoChain.connect(contaCNE).configurarCandidatos(nomes, lemas);
  const recConf = await txConf.wait();
  registarLog(inst, "CNE", `configurarCandidatos(${nomes.length} opções) — Boletim selado (RF02)`, recConf.gasUsed, recConf.hash);
  return { gasUsed: Number(recConf.gasUsed), estado: await obterEstadoCompleto() };
}

async function obterResumoTodasEleicoes() {
  const lista = [];
  for (const chave of Object.keys(instancias)) {
    const inst = instancias[chave];
    const idx = Number(await inst.votoChain.estadoAtual());
    lista.push({
      chave,
      titulo: inst.configEleicao.titulo,
      tipoRegra: inst.tipoRegra,
      estado: ESTADOS_ELEICAO[idx],
      boletins: Number(await inst.votoChain.totalBoletinsRegistados())
    });
  }
  return lista;
}

async function obterEstadoCompleto() {
  const inst = getAtual();
  const { votoChain, configEleicao } = inst;
  const estadoIdx = Number(await votoChain.estadoAtual());
  const totalBoletins = Number(await votoChain.totalBoletinsRegistados());
  const totalEleitores = Number(await votoChain.totalEleitoresRegistados());
  const totalCandidatos = Number(await votoChain.totalCandidatos());
  const quorum = Number(await votoChain.quorumGuardioes());
  const aprovacoes = Number(await votoChain.totalAprovacoesDecifragem());

  const candidatos = [];
  if (totalCandidatos > 0) {
    for (let i = 1; i <= totalCandidatos; i++) {
      const c = await votoChain.candidatos(i);
      const meta = configEleicao.candidatos[i - 1] || { sigla: `L${i}`, cor: "#1D4ED8", logo: "/img/indep.svg", lema: "" };
      candidatos.push({
        id: Number(c.id),
        sigla: meta.sigla,
        nome: meta.nome,
        cor: meta.cor,
        logo: meta.logo || "/img/indep.svg",
        lema: meta.lema,
        totalVotos: Number(c.totalVotos)
      });
    }
  } else {
    // Estado Criada: devolve candidatos ainda em preparação antes da selagem on-chain
    for (const meta of configEleicao.candidatos) {
      candidatos.push({ ...meta, totalVotos: 0 });
    }
  }

  const participacaoPorCirculo = {};
  for (const cir of CIRCULOS_CABO_VERDE) {
    participacaoPorCirculo[cir.id] = {
      id: cir.id,
      codigo: cir.codigo,
      nome: cir.nome,
      tipo: cir.tipo,
      mandatos: cir.mandatos,
      registados: inst.cadernoDGAPE.filter(e => e.circuloId === cir.id).length,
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
    tipoEleicao: inst.tipoChave,
    tipoRegra: inst.tipoRegra,
    tituloEleicao: configEleicao.titulo,
    regraEleicao: configEleicao.regra,
    electionId: configEleicao.id,
    estado: ESTADOS_ELEICAO[estadoIdx],
    estadoIdx,
    partidosCatalogo: PARTIDOS_CABO_VERDE,
    resumoEleicoes: await obterResumoTodasEleicoes(),
    totalEleitores,
    totalBoletins,
    contas: {
      cne: await contaCNE.getAddress(),
      dgape: await contaDGAPE.getAddress(),
      relay: await contaRelay.getAddress()
    },
    circulos: CIRCULOS_CABO_VERDE,
    participacaoPorCirculo: Object.values(participacaoPorCirculo),
    cadernoResumo: inst.cadernoDGAPE.map(c => ({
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
      executada: Boolean(inst.mixNetResultado),
      hashProvaOnChain: await votoChain.hashProvaMixNet(),
      rondas: inst.mixNetResultado ? inst.mixNetResultado.rondas : []
    },
    guardioes: {
      quorum,
      aprovacoes,
      quorumAtingido: aprovacoes >= quorum,
      lista: inst.guardioesMeta.map(g => ({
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
    resultadoDetalhado: inst.resultadoDetalhado,
    hashEvidenciaApuramento: await votoChain.hashEvidenciaApuramento(),
    ultimoFluxoVoto: inst.ultimoFluxoVoto,
    ocorrencias: inst.ocorrencias || [],
    logs: inst.logsTransacoes.slice(0, 30)
  };
}

async function submeterVoto(credencialCodigo, candidatoId) {
  const inst = getAtual();
  const { clean, credencialHash, nullifierHash } = gerarCreds(credencialCodigo, inst.configEleicao.id);
  const registoLocal = inst.cadernoDGAPE.find(c => c.codigo === clean);
  const circuloId = registoLocal ? registoLocal.circuloId : 1;

  const boletim = cifrarBoletimAES(candidatoId, circuloId, inst.chaveCifragemSessao);
  const compromissoHash = hre.ethers.keccak256(boletim);
  const mixRoute = encaminharViaMixNet(compromissoHash);

  const t0 = performance.now();
  const tx = await inst.votoChain
    .connect(contaRelay)
    .submeterBoletim(credencialHash, nullifierHash, boletim, compromissoHash);
  const rec = await tx.wait();
  const latenciaMs = Number((performance.now() - t0).toFixed(2));

  if (registoLocal) registoLocal.jaVotou = true;

  const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === circuloId) || CIRCULOS_CABO_VERDE[0];
  registarLog(inst, "Mix-Net Relay", `submeterBoletim() [${circMeta.codigo}] (${latenciaMs} ms)`, rec.gasUsed, rec.hash);

  inst.ultimoFluxoVoto = {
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
  return inst.ultimoFluxoVoto;
}

async function simularLoteNacional() {
  const inst = getAtual();
  const pendentes = inst.cadernoDGAPE.filter(c => !c.jaVotou);
  const maxLote = Math.min(18, pendentes.length);
  if (maxLote === 0) throw new Error("Todas as credenciais do caderno experimental já votaram.");

  const numCand = inst.configEleicao.candidatos.length;
  const pesos = inst.configEleicao.pesosDemo || Array(numCand).fill(1 / numCand);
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
  const inst = getAtual();
  const cId = Number(circuloId || 1);
  const circMeta = CIRCULOS_CABO_VERDE.find(c => c.id === cId) || CIRCULOS_CABO_VERDE[0];
  const { clean, credencialHash, nullifierHash } = gerarCreds(credencial, inst.configEleicao.id);

  const tx = await inst.votoChain.connect(contaDGAPE).registarCredencialComCirculo(credencialHash, circMeta.id);
  const rec = await tx.wait();

  inst.cadernoDGAPE.unshift({
    codigo: clean,
    circuloId: circMeta.id,
    circuloNome: circMeta.nome,
    tipo: circMeta.tipo,
    credencialHash,
    nullifierHash,
    jaVotou: false
  });
  registarLog(inst, "DGAPE", `registarCredencialComCirculo(${clean} -> ${circMeta.codigo})`, rec.gasUsed, rec.hash);
  return { gasUsed: Number(rec.gasUsed) };
}

async function verificarOutraEleicaoAberta(chaveAtual) {
  for (const chave of Object.keys(instancias)) {
    if (chave === chaveAtual) continue;
    const estadoIdx = Number(await instancias[chave].votoChain.estadoAtual());
    if (ESTADOS_ELEICAO[estadoIdx] === "Aberta") {
      return instancias[chave].configEleicao.titulo;
    }
  }
  return null;
}

async function executarAcaoCNE(acao) {
  const inst = getAtual();
  let tx;

  if (acao === "abrir" || acao === "retomar") {
    const outraAberta = await verificarOutraEleicaoAberta(inst.tipoChave);
    if (outraAberta) {
      throw new Error(`Já existe uma eleição aberta (${outraAberta}). Pause ou encerre-a antes de abrir esta.`);
    }
  }

  if (acao === "abrir") tx = await inst.votoChain.connect(contaCNE).abrirEleicao();
  else if (acao === "pausar") tx = await inst.votoChain.connect(contaCNE).pausarEleicao();
  else if (acao === "retomar") tx = await inst.votoChain.connect(contaCNE).retomarEleicao();
  else if (acao === "encerrar") tx = await inst.votoChain.connect(contaCNE).encerrarEleicao();
  else if (acao === "iniciar_apuramento") tx = await inst.votoChain.connect(contaCNE).iniciarApuramento();
  else if (acao === "executar_mixnet") {
    const total = Number(await inst.votoChain.totalBoletinsRegistados());
    if (total === 0) throw new Error("Não existem boletins cifrados na urna para embaralhar.");
    const boletinsOnChain = [];
    for (let i = 0; i < total; i++) {
      const [, compromissoHash, boletimCifrado] = await inst.votoChain.obterBoletim(i);
      const circuloId = Number(await inst.votoChain.obterCirculoDoBoletim(i));
      boletinsOnChain.push({ compromissoHash, boletimCifrado, circuloId });
    }
    inst.mixNetResultado = executarEmbaralhamentoMixNet(boletinsOnChain);
    tx = await inst.votoChain.connect(contaCNE).registarProvaMixNet(inst.mixNetResultado.hashProvaMixNet);
  } else {
    throw new Error("Ação administrativa desconhecida.");
  }

  const rec = await tx.wait();
  registarLog(inst, "CNE", `${acao}()`, rec.gasUsed, rec.hash);
  return { gasUsed: Number(rec.gasUsed) };
}

async function aprovarGuardiao(guardiaoId) {
  const inst = getAtual();
  const g = inst.guardioesMeta.find(x => x.id === Number(guardiaoId));
  if (!g) throw new Error("Guardião não encontrado.");
  if (g.submetido) throw new Error("Este guardião já submeteu o seu fragmento Shamir.");

  const tx = await inst.votoChain.connect(g.signer).aprovarDecifragem(g.share.hash);
  const rec = await tx.wait();
  g.submetido = true;
  g.txHash = rec.hash;
  inst.fragmentosSubmetidos.push(g.share);

  registarLog(inst, `Guardião ${g.sigla}`, `aprovarDecifragem() — Fragmento Shamir #${g.id}`, rec.gasUsed, rec.hash);
  return { gasUsed: Number(rec.gasUsed) };
}

async function executarApuramentoFinal() {
  const inst = getAtual();
  if (inst.fragmentosSubmetidos.length < 2) {
    throw new Error("Quórum Shamir (2-de-3) ainda não atingido! Pelo menos 2 guardiões devem submeter os fragmentos.");
  }

  const chaveReconstruida = shamirCombine(inst.fragmentosSubmetidos.slice(0, 2));
  const total = Number(await inst.votoChain.totalBoletinsRegistados());

  if (!inst.mixNetResultado && total > 0) {
    await executarAcaoCNE("executar_mixnet");
  }

  const { configEleicao, tipoRegra } = inst;
  const numCand = configEleicao.candidatos.length;
  const contagensGlobais = Array(numCand).fill(0);
  const votosPorCirculo = {};
  for (const cir of CIRCULOS_CABO_VERDE) votosPorCirculo[cir.id] = Array(numCand).fill(0);

  const listaParaDecifrar = inst.mixNetResultado ? inst.mixNetResultado.boletinsEmbaralhados : [];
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
    logo: c.logo || "/img/indep.svg",
    votos: contagensGlobais[idx],
    percentagem: total > 0 ? Number(((contagensGlobais[idx] / total) * 100).toFixed(2)) : 0
  }));

  let analiseEleitoral = {};
  if (tipoRegra === "legislativas") {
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
  } else if (tipoRegra === "presidenciais") {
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
    tipoEleicao: inst.tipoChave,
    tipoRegra,
    totalBoletins: total,
    contagensGlobais,
    hashProvaMixNet: inst.mixNetResultado ? inst.mixNetResultado.hashProvaMixNet : null,
    guardioesParticipantes: inst.guardioesMeta.filter(g => g.submetido).map(g => g.sigla),
    timestamp: new Date().toISOString()
  };
  const hashEv = hre.ethers.keccak256(hre.ethers.toUtf8Bytes(JSON.stringify(evidenciaPayload)));

  const tx = await inst.votoChain.connect(contaCNE).publicarResultados(contagensGlobais, hashEv);
  const rec = await tx.wait();
  registarLog(inst, "CNE", "publicarResultados() — Reconciliado On-Chain", rec.gasUsed, rec.hash);

  const totalInscritos = Number(await inst.votoChain.totalEleitoresRegistados());
  const abstencaoTotal = Math.max(0, totalInscritos - total);
  const taxaParticipacao = totalInscritos > 0 ? Number(((total / totalInscritos) * 100).toFixed(2)) : 0;
  const taxaAbstencao = totalInscritos > 0 ? Number(((abstencaoTotal / totalInscritos) * 100).toFixed(2)) : 0;
  const votosBrancos = listasResumo.filter(l => l.sigla === "BRANCO").reduce((a, l) => a + l.votos, 0);
  const votosValidos = Math.max(0, total - votosBrancos);

  inst.resultadoDetalhado = {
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
  const inst = getAtual();
  const hash = String(hashRaw || "").trim().toLowerCase();
  if (!hash) throw new Error("Indique um compromissoHash ou nullifierHash para verificar.");

  const total = Number(await inst.votoChain.totalBoletinsRegistados());
  for (let i = 0; i < total; i++) {
    const [nullifierHash, compromissoHash, boletimCifrado, timestamp] = await inst.votoChain.obterBoletim(i);
    if (compromissoHash.toLowerCase() === hash || nullifierHash.toLowerCase() === hash) {
      const hashRecalculado = hre.ethers.keccak256(boletimCifrado);
      const circuloId = Number(await inst.votoChain.obterCirculoDoBoletim(i));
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

async function registarOcorrencia({ autor, tipo, descricao }) {
  const inst = getAtual();
  const desc = String(descricao || "").trim();
  if (!desc) throw new Error("Descreva a ocorrência, reclamação ou protesto.");
  const reg = {
    id: (inst.ocorrencias?.length || 0) + 1,
    hora: new Date().toLocaleTimeString("pt-PT"),
    data: new Date().toLocaleDateString("pt-PT"),
    autor: String(autor || "Delegado de Lista / Observador").trim(),
    tipo: String(tipo || "Observação").trim(),
    descricao: desc,
    estadoEleicao: ESTADOS_ELEICAO[Number(await inst.votoChain.estadoAtual())]
  };
  if (!inst.ocorrencias) inst.ocorrencias = [];
  inst.ocorrencias.unshift(reg);
  registarLog(inst, reg.autor, `Livro de Ocorrências [${reg.tipo}]`, 0, "Ata da Mesa");
  return obterEstadoCompleto();
}

module.exports = {
  inicializarEleicao,
  selecionarEleicao,
  reiniciarEleicaoAtual,
  resetTotalBD,
  importarLoteDGAPE,
  criarNovaEleicao,
  adicionarCandidatoEleicao,
  sortearOrdemBoletim,
  selarConfiguracaoBoletim,
  registarOcorrencia,
  obterEstadoCompleto,
  submeterVoto,
  simularLoteNacional,
  registarEleitorDGAPE,
  executarAcaoCNE,
  aprovarGuardiao,
  executarApuramentoFinal,
  verificarReciboE2E
};
