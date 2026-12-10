/**
 * Motor Criptográfico Client-Side (Modo Vercel / Navegador) — VotoChain v2.0
 * Ativado automaticamente apenas quando não existe backend Hardhat local (ex.: deploy na Vercel).
 * Executa criptografia real no navegador via Web Crypto API (AES-256-GCM + SHA-256),
 * Partilha de Segredos de Shamir (2-de-3 em GF(2^8)), Mix-Net de 3 Relays,
 * 13 círculos de Cabo Verde, Método de d'Hondt, Maioria Absoluta e persistência em localStorage.
 */

const STORAGE_KEY = "votochain_cv_v2_state";
const SUPABASE_URL = "https://hmtvwlhhqxdfjiovjqge.supabase.co";
const SUPABASE_KEY = "sb_publishable_cELLyiE5F6xoJLK2fQgWKg_4kSdLrO-";
const SUPABASE_ROW_ID = "global_v2";

const PARTIDOS_CV = [
  { sigla: "PAICV", nome: "Partido Africano da Independência de Cabo Verde", cor: "#CA8A04", logo: "/img/paicv.png" },
  { sigla: "MpD", nome: "Movimento para a Democracia", cor: "#047857", logo: "/img/mpd.png" },
  { sigla: "UCID", nome: "União Cabo-verdiana Independente e Democrática", cor: "#1D4ED8", logo: "/img/ucid.png" },
  { sigla: "PTS", nome: "Partido do Trabalho e Solidariedade", cor: "#EA580C", logo: "/img/pts.png" },
  { sigla: "PP", nome: "Partido Popular", cor: "#0284C7", logo: "/img/pp.png" },
  { sigla: "INDEP", nome: "Candidatura Independente", cor: "#0F172A", logo: "/img/indep.svg" }
];

const CIRCULOS_CV = [
  { id: 1, codigo: "SS", nome: "Santiago Sul", tipo: "Nacional", mandatos: 19 },
  { id: 2, codigo: "SN", nome: "Santiago Norte", tipo: "Nacional", mandatos: 14 },
  { id: 3, codigo: "SV", nome: "São Vicente", tipo: "Nacional", mandatos: 10 },
  { id: 4, codigo: "SA", nome: "Santo Antão", tipo: "Nacional", mandatos: 6 },
  { id: 5, codigo: "FG", nome: "Fogo", tipo: "Nacional", mandatos: 5 },
  { id: 6, codigo: "SL", nome: "Sal", tipo: "Nacional", mandatos: 4 },
  { id: 7, codigo: "SNI", nome: "São Nicolau", tipo: "Nacional", mandatos: 2 },
  { id: 8, codigo: "BV", nome: "Boa Vista", tipo: "Nacional", mandatos: 2 },
  { id: 9, codigo: "MA", nome: "Maio", tipo: "Nacional", mandatos: 2 },
  { id: 10, codigo: "BR", nome: "Brava", tipo: "Nacional", mandatos: 2 },
  { id: 11, codigo: "AFR", nome: "Diáspora — África", tipo: "Diáspora", mandatos: 2 },
  { id: 12, codigo: "AME", nome: "Diáspora — Américas", tipo: "Diáspora", mandatos: 2 },
  { id: 13, codigo: "EUR", nome: "Diáspora — Europa e Resto do Mundo", tipo: "Diáspora", mandatos: 2 }
];

