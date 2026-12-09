/**
 * Serviço de Apuramento Eleitoral de Cabo Verde
 * - Método de d'Hondt (Legislativas / Autárquicas)
 * - Maioria Absoluta / 2.ª Volta (Presidenciais)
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
  calcularDHondt,
  calcularResultadoPresidencial
};
