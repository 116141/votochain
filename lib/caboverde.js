/**
 * Módulo Eleitoral de Cabo Verde — VotoChain v2.0 (TFC Uni-CV)
 * Baseado na Constituição da República de Cabo Verde e no Código Eleitoral:
 *  - 13 Círculos Eleitorais (10 nacionais = 66 deputados + 3 diáspora = 6 deputados; Total = 72)
 *  - 3 Tipos de Eleição: Legislativas (d'Hondt), Presidenciais (Maioria Absoluta), Autárquicas
 *  - NOTA ACADÉMICA: Todas as listas, candidatos e credenciais são estritamente fictícios.
 */

const CIRCULOS_CABO_VERDE = [
  { id: 1, codigo: "SS", nome: "Santiago Sul", tipo: "Nacional", mandatos: 19, concelhos: "Praia, São Domingos, São Lourenço dos Órgãos" },
  { id: 2, codigo: "SN", nome: "Santiago Norte", tipo: "Nacional", mandatos: 14, concelhos: "Santa Catarina, Santa Cruz, Tarrafal, São Miguel, São Salvador do Mundo, Ribeira Grande de Santiago" },
  { id: 3, codigo: "SV", nome: "São Vicente", tipo: "Nacional", mandatos: 10, concelhos: "São Vicente (Mindelo)" },
  { id: 4, codigo: "SA", nome: "Santo Antão", tipo: "Nacional", mandatos: 6, concelhos: "Ribeira Grande, Paul, Porto Novo" },
  { id: 5, codigo: "FG", nome: "Fogo", tipo: "Nacional", mandatos: 5, concelhos: "São Filipe, Mosteiros, Santa Catarina do Fogo" },
  { id: 6, codigo: "SL", nome: "Sal", tipo: "Nacional", mandatos: 4, concelhos: "Sal (Espargos, Santa Maria)" },
  { id: 7, codigo: "SNI", nome: "São Nicolau", tipo: "Nacional", mandatos: 2, concelhos: "Ribeira Brava, Tarrafal de São Nicolau" },
  { id: 8, codigo: "BV", nome: "Boa Vista", tipo: "Nacional", mandatos: 2, concelhos: "Boa Vista (Sal Rei)" },
  { id: 9, codigo: "MA", nome: "Maio", tipo: "Nacional", mandatos: 2, concelhos: "Maio (Porto Inglês)" },
  { id: 10, codigo: "BR", nome: "Brava", tipo: "Nacional", mandatos: 2, concelhos: "Brava (Nova Sintra)" },
  { id: 11, codigo: "AFR", nome: "Diáspora — África", tipo: "Diáspora", mandatos: 2, concelhos: "Comunidades cabo-verdianas em África" },
  { id: 12, codigo: "AME", nome: "Diáspora — América", tipo: "Diáspora", mandatos: 2, concelhos: "Comunidades cabo-verdianas nas Américas (EUA, Brasil, etc.)" },
  { id: 13, codigo: "EUR", nome: "Diáspora — Europa e Resto do Mundo", tipo: "Diáspora", mandatos: 2, concelhos: "Portugal, França, Luxemburgo, Países Baixos, Itália e Resto do Mundo" }
];