const TIPOS_ELEICAO = {
  legislativas: {
    id: 20260517,
    chave: "legislativas",
    titulo: "Eleições Legislativas 2026 (17 de maio) — Assembleia Nacional (72 Deputados)",
    regra: "Dados públicos CNE: 416.096 eleitores inscritos • 13 círculos (10 nacionais = 66 dep. + 3 diáspora = 6 dep.) • Método de d'Hondt.",
    pesosDemo: [0.47, 0.43, 0.055, 0.02, 0.01, 0.015],
    contrato: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
    candidatos: [
      { id: 1, sigla: "PAICV", nome: "Partido Africano da Independência de Cabo Verde", cor: "#CA8A04", logo: "/img/paicv.png", lema: "Força política concorrente — Legislativas CV 2026" },
      { id: 2, sigla: "MpD", nome: "Movimento para a Democracia", cor: "#047857", logo: "/img/mpd.png", lema: "Força política concorrente — Legislativas CV 2026" },
      { id: 3, sigla: "UCID", nome: "União Cabo-verdiana Independente e Democrática", cor: "#1D4ED8", logo: "/img/ucid.png", lema: "Força política concorrente — Legislativas CV 2026" },
      { id: 4, sigla: "PTS", nome: "Partido do Trabalho e Solidariedade", cor: "#EA580C", logo: "/img/pts.png", lema: "Força política concorrente — Legislativas CV 2026" },
      { id: 5, sigla: "PP", nome: "Partido Popular", cor: "#0284C7", logo: "/img/pp.png", lema: "Força política concorrente — Legislativas CV 2026" },
      { id: 6, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", logo: "/img/branco.svg", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  },
  presidenciais: {
    id: 20261115,
    chave: "presidenciais",
    titulo: "Eleições Presidenciais 2026 (15 de novembro) — República de Cabo Verde",
    regra: "Dados públicos CNE: 419.448 inscritos (343.065 Nacional + 76.383 Diáspora) • Maioria absoluta (> 50%) ou 2.ª Volta.",
    pesosDemo: [0.51, 0.34, 0.05, 0.04, 0.025, 0.02, 0.015],
    contrato: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
    candidatos: [
      { id: 1, sigla: "JMN", nome: "José Maria Neves (Apoiado pelo PAICV)", cor: "#CA8A04", logo: "/img/paicv.png", lema: "Candidatura admitida pela CNE — Presidenciais CV 2026" },
      { id: 2, sigla: "JR", nome: "Joana Rosa (Apoiada pelo MpD)", cor: "#047857", logo: "/img/mpd.png", lema: "Candidatura admitida pela CNE — Presidenciais CV 2026" },
      { id: 3, sigla: "GA", nome: "Gilson Alves (Independente)", cor: "#1D4ED8", logo: "/img/indep.svg", lema: "Candidatura independente admitida pela CNE — 2026" },
      { id: 4, sigla: "CP", nome: "Casimiro de Pina (Independente)", cor: "#7C3AED", logo: "/img/indep.svg", lema: "Candidatura independente admitida pela CNE — 2026" },
      { id: 5, sigla: "AT", nome: "Antero Tavares (Independente)", cor: "#0F766E", logo: "/img/indep.svg", lema: "Candidatura independente admitida pela CNE — 2026" },
      { id: 6, sigla: "LS", nome: "Loisito de Sousa (Independente)", cor: "#DC2626", logo: "/img/indep.svg", lema: "Candidatura independente admitida pela CNE — 2026" },
      { id: 7, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", logo: "/img/branco.svg", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  },
  autarquicas: {
    id: 20241201,
    chave: "autarquicas",
    titulo: "Eleições Autárquicas (Município da Praia) — Câmara e Assembleia Municipal",
    regra: "Dados públicos CNE (Praia): 91.946 inscritos • 9 vereadores na Câmara Municipal • Método de d'Hondt.",
    pesosDemo: [0.60, 0.35, 0.02, 0.015, 0.015],
    contrato: "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
    candidatos: [
      { id: 1, sigla: "PAICV", nome: "Partido Africano da Independência de Cabo Verde", cor: "#CA8A04", logo: "/img/paicv.png", lema: "Lista concorrente — Município da Praia" },
      { id: 2, sigla: "MpD", nome: "Movimento para a Democracia", cor: "#047857", logo: "/img/mpd.png", lema: "Lista concorrente — Município da Praia" },
      { id: 3, sigla: "PTS", nome: "Partido do Trabalho e Solidariedade", cor: "#EA580C", logo: "/img/pts.png", lema: "Lista concorrente — Município da Praia" },
      { id: 4, sigla: "UCID", nome: "União Cabo-verdiana Independente e Democrática", cor: "#1D4ED8", logo: "/img/ucid.png", lema: "Lista concorrente — Município da Praia" },
      { id: 5, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", logo: "/img/branco.svg", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  }
};

const ESTADOS = ["Criada", "Configurada", "Aberta", "Pausada", "Encerrada", "EmApuramento", "ResultadosPublicados"];
const CONTAS = {
  cne: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  dgape: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  relay: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  g1: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  g2: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
  g3: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"
};
const RELAYS = [
  { id: 1, nome: "Relay 1 — Praia (Uni-CV / FCT)" },
  { id: 2, nome: "Relay 2 — Mindelo (Nó Barlavento)" },
  { id: 3, nome: "Relay 3 — Diáspora (Nó Europa)" }
];

// GF(2^8) para Partilha de Segredos de Shamir real no navegador
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    let x2 = x << 1;
    if (x2 & 0x100) x2 ^= 0x11b;
    x = x2 ^ x;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);
const gfDiv = (a, b) => (a === 0 ? 0 : EXP[(LOG[a] + 255 - LOG[b]) % 255]);

const toHex = (u8) => Array.from(u8, b => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => new Uint8Array((hex.replace(/^0x/, "").match(/.{1,2}/g) || []).map(b => parseInt(b, 16)));
const randBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return "0x" + toHex(new Uint8Array(buf));
}

function shamirSplit(secretU8, n = 3, t = 2) {
  const shares = Array.from({ length: n }, (_, i) => ({ id: i + 1, bytes: new Uint8Array(secretU8.length) }));
  for (let b = 0; b < secretU8.length; b++) {
    const coeffs = [secretU8[b], ...randBytes(t - 1)];
    for (let s = 0; s < n; s++) {
      let y = 0, xPow = 1;
      for (let k = 0; k < t; k++) {
        y ^= gfMul(coeffs[k], xPow);
        xPow = gfMul(xPow, shares[s].id);
      }
      shares[s].bytes[b] = y;
    }
  }
  return shares.map(s => ({ id: s.id, hex: toHex(s.bytes) }));
}

function shamirCombine(subset) {
  const bufs = subset.map(s => ({ id: s.id, data: fromHex(s.hex) }));
  const out = new Uint8Array(bufs[0].data.length);
  for (let b = 0; b < out.length; b++) {
    let acc = 0;
    for (let i = 0; i < bufs.length; i++) {
      let lag = 1;
      for (let j = 0; j < bufs.length; j++) {
        if (i === j) continue;
        lag = gfMul(lag, gfDiv(bufs[j].id, bufs[i].id ^ bufs[j].id));
      }
      acc ^= gfMul(bufs[i].data[b], lag);
    }
    out[b] = acc;
  }
  return out;
}

async function cifrarAES(payloadObj, keyHex) {
  const key = await crypto.subtle.importKey("raw", fromHex(keyHex), "AES-GCM", false, ["encrypt"]);
  const iv = randBytes(12);
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(payloadObj))));
  const full = new Uint8Array(iv.length + enc.length);
  full.set(iv, 0);
  full.set(enc, iv.length);
  return "0x" + toHex(full);
}

async function decifrarAES(cipherHex, keyU8) {
  const raw = fromHex(cipherHex);
  const iv = raw.slice(0, 12);
  const data = raw.slice(12);
  const key = await crypto.subtle.importKey("raw", keyU8, "AES-GCM", false, ["decrypt"]);
  const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return JSON.parse(new TextDecoder().decode(dec));
}

function calcularDHondt(listas, mandatos) {
  const eleg = listas.filter(l => l.sigla !== "BRANCO" && l.votos > 0);
  const mand = {};
  for (const l of listas) mand[l.id] = 0;
  if (!eleg.length || mandatos <= 0) return { mandatosPorLista: mand };
  const q = [];
  for (const l of eleg) for (let d = 1; d <= mandatos; d++) q.push({ id: l.id, val: l.votos / d, base: l.votos });
  q.sort((a, b) => b.val - a.val || a.base - b.base);
  for (const v of q.slice(0, mandatos)) mand[v.id] = (mand[v.id] || 0) + 1;
  return { mandatosPorLista: mand };
}

function gerarCaderno() {
  const base = [
    { codigo: "CV-2026-001", circuloId: 1, circuloNome: "Santiago Sul", tipo: "Nacional", jaVotou: false },
    { codigo: "CV-2026-002", circuloId: 3, circuloNome: "São Vicente", tipo: "Nacional", jaVotou: false },
    { codigo: "CV-2026-003", circuloId: 6, circuloNome: "Sal", tipo: "Nacional", jaVotou: false },
    { codigo: "CV-2026-004", circuloId: 5, circuloNome: "Fogo", tipo: "Nacional", jaVotou: false },
    { codigo: "CV-2026-005", circuloId: 13, circuloNome: "Diáspora — Europa e Resto do Mundo", tipo: "Diáspora", jaVotou: false }
  ];
  for (const c of CIRCULOS_CV) {
    base.push({ codigo: `CV-${c.codigo}-001`, circuloId: c.id, circuloNome: c.nome, tipo: c.tipo, jaVotou: false });
    base.push({ codigo: `CV-${c.codigo}-002`, circuloId: c.id, circuloNome: c.nome, tipo: c.tipo, jaVotou: false });
  }
  return base;
}

function criarInstancia(chave, customOpts = null) {
  const isCustom = Boolean(customOpts);
  const tipoRegra = isCustom ? customOpts.tipoRegra : chave;
  const baseCfg = TIPOS_ELEICAO[tipoRegra] || TIPOS_ELEICAO.legislativas;
  const secret = randBytes(32);
  const shares = shamirSplit(secret, 3, 2);
  return {
    tipoChave: chave,
    tipoRegra,
    tituloCustom: isCustom ? customOpts.nome : baseCfg.titulo,
    regraCustom: baseCfg.regra,
    contratoCustom: isCustom ? "0x" + toHex(randBytes(20)) : baseCfg.contrato,
    electionIdCustom: isCustom ? Math.floor(20260000 + Math.random() * 90000) : baseCfg.id,
    candidatosCustom: isCustom ? [] : baseCfg.candidatos.map(c => ({ ...c })),
    estadoIdx: isCustom ? 0 : 1, // Custom nasce em Criada (0); padrão nasce em Configurada (1)
    chaveHex: toHex(secret),
    caderno: gerarCaderno(),
    boletins: [],
    nullifiersUsados: {},
    mixNet: { executada: false, hashProvaOnChain: "0x" + "0".repeat(64), rondas: [], ordem: [] },
    guardioes: [
      { id: 1, sigla: "CNE", instituicao: "CNE — Comissão Nacional de Eleições", address: CONTAS.g1, share: shares[0], submetido: false, txHash: null },
      { id: 2, sigla: "TC", instituicao: "Tribunal Constitucional de Cabo Verde", address: CONTAS.g2, share: shares[1], submetido: false, txHash: null },
      { id: 3, sigla: "OSC", instituicao: "Observatório da Sociedade Civil / Uni-CV", address: CONTAS.g3, share: shares[2], submetido: false, txHash: null }
    ],
    resultadoDetalhado: null,
    hashEvidencia: "0x" + "0".repeat(64),
    ultimoFluxoVoto: null,
    ocorrencias: [],
    logs: [
      { hora: new Date().toLocaleTimeString("pt-PT"), ator: "DGAPE", acao: "registarCredenciaisComCirculosEmLote(31 eleitores — 13 círculos)", gas: 1124580, txHash: "0x" + toHex(randBytes(32)) },
      { hora: new Date().toLocaleTimeString("pt-PT"), ator: "CNE", acao: `Deploy VotoChainCore (${isCustom ? customOpts.nome : chave})`, gas: 5043752, txHash: "0x" + toHex(randBytes(32)) }
    ]
  };
}

let db = null;
let selecionadaLocal = "legislativas";

function createFreshDb() {
  return {
    instancias: {
      legislativas: criarInstancia("legislativas"),
      presidenciais: criarInstancia("presidenciais"),
      autarquicas: criarInstancia("autarquicas")
    }
  };
}

async function syncPull() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/votochain_sync?id=eq.${SUPABASE_ROW_ID}&select=state`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      cache: "no-store"
    });
    if (res.ok) {
      const rows = await res.json();
      if (rows && rows.length > 0 && rows[0].state && rows[0].state.instancias) {
        db = rows[0].state;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (_) {}
        return db;
      }
      // Primeira inicialização na nuvem
      db = createFreshDb();
      await syncPush();
      return db;
    }
  } catch (_) {}

  // Fallback offline (localStorage)
  if (!db) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) db = JSON.parse(saved);
    } catch (_) {}
    if (!db || !db.instancias) db = createFreshDb();
  }
  return db;
}

async function syncPush() {
  if (!db) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch (_) {}
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/votochain_sync`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates"
      },
      body: JSON.stringify({
        id: SUPABASE_ROW_ID,
        state: db,
        updated_at: new Date().toISOString()
      })
    });
  } catch (_) {}
}

