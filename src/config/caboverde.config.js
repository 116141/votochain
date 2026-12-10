/**
 * Configuração Eleitoral de Cabo Verde — VotoChain v2.0
 * Baseado em dados públicos oficiais da CNE / DGAPE (Eleições 2024–2026):
 *  - Legislativas de 17 de maio de 2026 (416.096 inscritos, 72 deputados, 13 círculos)
 *  - Presidenciais de 15 de novembro de 2026 (419.448 inscritos: 343.065 Nacional + 76.383 Diáspora)
 *  - Autárquicas da Praia de 1 de dezembro de 2024 (91.946 inscritos)
 *
 * NOTA ACADÉMICA: As credenciais de eleitores e votos submetidos nesta bancada são
 * estritamente fictícios para demonstração experimental (sem valor eleitoral vinculativo).
 */

const PARTIDOS_CABO_VERDE = [
  { sigla: "PAICV", nome: "Partido Africano da Independência de Cabo Verde", cor: "#CA8A04", logo: "/img/paicv.png" },
  { sigla: "MpD", nome: "Movimento para a Democracia", cor: "#047857", logo: "/img/mpd.png" },
  { sigla: "UCID", nome: "União Cabo-verdiana Independente e Democrática", cor: "#1D4ED8", logo: "/img/ucid.png" },
  { sigla: "PTS", nome: "Partido do Trabalho e Solidariedade", cor: "#EA580C", logo: "/img/pts.png" },
  { sigla: "PP", nome: "Partido Popular", cor: "#0284C7", logo: "/img/pp.png" },
  { sigla: "INDEP", nome: "Candidatura Independente", cor: "#0F172A", logo: "/img/indep.svg" }
];

const CIRCULOS_CABO_VERDE = [
  { id: 1, codigo: "SS", nome: "Santiago Sul", tipo: "Nacional", mandatos: 19, concelhos: "Praia, São Domingos, Ribeira Grande de Santiago" },
  { id: 2, codigo: "SN", nome: "Santiago Norte", tipo: "Nacional", mandatos: 14, concelhos: "Santa Catarina, Santa Cruz, Tarrafal, São Miguel, São Lourenço dos Órgãos, São Salvador do Mundo" },
  { id: 3, codigo: "SV", nome: "São Vicente", tipo: "Nacional", mandatos: 10, concelhos: "São Vicente (Mindelo)" },
  { id: 4, codigo: "SA", nome: "Santo Antão", tipo: "Nacional", mandatos: 6, concelhos: "Ribeira Grande, Paul, Porto Novo" },
  { id: 5, codigo: "FG", nome: "Fogo", tipo: "Nacional", mandatos: 5, concelhos: "São Filipe, Mosteiros, Santa Catarina do Fogo" },
  { id: 6, codigo: "SL", nome: "Sal", tipo: "Nacional", mandatos: 4, concelhos: "Sal (Espargos, Santa Maria)" },
  { id: 7, codigo: "SNI", nome: "São Nicolau", tipo: "Nacional", mandatos: 2, concelhos: "Ribeira Brava, Tarrafal de São Nicolau" },
  { id: 8, codigo: "BV", nome: "Boa Vista", tipo: "Nacional", mandatos: 2, concelhos: "Boa Vista (Sal Rei)" },
  { id: 9, codigo: "MA", nome: "Maio", tipo: "Nacional", mandatos: 2, concelhos: "Maio (Porto Inglês)" },
  { id: 10, codigo: "BR", nome: "Brava", tipo: "Nacional", mandatos: 2, concelhos: "Brava (Nova Sintra)" },
  { id: 11, codigo: "AFR", nome: "Diáspora — África", tipo: "Diáspora", mandatos: 2, concelhos: "Angola, São Tomé e Príncipe, Senegal e restantes países africanos" },
  { id: 12, codigo: "AME", nome: "Diáspora — Américas", tipo: "Diáspora", mandatos: 2, concelhos: "Estados Unidos da América, Brasil e restantes países das Américas" },
  { id: 13, codigo: "EUR", nome: "Diáspora — Europa e Resto do Mundo", tipo: "Diáspora", mandatos: 2, concelhos: "Portugal, França, Luxemburgo, Países Baixos, Itália e Resto do Mundo" }
];

const TIPOS_ELEICAO = {
  legislativas: {
    id: 20260517,
    chave: "legislativas",
    titulo: "Eleições Legislativas 2026 (17 de maio) — Assembleia Nacional (72 Deputados)",
    regra: "Dados públicos CNE: 416.096 eleitores inscritos • 13 círculos (10 nacionais = 66 dep. + 3 diáspora = 6 dep.) • Método de d'Hondt.",
    pesosDemo: [0.47, 0.43, 0.055, 0.02, 0.01, 0.015],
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
    regra: "Dados públicos CNE: 419.448 inscritos (343.065 Nacional em 1.059 mesas + 76.383 Diáspora em 243 mesas) • Maioria absoluta (> 50%) ou 2.ª Volta.",
    pesosDemo: [0.51, 0.34, 0.05, 0.04, 0.025, 0.02, 0.015],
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
    candidatos: [
      { id: 1, sigla: "PAICV", nome: "Partido Africano da Independência de Cabo Verde", cor: "#CA8A04", logo: "/img/paicv.png", lema: "Lista concorrente — Município da Praia" },
      { id: 2, sigla: "MpD", nome: "Movimento para a Democracia", cor: "#047857", logo: "/img/mpd.png", lema: "Lista concorrente — Município da Praia" },
      { id: 3, sigla: "PTS", nome: "Partido do Trabalho e Solidariedade", cor: "#EA580C", logo: "/img/pts.png", lema: "Lista concorrente — Município da Praia" },
      { id: 4, sigla: "UCID", nome: "União Cabo-verdiana Independente e Democrática", cor: "#1D4ED8", logo: "/img/ucid.png", lema: "Lista concorrente — Município da Praia" },
      { id: 5, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", logo: "/img/branco.svg", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  }
};

const ESTADOS_ELEICAO = [
  "Criada",
  "Configurada",
  "Aberta",
  "Pausada",
  "Encerrada",
  "EmApuramento",
  "ResultadosPublicados"
];

function gerarCadernoExperimentalDGAPE() {
  const caderno = [];
  for (const c of CIRCULOS_CABO_VERDE) {
    caderno.push({ codigo: `CV-${c.codigo}-001`, circuloId: c.id, circuloNome: c.nome, tipo: c.tipo });
    caderno.push({ codigo: `CV-${c.codigo}-002`, circuloId: c.id, circuloNome: c.nome, tipo: c.tipo });
  }
  const classicas = [
    { codigo: "CV-2026-001", circuloId: 1, circuloNome: "Santiago Sul", tipo: "Nacional" },
    { codigo: "CV-2026-002", circuloId: 3, circuloNome: "São Vicente", tipo: "Nacional" },
    { codigo: "CV-2026-003", circuloId: 6, circuloNome: "Sal", tipo: "Nacional" },
    { codigo: "CV-2026-004", circuloId: 5, circuloNome: "Fogo", tipo: "Nacional" },
    { codigo: "CV-2026-005", circuloId: 13, circuloNome: "Diáspora — Europa e Resto do Mundo", tipo: "Diáspora" }
  ];
  return [...classicas, ...caderno];
}

module.exports = {
  PARTIDOS_CABO_VERDE,
  CIRCULOS_CABO_VERDE,
  TIPOS_ELEICAO,
  ESTADOS_ELEICAO,
  gerarCadernoExperimentalDGAPE
};
