/**
 * Módulo de Relatórios Oficiais — Código Eleitoral de Cabo Verde (VotoChain v2.0)
 *  1. Edital Oficial de Apuramento / Mapa Nacional (Imprimível / Guardar como PDF)
 *  2. Exportação do Mapa por Círculo Eleitoral em CSV (UTF-8 com BOM para Excel)
 */

export function gerarEditalOficialPDF(st) {
  if (!st) return;
  const rd = st.resultadoDetalhado;
  const inscritos = rd ? rd.totalInscritos : st.totalEleitores;
  const votantes = rd ? rd.totalBoletins : st.totalBoletins;
  const abstencao = Math.max(0, inscritos - votantes);
  const taxaPart = inscritos > 0 ? ((votantes / inscritos) * 100).toFixed(2) : "0.00";
  const taxaAbst = inscritos > 0 ? ((abstencao / inscritos) * 100).toFixed(2) : "0.00";
  const validos = rd ? rd.votosValidos : "—";
  const brancos = rd ? rd.votosBrancos : "—";
  const nulos = rd ? 0 : "—";
  const regra = st.tipoRegra || st.tipoEleicao;

  let tabelaResultados = `<p><em>Resultados ainda não apurados (Estado atual: ${st.estado}).</em></p>`;
  if (rd && rd.listasResumo) {
    tabelaResultados = `
      <table>
        <thead>
          <tr><th>Sigla</th><th>Candidatura / Lista</th><th>Votos</th><th>% sobre Votantes</th></tr>
        </thead>
        <tbody>
          ${rd.listasResumo.map(l => `
            <tr>
              <td><strong>${l.sigla}</strong></td>
              <td>${l.nome}</td>
              <td>${l.votos}</td>
              <td>${l.percentagem}%</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
    if (regra === "legislativas" && rd.analiseEleitoral?.mandatosTotaisPorLista) {
      tabelaResultados += `
        <h3>Distribuição de Deputados — Método de d'Hondt (Assembleia Nacional)</h3>
        <table>
          <thead><tr><th>Partido / Lista</th><th>Votos</th><th>Deputados Atribuídos</th></tr></thead>
          <tbody>
            ${rd.analiseEleitoral.mandatosTotaisPorLista.map(m => `
              <tr><td><strong>${m.sigla}</strong> — ${m.nome}</td><td>${m.votos}</td><td><strong>${m.mandatos}</strong></td></tr>
            `).join("")}
          </tbody>
        </table>
      `;
    } else if (regra === "presidenciais" && rd.analiseEleitoral?.resumo) {
      tabelaResultados += `<p class="box"><strong>Veredito Presidencial (Código Eleitoral CV):</strong> ${rd.analiseEleitoral.resumo}</p>`;
    }
  }

  const tabelaCirculos = `
    <table>
      <thead>
        <tr><th>Cód.</th><th>Círculo Eleitoral</th><th>Âmbito</th><th>Mandatos</th><th>Inscritos</th><th>Votantes</th><th>Abstenção</th></tr>
      </thead>
      <tbody>
        ${st.participacaoPorCirculo.map(c => {
          const absC = Math.max(0, c.registados - c.votosRegistados);
          const pctAbs = c.registados > 0 ? ((absC / c.registados) * 100).toFixed(1) : "0.0";
          return `
            <tr>
              <td>${c.codigo}</td>
              <td>${c.nome}</td>
              <td>${c.tipo}</td>
              <td>${c.mandatos}</td>
              <td>${c.registados}</td>
              <td>${c.votosRegistados}</td>
              <td>${absC} (${pctAbs}%)</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;

  const ocorrenciasHtml =
    st.ocorrencias && st.ocorrencias.length > 0
      ? `<ul>${st.ocorrencias.map(o => `<li><strong>[${o.data} ${o.hora} — ${o.tipo}]</strong> (${o.autor}, estado <em>${o.estadoEleicao}</em>): ${o.descricao}</li>`).join("")}</ul>`
      : `<p><em>Sem reclamações, protestos ou ocorrências registadas até ao momento.</em></p>`;

  const guardioesHtml = st.guardioes.lista
    .map(g => `<li><strong>${g.sigla}</strong> (${g.instituicao}) — Conta: <code>${g.address}</code> — Estado: <strong>${g.submetido ? "Assinado On-Chain" : "Pendente"}</strong></li>`)
    .join("");

  const html = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <title>Edital Oficial de Apuramento — ${st.tituloEleicao}</title>
  <style>
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0F172A; margin: 28px; font-size: 12px; line-height: 1.45; }
    .top { border-bottom: 3px solid #003893; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; }
    .top h1 { margin: 0; font-size: 16px; color: #003893; }
    .top p { margin: 2px 0 0; font-size: 11px; color: #475569; }
    .aviso { background: #FEF3C7; border: 1px solid #D97706; padding: 6px 10px; font-size: 10.5px; margin-bottom: 14px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #CBD5E1; border-top: 3px solid #003893; padding: 8px; }
    .kpi .v { font-size: 15px; font-weight: 800; color: #003893; }
    .kpi .l { font-size: 10px; color: #475569; }
    h2 { font-size: 13px; color: #003893; border-bottom: 1px solid #CBD5E1; padding-bottom: 3px; margin: 16px 0 8px; }
    h3 { font-size: 12px; margin: 12px 0 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 11px; }
    th, td { border: 1px solid #CBD5E1; padding: 5px 7px; text-align: left; }
    th { background: #F1F5F9; color: #002664; }
    .box { background: #F8FAFC; border-left: 3px solid #003893; padding: 8px 10px; font-size: 11px; word-break: break-all; }
    code { font-family: Consolas, monospace; font-size: 10px; }
    .sign { margin-top: 26px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; text-align: center; font-size: 10.5px; }
    .sign div { border-top: 1px solid #475569; padding-top: 6px; }
    @media print { .no-print { display: none; } body { margin: 14px; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:12px;text-align:right;">
    <button onclick="window.print()" style="background:#003893;color:#fff;border:none;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;">Imprimir / Guardar como PDF</button>
  </div>
  <div class="top">
    <div>
      <h1>REPÚBLICA DE CABO VERDE — EDITAL OFICIAL DE APURAMENTO (VOTOCHAIN)</h1>
      <p><strong>${st.tituloEleicao}</strong> &bull; Janela Legal de Referência: 08:00–18:00 &bull; Gerado em: ${new Date().toLocaleString("pt-PT")}</p>
    </div>
  </div>
  <div class="aviso">
    <strong>Protótipo Académico Uni-CV / FCT:</strong> Documento gerado em ambiente experimental com credenciais fictícias no âmbito do TFC de Engenharia Informática e de Computadores. Sem valor eleitoral vinculativo.
  </div>

  <div class="kpis">
    <div class="kpi"><div class="v">${inscritos}</div><div class="l">Eleitores Inscritos (DGAPE)</div></div>
    <div class="kpi"><div class="v">${votantes} (${taxaPart}%)</div><div class="l">Votantes / Participação</div></div>
    <div class="kpi"><div class="v">${abstencao} (${taxaAbst}%)</div><div class="l">Abstenção</div></div>
    <div class="kpi"><div class="v">${validos} / ${brancos} / ${nulos}</div><div class="l">Válidos / Brancos / Nulos (0 — RF10)</div></div>
  </div>

  <h2>1. Resultados Apurados e Reconciliados On-Chain</h2>
  ${tabelaResultados}

  <h2>2. Participação e Abstenção pelos 13 Círculos Eleitorais (Território Nacional + Diáspora)</h2>
  ${tabelaCirculos}

  <h2>3. Evidências Criptográficas e Comité de Guardiões (Shamir 2-de-3)</h2>
  <div class="box">
    <strong>Contrato EVM (VotoChainCore.sol):</strong> <code>${st.contrato}</code><br/>
    <strong>Prova Mix-Net (3 Relays: Praia &rarr; Mindelo &rarr; Diáspora):</strong> <code>${st.mixNet.hashProvaOnChain}</code><br/>
    <strong>Hash de Evidência do Apuramento On-Chain:</strong> <code>${st.hashEvidenciaApuramento}</code>
  </div>
  <ul>${guardioesHtml}</ul>

  <h2>4. Livro de Ocorrências, Reclamações e Protestos (Art. 100.º CRCV)</h2>
  ${ocorrenciasHtml}

  <div class="sign">
    <div>Comissão Nacional de Eleições (CNE)</div>
    <div>Tribunal Constitucional (Guardião #2)</div>
    <div>Observatório da Sociedade Civil / Delegados</div>
  </div>
</body>
</html>`;

  const w = window.open("", "_blank");
  if (!w) {
    alert("Permita pop-ups no navegador para abrir o Edital Oficial em PDF.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function exportarMapaCSV(st) {
  if (!st) return;
  const linhas = [
    ["Codigo", "Circulo Eleitoral", "Ambito", "Mandatos AN", "Inscritos", "Votantes", "Abstencao", "Taxa Participacao (%)", "Taxa Abstencao (%)"].join(";")
  ];

  for (const c of st.participacaoPorCirculo) {
    const abs = Math.max(0, c.registados - c.votosRegistados);
    const pPart = c.registados > 0 ? ((c.votosRegistados / c.registados) * 100).toFixed(2) : "0.00";
    const pAbs = c.registados > 0 ? ((abs / c.registados) * 100).toFixed(2) : "0.00";
    linhas.push([c.codigo, `"${c.nome}"`, c.tipo, c.mandatos, c.registados, c.votosRegistados, abs, pPart, pAbs].join(";"));
  }

  if (st.resultadoDetalhado?.listasResumo) {
    linhas.push("");
    linhas.push(["Sigla", "Candidatura / Lista", "Votos", "Percentagem (%)"].join(";"));
    for (const l of st.resultadoDetalhado.listasResumo) {
      linhas.push([l.sigla, `"${l.nome}"`, l.votos, l.percentagem].join(";"));
    }
    linhas.push(["NULOS", '"Votos Nulos (prevenidos por validacao RF10)"', 0, "0.00"].join(";"));
  }

  // BOM UTF-8 para abrir com acentos corretos no Microsoft Excel
  const blob = new Blob(["\uFEFF" + linhas.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Mapa_Eleitoral_VotoChain_${st.tipoEleicao}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