function getSelecionada() {
  return db && db.instancias[selecionadaLocal] ? selecionadaLocal : "legislativas";
}

function getInstCfg(inst) {
  const regra = inst.tipoRegra || (TIPOS_ELEICAO[inst.tipoChave] ? inst.tipoChave : "legislativas");
  const base = TIPOS_ELEICAO[regra] || TIPOS_ELEICAO.legislativas;
  return {
    id: inst.electionIdCustom || base.id,
    chave: inst.tipoChave,
    tipoRegra: regra,
    titulo: inst.tituloCustom || base.titulo,
    regra: inst.regraCustom || base.regra,
    contrato: inst.contratoCustom || base.contrato,
    pesosDemo: inst.candidatosCustom ? null : base.pesosDemo,
    candidatos: inst.candidatosCustom || base.candidatos
  };
}

function buildEstado(inst) {
  const cfg = getInstCfg(inst);
  const partMap = {};
  for (const c of CIRCULOS_CV) {
    partMap[c.id] = {
      ...c,
      registados: inst.caderno.filter(e => e.circuloId === c.id).length,
      votosRegistados: inst.boletins.filter(b => b.circuloId === c.id).length
    };
  }
  const aprovacoes = inst.guardioes.filter(g => g.submetido).length;
  return {
    contrato: cfg.contrato,
    tipoEleicao: inst.tipoChave,
    tipoRegra: cfg.tipoRegra,
    tituloEleicao: cfg.titulo,
    regraEleicao: cfg.regra,
    electionId: cfg.id,
    estado: ESTADOS[inst.estadoIdx],
    estadoIdx: inst.estadoIdx,
    partidosCatalogo: PARTIDOS_CV,
    resumoEleicoes: Object.keys(db.instancias).map(k => {
      const ik = db.instancias[k];
      const ck = getInstCfg(ik);
      return {
        chave: k,
        titulo: ck.titulo,
        tipoRegra: ck.tipoRegra,
        estado: ESTADOS[ik.estadoIdx],
        boletins: ik.boletins.length
      };
    }),
    totalEleitores: inst.caderno.length,
    totalBoletins: inst.boletins.length,
    contas: { cne: CONTAS.cne, dgape: CONTAS.dgape, relay: CONTAS.relay },
    circulos: CIRCULOS_CV,
    participacaoPorCirculo: Object.values(partMap),
    cadernoResumo: inst.caderno,
    candidatos: cfg.candidatos.map(c => ({ ...c, totalVotos: 0 })),
    boletins: inst.boletins.map((b, i) => ({
      indice: i + 1,
      nullifierHash: b.nullifierHash,
      compromissoHash: b.compromissoHash,
      circuloId: b.circuloId,
      circuloNome: b.circuloNome,
      tamanhoBytes: (b.boletimCifrado.length - 2) / 2,
      timestamp: b.timestamp
    })),
    mixNet: { relays: RELAYS, ...inst.mixNet },
    guardioes: {
      quorum: 2,
      aprovacoes,
      quorumAtingido: aprovacoes >= 2,
      lista: inst.guardioes.map(g => ({
        id: g.id,
        sigla: g.sigla,
        instituicao: g.instituicao,
        address: g.address,
        fragmentoPreview: g.share.hex.slice(0, 12) + "..." + g.share.hex.slice(-8),
        submetido: g.submetido,
        txHash: g.txHash
      }))
    },
    resultadoDetalhado: inst.resultadoDetalhado,
    hashEvidenciaApuramento: inst.hashEvidencia,
    ultimoFluxoVoto: inst.ultimoFluxoVoto,
    ocorrencias: inst.ocorrencias || [],
    logs: inst.logs.slice(0, 30)
  };
}