const TIPOS_ELEICAO = {
  legislativas: {
    id: 202601,
    chave: "legislativas",
    titulo: "Eleições Legislativas Experimentais — Assembleia Nacional (72 Deputados)",
    regra: "Representação proporcional segundo o Método de d'Hondt nos 13 círculos eleitorais (10 nacionais + 3 diáspora).",
    candidatos: [
      { id: 1, sigla: "L-ATL", nome: "Lista Atlântico Democrático (Fictícia)", cor: "#1D4ED8", lema: "Desenvolvimento Marítimo e Digital" },
      { id: 2, sigla: "L-ARC", nome: "Lista Arquipélago Unido (Fictícia)", cor: "#047857", lema: "Coesão Territorial das 9 Ilhas e Diáspora" },
      { id: 3, sigla: "L-FUT", nome: "Lista Futuro Sustentável CV (Fictícia)", cor: "#B45309", lema: "Energia Limpa, Educação e Inovação" },
      { id: 4, sigla: "L-CID", nome: "Movimento Cívico Independente (Fictício)", cor: "#6D28D9", lema: "Transparência e Participação Cidadã" },
      { id: 5, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  },
  presidenciais: {
    id: 202602,
    chave: "presidenciais",
    titulo: "Eleições Presidenciais Experimentais — República de Cabo Verde",
    regra: "Círculo único (Território Nacional + Diáspora). Eleição por maioria absoluta (> 50% dos votos válidos na 1.ª volta; caso contrário, 2.ª volta entre os 2 mais votados).",
    candidatos: [
      { id: 1, sigla: "C1", nome: "Dra. Amélia Tavares (Candidatura Fictícia)", cor: "#1D4ED8", lema: "Unidade Nacional e Diplomacia da Diáspora" },
      { id: 2, sigla: "C2", nome: "Eng. Baltazar Monteiro (Candidatura Fictícia)", cor: "#047857", lema: "Modernização do Estado e Economia Azul" },
      { id: 3, sigla: "C3", nome: "Prof. Cesário Lopes (Candidatura Fictícia)", cor: "#B45309", lema: "Educação, Ciência e Coesão Social" },
      { id: 4, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  },
  autarquicas: {
    id: 202603,
    chave: "autarquicas",
    titulo: "Eleições Autárquicas Experimentais — Município da Praia",
    regra: "Eleição dos órgãos municipais (Câmara Municipal e Assembleia Municipal) pelo Método de d'Hondt.",
    candidatos: [
      { id: 1, sigla: "M-PRA", nome: "Coligação Praia Inovadora (Fictícia)", cor: "#1D4ED8", lema: "Mobilidade, Habitação e Serviços Digitais" },
      { id: 2, sigla: "M-CID", nome: "Frente Cívica da Capital (Fictícia)", cor: "#047857", lema: "Bairros Sustentáveis e Juventude" },
      { id: 3, sigla: "M-IND", nome: "Lista Independente Platô (Fictícia)", cor: "#B45309", lema: "Cultura, Empreendedorismo e Transparência" },
      { id: 4, sigla: "BRANCO", nome: "Voto em Branco", cor: "#64748B", lema: "Expressão democrática prevista no Código Eleitoral" }
    ]
  }
};

/**
 * Gera o caderno eleitoral experimental inicial (DGAPE) com cidadãos fictícios
 * cobrindo todas as 9 ilhas habitadas e os 3 círculos da diáspora.
 */
function gerarCadernoExperimentalDGAPE() {
  const caderno = [];
  for (const c of CIRCULOS_CABO_VERDE) {
    caderno.push({
      codigo: `CV-${c.codigo}-001`,
      circuloId: c.id,
      circuloNome: c.nome,
      tipo: c.tipo
    });
    caderno.push({
      codigo: `CV-${c.codigo}-002`,
      circuloId: c.id,
      circuloNome: c.nome,
      tipo: c.tipo
    });
  }
  // Credenciais clássicas do TFC (retrocompatibilidade com os testes e exemplos do relatório)
  const classicas = [
    { codigo: "CV-2026-001", circuloId: 1, circuloNome: "Santiago Sul", tipo: "Nacional" },
    { codigo: "CV-2026-002", circuloId: 3, circuloNome: "São Vicente", tipo: "Nacional" },
    { codigo: "CV-2026-003", circuloId: 6, circuloNome: "Sal", tipo: "Nacional" },
    { codigo: "CV-2026-004", circuloId: 5, circuloNome: "Fogo", tipo: "Nacional" },
    { codigo: "CV-2026-005", circuloId: 13, circuloNome: "Diáspora — Europa e Resto do Mundo", tipo: "Diáspora" }
  ];
  return [...classicas, ...caderno];
}

/**
 * Algoritmo oficial do Método de d'Hondt (Código Eleitoral de Cabo Verde).
 * Exclui votos em branco (sigla === "BRANCO") da atribuição de mandatos,
 * conforme o Código Eleitoral.
 *
 * @param {Array<{id: number, sigla: string, nome: string, votos: number}>} listas
 * @param {number} numMandatos
 * @returns {{ mandatosPorLista: Object, tabelaQuocientes: Array }}
 */
function calcularDHondt(listas, numMandatos) {
  const elegiveis = listas.filter(l => l.sigla !== "BRANCO" && l.votos > 0);
  const mandatosPorLista = {};
  for (const l of listas) mandatosPorLista[l.id] = 0;

  if (elegiveis.length === 0 || numMandatos <= 0) {
    return { mandatosPorLista, tabelaQuocientes: [] };
  }

  const quocientes = [];
  for (const l of elegiveis) {
    for (let div = 1; div <= numMandatos; div++) {
      quocientes.push({
        listaId: l.id,
        sigla: l.sigla,
        nome: l.nome,
        divisor: div,
        quociente: l.votos / div,
        votosBase: l.votos
      });
    }
  }

  // Ordenar por quociente decrescente (em caso de empate, favorece a lista com menos votos ou maior base conforme critério)
  quocientes.sort((a, b) => b.quociente - a.quociente || a.votosBase - b.votosBase);

  const vencedores = quocientes.slice(0, numMandatos);
  for (const v of vencedores) {
    mandatosPorLista[v.listaId] = (mandatosPorLista[v.listaId] || 0) + 1;
  }

  return {
    mandatosPorLista,
    tabelaQuocientes: vencedores.map((v, idx) => ({
      mandatoNumero: idx + 1,
      sigla: v.sigla,
      divisor: v.divisor,
      quociente: Number(v.quociente.toFixed(2))
    }))
  };
}

/**
 * Avalia o resultado presidencial (Maioria Absoluta > 50% dos votos válidos).
 */
function calcularResultadoPresidencial(listas) {
  const validas = listas.filter(l => l.sigla !== "BRANCO");
  const totalValidos = validas.reduce((acc, l) => acc + l.votos, 0);
  const ordenadas = [...validas].sort((a, b) => b.votos - a.votos);

  if (totalValidos === 0) {
    return {
      totalValidos: 0,
      eleitoPrimeiraVolta: false,
      vencedor: null,
      segundaVolta: [],
      resumo: "Sem votos válidos apurados."
    };
  }

  const primeiro = ordenadas[0];
  const percPrimeiro = (primeiro.votos / totalValidos) * 100;

  if (percPrimeiro > 50) {
    return {
      totalValidos,
      eleitoPrimeiraVolta: true,
      vencedor: { ...primeiro, percentagem: Number(percPrimeiro.toFixed(2)) },
      segundaVolta: [],
      resumo: `Eleito à 1.ª Volta com maioria absoluta (${percPrimeiro.toFixed(2)}% > 50%).`
    };
  }

  const doisMaisVotados = ordenadas.slice(0, 2).map(c => ({
    ...c,
    percentagem: Number(((c.votos / totalValidos) * 100).toFixed(2))
  }));

  return {
    totalValidos,
    eleitoPrimeiraVolta: false,
    vencedor: null,
    segundaVolta: doisMaisVotados,
    resumo: `Nenhum candidato atingiu maioria absoluta (> 50%). Prevê-se 2.ª Volta entre ${doisMaisVotados.map(c => c.sigla).join(" e ")}.`
  };
}

module.exports = {
  CIRCULOS_CABO_VERDE,
  TIPOS_ELEICAO,
  gerarCadernoExperimentalDGAPE,
  calcularDHondt,
  calcularResultadoPresidencial
};