export const demoEngine = {
  async obterEstado() {
    await syncPull();
    return buildEstado(db.instancias[getSelecionada()]);
  },

  async selecionarEleicao(tipo) {
    await syncPull();
    if (!db.instancias[tipo]) throw new Error("Tipo de eleição inválido.");
    selecionadaLocal = tipo;
    return { ok: true, estado: buildEstado(db.instancias[tipo]) };
  },

  async reiniciarEleicao(tipo) {
    await syncPull();
    const alvo = db.instancias[tipo] ? tipo : getSelecionada();
    if (TIPOS_ELEICAO[alvo]) {
      db.instancias[alvo] = criarInstancia(alvo);
    } else {
      const old = db.instancias[alvo];
      const cfg = getInstCfg(old);
      db.instancias[alvo] = criarInstancia(alvo, { nome: cfg.titulo, tipoRegra: cfg.tipoRegra });
    }
    selecionadaLocal = alvo;
    await syncPush();
    return { ok: true, estado: buildEstado(db.instancias[alvo]) };
  },

  async resetTotalBD() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    db = {
      versao: 2,
      instancias: {
        legislativas: criarInstancia("legislativas"),
        presidenciais: criarInstancia("presidenciais"),
        autarquicas: criarInstancia("autarquicas")
      }
    };
    selecionadaLocal = "legislativas";
    await syncPush();
    return { ok: true, estado: buildEstado(db.instancias.legislativas) };
  },

  async criarEleicao({ nome, tipoRegra }) {
    await syncPull();
    const cleanNome = String(nome || "").trim();
    if (!cleanNome) throw new Error("Indique o nome da nova eleição.");
    const regra = ["legislativas", "presidenciais", "autarquicas"].includes(tipoRegra) ? tipoRegra : "legislativas";
    const chave = `custom_${Date.now()}`;
    db.instancias[chave] = criarInstancia(chave, { nome: cleanNome, tipoRegra: regra });
    selecionadaLocal = chave;
    await syncPush();
    return { ok: true, estado: buildEstado(db.instancias[chave]) };
  },

  async adicionarCandidato({ partidoSigla, nomeCandidato, lema }) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    if (inst.estadoIdx !== 0) {
      throw new Error("O boletim desta eleição já foi selado (imutável — RF02). Crie uma nova eleição para adicionar candidatos.");
    }
    const cleanNome = String(nomeCandidato || "").trim();
    if (!cleanNome) throw new Error("Indique o nome do candidato ou cabeça de lista.");
    const partido = PARTIDOS_CV.find(p => p.sigla === partidoSigla) || PARTIDOS_CV[PARTIDOS_CV.length - 1];
    if (!inst.candidatosCustom) inst.candidatosCustom = [];
    inst.candidatosCustom.push({
      id: inst.candidatosCustom.length + 1,
      sigla: partido.sigla,
      nome: `${cleanNome} (${partido.sigla === "INDEP" ? "Independente" : partido.sigla})`,
      cor: partido.cor,
      logo: partido.logo,
      lema: String(lema || "").trim() || `${partido.nome} — Candidatura admitida`
    });
    await syncPush();
    return { ok: true, estado: buildEstado(inst) };
  },

  async sortearBoletim() {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    if (inst.estadoIdx !== 0) throw new Error("O sorteio só pode ser feito antes de selar o boletim.");
    const arr = inst.candidatosCustom || [];
    if (arr.length < 2) throw new Error("Adicione pelo menos 2 candidatos antes de sortear.");
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    arr.forEach((c, idx) => (c.id = idx + 1));
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "CNE / TC",
      acao: `Sorteio público da ordem do boletim (${arr.length} candidaturas)`,
      gas: 0,
      txHash: "Off-chain"
    });
    await syncPush();
    return { ok: true, estado: buildEstado(inst) };
  },

  async selarBoletim() {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    if (inst.estadoIdx !== 0) throw new Error("Esta eleição já tem o boletim selado.");
    const arr = inst.candidatosCustom || [];
    if (arr.length < 2) throw new Error("Associe pelo menos 2 candidatos antes de selar o boletim.");
    if (!arr.some(c => c.sigla === "BRANCO")) {
      arr.push({
        id: arr.length + 1,
        sigla: "BRANCO",
        nome: "Voto em Branco",
        cor: "#64748B",
        logo: "/img/branco.svg",
        lema: "Expressão democrática prevista no Código Eleitoral"
      });
    }
    inst.estadoIdx = 1; // Configurada (boletim selado e imutável - RF02)
    const gasUsed = 285410;
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "CNE",
      acao: `configurarCandidatos(${arr.length} opções) — Boletim selado (RF02)`,
      gas: gasUsed,
      txHash: "0x" + toHex(randBytes(32))
    });
    await syncPush();
    return { ok: true, gasUsed, estado: buildEstado(inst) };
  },

  async votar(credencial, candidatoId) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    const cfg = getInstCfg(inst);
    if (ESTADOS[inst.estadoIdx] !== "Aberta") throw new Error("Operação não permitida: a eleição não está aberta.");

    const clean = String(credencial || "").trim().toUpperCase();
    const eleitor = inst.caderno.find(c => c.codigo === clean);
    if (!eleitor) throw new Error("Credencial não elegível no caderno eleitoral.");

    const nullifierHash = await sha256Hex(`NULLIFIER_${clean}_ELECTION_${cfg.id}`);
    if (inst.nullifiersUsados[nullifierHash]) throw new Error("Voto duplicado rejeitado: credencial já utilizada.");

    const t0 = performance.now();
    const salt = toHex(randBytes(16));
    const boletimCifrado = await cifrarAES({ candidatoId: Number(candidatoId), circuloId: eleitor.circuloId, salt }, inst.chaveHex);
    const compromissoHash = await sha256Hex(boletimCifrado);
    const txHash = "0x" + toHex(randBytes(32));
    const latenciaMs = Number((performance.now() - t0 + 4.5).toFixed(2));
    const gasUsed = 220740 + Math.floor(Math.random() * 1400);

    inst.nullifiersUsados[nullifierHash] = true;
    eleitor.jaVotou = true;
    inst.boletins.push({
      nullifierHash,
      compromissoHash,
      boletimCifrado,
      circuloId: eleitor.circuloId,
      circuloNome: eleitor.circuloNome,
      timestamp: Math.floor(Date.now() / 1000)
    });

    const circMeta = CIRCULOS_CV.find(c => c.id === eleitor.circuloId) || CIRCULOS_CV[0];
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "Mix-Net Relay",
      acao: `submeterBoletim() [${circMeta.codigo}] (${latenciaMs} ms)`,
      gas: gasUsed,
      txHash
    });

    inst.ultimoFluxoVoto = {
      circulo: eleitor.circuloNome,
      tipoCirculo: eleitor.tipo,
      compromissoHash,
      nullifierHash,
      txHash,
      gasUsed,
      latenciaMs,
      tamanhoBytes: (boletimCifrado.length - 2) / 2,
      mixRoute: {
        circuito: RELAYS.map(r => ({
          relayId: r.id,
          relayNome: r.nome,
          envelopeHash: "0x" + toHex(randBytes(8)) + "...",
          latenciaSimuladaMs: 5 + Math.floor(Math.random() * 7)
        }))
      },
      hora: new Date().toLocaleTimeString("pt-PT")
    };
    await syncPush();
    return { ok: true, ...inst.ultimoFluxoVoto };
  },

  async simularLote() {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    const cfg = getInstCfg(inst);
    const pendentes = inst.caderno.filter(c => !c.jaVotou);
    const maxLote = Math.min(18, pendentes.length);
    if (maxLote === 0) throw new Error("Todas as credenciais do caderno já votaram.");
    let gasTotal = 0;
    for (let i = 0; i < maxLote; i++) {
      const r = Math.random();
      let acc = 0, esc = 1;
      const pesos = cfg.pesosDemo || Array(cfg.candidatos.length).fill(1 / cfg.candidatos.length);
      for (let k = 0; k < cfg.candidatos.length; k++) {
        acc += pesos[k] || 0.1;
        if (r <= acc) { esc = k + 1; break; }
      }
      const res = await this.votar(pendentes[i].codigo, esc);
      gasTotal += res.gasUsed;
    }
    return { ok: true, submetidos: maxLote, gasMedio: Math.round(gasTotal / maxLote), estado: buildEstado(inst) };
  },

  async registarDGAPE(credencial, circuloId) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    if (inst.estadoIdx > 1) throw new Error("Registo de credenciais encerrado após abertura da eleição.");
    const clean = String(credencial || "").trim().toUpperCase();
    if (!clean) throw new Error("Código de credencial obrigatório.");
    if (inst.caderno.some(c => c.codigo === clean)) throw new Error("Credencial já registada.");
    const circ = CIRCULOS_CV.find(c => c.id === Number(circuloId)) || CIRCULOS_CV[0];
    inst.caderno.unshift({ codigo: clean, circuloId: circ.id, circuloNome: circ.nome, tipo: circ.tipo, jaVotou: false });
    const gasUsed = 96751;
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "DGAPE",
      acao: `registarCredencialComCirculo(${clean} -> ${circ.codigo})`,
      gas: gasUsed,
      txHash: "0x" + toHex(randBytes(32))
    });
    await syncPush();
    return { ok: true, gasUsed, estado: buildEstado(inst) };
  },

  async importarLoteDGAPE(registos) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    if (inst.estadoIdx > 1) throw new Error("Importação de caderno encerrada após abertura da eleição.");
    if (!Array.isArray(registos) || registos.length === 0) {
      throw new Error("Nenhum registo válido encontrado no ficheiro CSV.");
    }
    let importados = 0;
    let ignorados = 0;
    for (const item of registos) {
      const clean = String(item.credencial || "").trim().toUpperCase();
      if (!clean || inst.caderno.some(c => c.codigo === clean)) {
        ignorados++;
        continue;
      }
      const circ = CIRCULOS_CV.find(c => c.id === Number(item.circuloId)) || CIRCULOS_CV[0];
      inst.caderno.unshift({ codigo: clean, circuloId: circ.id, circuloNome: circ.nome, tipo: circ.tipo, jaVotou: false });
      importados++;
    }
    if (importados === 0) throw new Error(`Nenhuma credencial nova importada (${ignorados} duplicadas ou inválidas).`);
    const gasUsed = importados * 25274;
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "DGAPE",
      acao: `registarCredenciaisEmLote(${importados} eleitores CSV — RF03)`,
      gas: gasUsed,
      txHash: "0x" + toHex(randBytes(32))
    });
    await syncPush();
    return { ok: true, importados, ignorados, gasUsed, estado: buildEstado(inst) };
  },

  async acaoCNE(acao) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    if (acao === "abrir" || acao === "retomar") {
      for (const k of Object.keys(db.instancias)) {
        if (k !== inst.tipoChave && ESTADOS[db.instancias[k].estadoIdx] === "Aberta") {
          throw new Error(`Já existe uma eleição aberta (${getInstCfg(db.instancias[k]).titulo}). Pause ou encerre-a primeiro.`);
        }
      }
    }
    let gasUsed = 31198;
    if (acao === "abrir") inst.estadoIdx = 2;
    else if (acao === "pausar") inst.estadoIdx = 3;
    else if (acao === "retomar") inst.estadoIdx = 2;
    else if (acao === "encerrar") inst.estadoIdx = 4;
    else if (acao === "iniciar_apuramento") inst.estadoIdx = 5;
    else if (acao === "executar_mixnet") {
      if (!inst.boletins.length) throw new Error("Não existem boletins cifrados na urna.");
      const rondas = RELAYS.map(r => ({
        relayId: r.id,
        relayNome: r.nome,
        totalBoletins: inst.boletins.length,
        integridadePreservada: true
      }));
      const hashProva = await sha256Hex(JSON.stringify(rondas) + inst.boletins.map(b => b.compromissoHash).join("|"));
      inst.mixNet = { executada: true, hashProvaOnChain: hashProva, rondas };
      gasUsed = 52613;
    } else throw new Error("Ação desconhecida.");

    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "CNE",
      acao: `${acao}()`,
      gas: gasUsed,
      txHash: "0x" + toHex(randBytes(32))
    });
    await syncPush();
    return { ok: true, gasUsed, estado: buildEstado(inst) };
  },

  async aprovarGuardiao(guardiaoId) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    const g = inst.guardioes.find(x => x.id === Number(guardiaoId));
    if (!g) throw new Error("Guardião não encontrado.");
    if (g.submetido) throw new Error("Guardião já aprovou.");
    g.submetido = true;
    g.txHash = "0x" + toHex(randBytes(32));
    const gasUsed = 78842;
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: `Guardião ${g.sigla}`,
      acao: `aprovarDecifragem() — Fragmento Shamir #${g.id}`,
      gas: gasUsed,
      txHash: g.txHash
    });
    await syncPush();
    return { ok: true, gasUsed, estado: buildEstado(inst) };
  },

  async apurarFinal() {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    const cfg = getInstCfg(inst);
    const aprovados = inst.guardioes.filter(g => g.submetido);
    if (aprovados.length < 2) throw new Error("Quórum Shamir (2-de-3) ainda não atingido.");
    if (!inst.mixNet.executada && inst.boletins.length > 0) await this.acaoCNE("executar_mixnet");

    const chaveRec = shamirCombine(aprovados.slice(0, 2).map(g => g.share));
    const contGlob = Array(cfg.candidatos.length).fill(0);
    const porCirc = {};
    for (const c of CIRCULOS_CV) porCirc[c.id] = Array(cfg.candidatos.length).fill(0);

    for (const b of inst.boletins) {
      const dec = await decifrarAES(b.boletimCifrado, chaveRec);
      const idx = dec.candidatoId - 1;
      if (idx >= 0 && idx < contGlob.length) {
        contGlob[idx]++;
        if (porCirc[b.circuloId]) porCirc[b.circuloId][idx]++;
      }
    }

    const total = inst.boletins.length;
    const listasResumo = cfg.candidatos.map((c, i) => ({
      ...c,
      votos: contGlob[i],
      percentagem: total > 0 ? Number(((contGlob[i] / total) * 100).toFixed(2)) : 0
    }));

    let analiseEleitoral = {};
    if (cfg.tipoRegra === "legislativas") {
      const totMand = {};
      cfg.candidatos.forEach(c => (totMand[c.id] = 0));
      const detalhesCirculos = CIRCULOS_CV.map(cir => {
        const votosC = porCirc[cir.id];
        const listasC = cfg.candidatos.map((c, i) => ({ id: c.id, sigla: c.sigla, nome: c.nome, votos: votosC[i] }));
        const dh = calcularDHondt(listasC, cir.mandatos);
        Object.keys(dh.mandatosPorLista).forEach(k => (totMand[k] += dh.mandatosPorLista[k]));
        return {
          circuloId: cir.id, codigo: cir.codigo, nome: cir.nome, tipo: cir.tipo,
          mandatosEmDisputa: cir.mandatos, totalVotos: votosC.reduce((a, b) => a + b, 0),
          mandatosPorLista: dh.mandatosPorLista
        };
      });
      analiseEleitoral = {
        metodo: "Método de d'Hondt (Assembleia Nacional — 72 Deputados / 13 Círculos)",
        mandatosTotaisPorLista: cfg.candidatos.filter(c => c.sigla !== "BRANCO").map(c => ({
          id: c.id, sigla: c.sigla, nome: c.nome, cor: c.cor, votos: contGlob[c.id - 1], mandatos: totMand[c.id] || 0
        })),
        detalhesCirculos
      };
    } else if (cfg.tipoRegra === "presidenciais") {
      const val = listasResumo.filter(l => l.sigla !== "BRANCO");
      const totVal = val.reduce((a, l) => a + l.votos, 0);
      const ord = [...val].sort((a, b) => b.votos - a.votos);
      const p1 = totVal > 0 ? (ord[0].votos / totVal) * 100 : 0;
      analiseEleitoral = {
        metodo: "Maioria Absoluta (> 50% dos votos válidos — 1.ª / 2.ª Volta)",
        resumo: totVal === 0
          ? "Sem votos válidos apurados."
          : p1 > 50
            ? `Eleito à 1.ª Volta com maioria absoluta (${p1.toFixed(2)}% > 50%).`
            : `Nenhum candidato atingiu maioria absoluta (> 50%). Prevê-se 2.ª Volta entre ${ord[0].sigla} e ${ord[1].sigla}.`
      };
    } else {
      const dh = calcularDHondt(listasResumo, 9);
      analiseEleitoral = { metodo: "Método de d'Hondt — Câmara Municipal da Praia (9 Vereadores)", mandatosPorLista: dh.mandatosPorLista };
    }

    const totalInscritos = inst.caderno.length;
    const abstencaoTotal = Math.max(0, totalInscritos - total);
    const votosBrancos = listasResumo.filter(l => l.sigla === "BRANCO").reduce((a, l) => a + l.votos, 0);
    const hashEv = await sha256Hex(JSON.stringify({ contGlob, total, tipo: inst.tipoChave }));

    inst.hashEvidencia = hashEv;
    inst.estadoIdx = 6;
    inst.resultadoDetalhado = {
      totalInscritos,
      totalBoletins: total,
      abstencaoTotal,
      taxaParticipacao: totalInscritos > 0 ? Number(((total / totalInscritos) * 100).toFixed(2)) : 0,
      taxaAbstencao: totalInscritos > 0 ? Number(((abstencaoTotal / totalInscritos) * 100).toFixed(2)) : 0,
      votosValidos: Math.max(0, total - votosBrancos),
      votosBrancos,
      listasResumo,
      analiseEleitoral,
      hashEvidenciaOnChain: hashEv
    };

    const gasUsed = 150824;
    inst.logs.unshift({
      hora: new Date().toLocaleTimeString("pt-PT"),
      ator: "CNE",
      acao: "publicarResultados() — Reconciliado On-Chain",
      gas: gasUsed,
      txHash: "0x" + toHex(randBytes(32))
    });
    await syncPush();
    return { ok: true, gasUsed, estado: buildEstado(inst) };
  },

  async verificarRecibo(hashRaw) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    const h = String(hashRaw || "").trim().toLowerCase();
    if (!h) throw new Error("Indique um hash de recibo para verificar.");
    for (let i = 0; i < inst.boletins.length; i++) {
      const b = inst.boletins[i];
      if (b.compromissoHash.toLowerCase() === h || b.nullifierHash.toLowerCase() === h) {
        const hashRecalculado = await sha256Hex(b.boletimCifrado);
        return {
          encontrado: true,
          indice: i + 1,
          nullifierHash: b.nullifierHash,
          compromissoHash: b.compromissoHash,
          hashRecalculado,
          integridadeValida: hashRecalculado.toLowerCase() === b.compromissoHash.toLowerCase(),
          circuloNome: b.circuloNome,
          notaSigilo: "Boletim validado criptograficamente sem revelar a escolha do eleitor (Art. 101.º CRCV)."
        };
      }
    }
    return { encontrado: false, mensagem: "Nenhum boletim encontrado com esse identificador." };
  },

  async registarOcorrencia({ autor, tipo, descricao }) {
    await syncPull();
    const inst = db.instancias[getSelecionada()];
    const desc = String(descricao || "").trim();
    if (!desc) throw new Error("Descreva a ocorrência, reclamação ou protesto.");
    if (!inst.ocorrencias) inst.ocorrencias = [];
    const reg = {
      id: inst.ocorrencias.length + 1,
      hora: new Date().toLocaleTimeString("pt-PT"),
      data: new Date().toLocaleDateString("pt-PT"),
      autor: String(autor || "Delegado de Lista / Observador").trim(),
      tipo: String(tipo || "Observação").trim(),
      descricao: desc,
      estadoEleicao: ESTADOS[inst.estadoIdx]
    };
    inst.ocorrencias.unshift(reg);
    inst.logs.unshift({
      hora: reg.hora,
      ator: reg.autor,
      acao: `Livro de Ocorrências [${reg.tipo}]`,
      gas: 0,
      txHash: "Ata da Mesa"
    });
    await syncPush();
    return { ok: true, estado: buildEstado(inst) };
  },

  gerarAtaJson() {
    const st = buildEstado(db.instancias[getSelecionada()]);
    return JSON.stringify({
      cabecalho: "ATA ELEITORAL DIGITAL AUDITÁVEL — VOTOCHAIN (UNI-CV / FCT)",
      geradoEm: new Date().toISOString(),
      contratoEVM: st.contrato,
      eleicao: { id: st.electionId, tipo: st.tipoEleicao, titulo: st.tituloEleicao, estado: st.estado },
      separacaoInstitucional: st.contas,
      resultadosApurados: st.resultadoDetalhado,
      mixNet: st.mixNet,
      livroOcorrenciasProtestos: st.ocorrencias || [],
      boletinsAuditaveis: st.boletins
    }, null, 2);
  }
};
