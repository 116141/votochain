/**
 * Módulo de Relatórios Oficiais — Modelo Inspirado nos Editais e Mapas Oficiais da CNE de Cabo Verde
 * (Boletim Oficial I Série / Mapa dos Resultados por Círculo — Protótipo Académico VotoChain Uni-CV)
 *  1. Edital Oficial & Mapa Nacional (Imprimível / Guardar como PDF) com logotipos CNE, Gov CV, DGAPE e VotoChain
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
  const origin = window.location.origin;

  let tabelaResultados = `<p><em>Resultados ainda não apurados (Estado atual: ${st.estado}).</em></p>`;
  if (rd && rd.listasResumo) {
    tabelaResultados = `
      <table>
        <thead>
          <tr>
            <th>Sigla</th>
            <th>Candidatura / Força Política</th>
            <th class="num">Votos Válidos</th>
            <th class="num">% sobre Votantes</th>
          </tr>
        </thead>
        <tbody>
          ${rd.listasResumo.map(l => `
            <tr>
              <td><strong>${l.sigla}</strong></td>
              <td>${l.nome}</td>
              <td class="num">${l.votos}</td>
              <td class="num">${l.percentagem}%</td>
            </tr>
          `).join("")}
          <tr class="total-row">
            <td colspan="2"><strong>Total (incl. ${brancos} Brancos e 0 Nulos)</strong></td>
            <td class="num"><strong>${votantes}</strong></td>
            <td class="num"><strong>100,00%</strong></td>
          </tr>
        </tbody>
      </table>
    `;
    if (regra === "legislativas" && rd.analiseEleitoral?.mandatosTotaisPorLista) {
      tabelaResultados += `
        <h3>Distribuição de Mandatos na Assembleia Nacional — Método de d'Hondt (72 Deputados)</h3>
        <table>
          <thead><tr><th>Partido / Lista</th><th class="num">Votos</th><th class="num">Deputados Atribuídos</th></tr></thead>
          <tbody>
            ${rd.analiseEleitoral.mandatosTotaisPorLista.map(m => `
              <tr><td><strong>${m.sigla}</strong> — ${m.nome}</td><td class="num">${m.votos}</td><td class="num"><strong>${m.mandatos}</strong></td></tr>
            `).join("")}
          </tbody>
        </table>
      `;
    } else if (regra === "presidenciais" && rd.analiseEleitoral?.resumo) {
      tabelaResultados += `<p class="box"><strong>Veredito Presidencial (Código Eleitoral CV):</strong> ${rd.analiseEleitoral.resumo}</p>`;
    }
  }

  // Tabela fiel ao formato oficial do Mapa da CNE (Inscritos | Votantes | Válidos | Brancos | Nulos | Abstenção N.º e %)
  const tabelaCirculos = `
    <table>
      <thead>
        <tr>
          <th rowspan="2" class="num">N.º</th>
          <th rowspan="2">Cód.</th>
          <th rowspan="2">Círculo Eleitoral</th>
          <th rowspan="2">Âmbito</th>
          <th rowspan="2" class="num">N.º de Inscritos</th>
          <th rowspan="2" class="num">Votantes</th>
          <th rowspan="2" class="num">Votos Nulos</th>
          <th colspan="2" style="text-align:center;">Abstenção</th>
        </tr>
        <tr>
          <th class="num">N.º</th>
          <th class="num">%</th>
        </tr>
      </thead>
      <tbody>
        ${st.participacaoPorCirculo.map((c, idx) => {
          const absC = Math.max(0, c.registados - c.votosRegistados);
          const pctAbs = c.registados > 0 ? ((absC / c.registados) * 100).toFixed(2).replace(".", ",") : "0,00";
          return `
            <tr>
              <td class="num">${idx + 1}</td>
              <td><strong>${c.codigo}</strong></td>
              <td>${c.nome}</td>
              <td>${c.tipo}</td>
              <td class="num">${c.registados}</td>
              <td class="num">${c.votosRegistados}</td>
              <td class="num">0</td>
              <td class="num">${absC}</td>
              <td class="num">${pctAbs}%</td>
            </tr>
          `;
        }).join("")}
        <tr class="total-row">
          <td colspan="4"><strong>Total Nacional + Diáspora</strong></td>
          <td class="num"><strong>${inscritos}</strong></td>
          <td class="num"><strong>${votantes}</strong></td>
          <td class="num"><strong>0</strong></td>
          <td class="num"><strong>${abstencao}</strong></td>
          <td class="num"><strong>${String(taxaAbst).replace(".", ",")}%</strong></td>
        </tr>
      </tbody>
    </table>
  `;

  const ocorrenciasHtml =
    st.ocorrencias && st.ocorrencias.length > 0
      ? `<ul>${st.ocorrencias.map(o => `<li><strong>[${o.data} ${o.hora} — ${o.tipo}]</strong> (${o.autor}, estado <em>${o.estadoEleicao}</em>): ${o.descricao}</li>`).join("")}</ul>`
      : `<p><em>Sem reclamações, protestos ou ocorrências registadas na ata.</em></p>`;

  const guardioesHtml = st.guardioes.lista
    .map(g => `<li><strong>${g.sigla}</strong> (${g.instituicao}) — Conta EVM: <code>${g.address}</code> — Estado: <strong>${g.submetido ? "Assinado On-Chain" : "Pendente"}</strong></li>`)
    .join("");

  const dataExtenso = new Date().toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const html = `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <title>Edital Oficial — ${st.tituloEleicao}</title>
  <style>
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0F172A; margin: 24px 30px; font-size: 11.5px; line-height: 1.45; }
    .bo-strip { display: flex; justify-content: space-between; border-bottom: 2px solid #003893; padding-bottom: 6px; margin-bottom: 14px; color: #003893; font-weight: 700; font-size: 11px; }
    .logos-bar { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 12px; }
    .logos-bar img { height: 42px; object-fit: contain; }
    .logos-bar img.gov { height: 48px; }
    .title-block { text-align: center; margin-bottom: 14px; }
    .title-block h1 { margin: 0; font-size: 15.5px; color: #002664; text-transform: uppercase; letter-spacing: 0.02em; }
    .title-block h2 { margin: 4px 0 0; font-size: 12.5px; color: #003893; font-weight: 700; }
    .edital-intro { font-size: 11px; text-align: justify; margin: 10px 0 12px; color: #1E293B; }
    .aviso { background: #FEF3C7; border: 1px solid #D97706; padding: 6px 10px; font-size: 10px; margin-bottom: 12px; border-radius: 4px; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #94A3B8; border-top: 3px solid #003893; padding: 7px 9px; }
    .kpi .v { font-size: 14px; font-weight: 800; color: #003893; }
    .kpi .l { font-size: 9.8px; color: #475569; }
    h2.sec { font-size: 12.5px; color: #003893; border-bottom: 1.5px solid #003893; padding-bottom: 3px; margin: 16px 0 8px; text-transform: uppercase; }
    h3 { font-size: 11.5px; margin: 10px 0 6px; color: #002664; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5px; }
    th, td { border: 1px solid #64748B; padding: 4px 6px; text-align: left; }
    th { background: #EFF6FF; color: #002664; font-weight: 700; }
    td.num, th.num { text-align: right; }
    tr.total-row td { background: #F1F5F9; font-weight: 700; }
    .box { background: #F8FAFC; border: 1px solid #CBD5E1; border-left: 3px solid #003893; padding: 8px 10px; font-size: 10.5px; word-break: break-all; }
    code { font-family: Consolas, monospace; font-size: 9.8px; }
    .sign { margin-top: 28px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; text-align: center; font-size: 10px; }
    .sign div { border-top: 1px solid #334155; padding-top: 6px; }
    .footer-dgape { margin-top: 18px; padding-top: 8px; border-top: 1px solid #CBD5E1; display: flex; justify-content: space-between; align-items: center; font-size: 9.5px; color: #475569; }
    .footer-dgape img { height: 24px; object-fit: contain; }
    @media print { .no-print { display: none; } body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:12px;text-align:right;">
    <button onclick="window.print()" style="background:#003893;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-weight:700;cursor:pointer;">Imprimir / Guardar como PDF</button>
  </div>

  <div class="bo-strip">
    <span>${dataExtenso}</span>
    <span>EDITAL ELEITORAL &bull; PROTÓTIPO VOTOCHAIN (UNI-CV)</span>
  </div>

  <div class="logos-bar">
    <img src="${origin}/img/cne-logo.png" alt="CNE Cabo Verde" />
    <img src="${origin}/img/gov-cv-logo.png" alt="Governo de Cabo Verde" class="gov" />
    <img src="${origin}/img/votochain-logo.svg" alt="VotoChain" />
  </div>

  <div class="title-block">
    <h1>${st.tituloEleicao}</h1>
    <h2>EDITAL E MAPA NACIONAL DOS RESULTADOS POR CÍRCULO ELEITORAL</h2>
  </div>

  <p class="edital-intro">
    A Comissão Nacional de Eleições torna público, nos termos do Código Eleitoral da República de Cabo Verde e de acordo com o apuramento reconciliado no contrato inteligente <code>${st.contrato}</code> (janela legal de referência 08:00–18:00), o mapa consolidado dos resultados eleitorais, participação, abstenção e evidências criptográficas de auditoria ponta a ponta.
  </p>

  <div class="aviso">
    <strong>Aviso Académico (Uni-CV / FCT):</strong> Documento gerado em ambiente experimental pelo protótipo <strong>VotoChain v2.0</strong> com credenciais fictícias, inspirado nos editais oficiais da CNE e do Boletim Oficial de Cabo Verde. Sem valor eleitoral vinculativo.
  </div>

  <div class="kpis">
    <div class="kpi"><div class="v">${inscritos}</div><div class="l">N.º de Inscritos (DGAPE)</div></div>
    <div class="kpi"><div class="v">${votantes} (${taxaPart}%)</div><div class="l">Votantes / Participação</div></div>
    <div class="kpi"><div class="v">${abstencao} (${taxaAbst}%)</div><div class="l">Abstenção</div></div>
    <div class="kpi"><div class="v">${validos} / ${brancos} / ${nulos}</div><div class="l">Válidos / Brancos / Nulos (0 — RF10)</div></div>
  </div>

  <h2 class="sec">1. Resultados Globais Apurados e Reconciliados</h2>
  ${tabelaResultados}

  <h2 class="sec">2. Mapa de Participação e Abstenção pelos 13 Círculos Eleitorais</h2>
  ${tabelaCirculos}

  <h2 class="sec">3. Auditoria Criptográfica (Mix-Net 3 Relays &amp; Shamir 2-de-3)</h2>
  <div class="box">
    <strong>Contrato EVM (VotoChainCore.sol):</strong> <code>${st.contrato}</code><br/>
    <strong>Prova Mix-Net (Praia &rarr; Mindelo &rarr; Diáspora):</strong> <code>${st.mixNet.hashProvaOnChain}</code><br/>
    <strong>Hash de Evidência do Apuramento On-Chain:</strong> <code>${st.hashEvidenciaApuramento}</code>
  </div>
  <ul>${guardioesHtml}</ul>

  <h2 class="sec">4. Livro de Ocorrências, Reclamações e Protestos (Art. 100.º CRCV)</h2>
  ${ocorrenciasHtml}

  <div class="sign">
    <div>Comissão Nacional de Eleições (CNE)</div>
    <div>Tribunal Constitucional (Guardião #2)</div>
    <div>Observatório da Sociedade Civil / Delegados</div>
  </div>

  <div class="footer-dgape">
    <img src="${origin}/img/dgape-logo.png" alt="DGAPE Cabo Verde" />
    <span>Apoio Técnico ao Recenseamento (DGAPE) &bull; VotoChain v2.0 (Uni-CV / FCT)</span>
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
    ["N", "Codigo", "Circulo Eleitoral", "Ambito", "Mandatos AN", "Inscritos", "Votantes", "Votos Nulos", "Abstencao", "Taxa Participacao (%)", "Taxa Abstencao (%)"].join(";")
  ];

  st.participacaoPorCirculo.forEach((c, idx) => {
    const abs = Math.max(0, c.registados - c.votosRegistados);
    const pPart = c.registados > 0 ? ((c.votosRegistados / c.registados) * 100).toFixed(2) : "0.00";
    const pAbs = c.registados > 0 ? ((abs / c.registados) * 100).toFixed(2) : "0.00";
    linhas.push([idx + 1, c.codigo, `"${c.nome}"`, c.tipo, c.mandatos, c.registados, c.votosRegistados, 0, abs, pPart, pAbs].join(";"));
  });

  if (st.resultadoDetalhado?.listasResumo) {
    linhas.push("");
    linhas.push(["Sigla", "Candidatura / Lista", "Votos", "Percentagem (%)"].join(";"));
    for (const l of st.resultadoDetalhado.listasResumo) {
      linhas.push([l.sigla, `"${l.nome}"`, l.votos, l.percentagem].join(";"));
    }
    linhas.push(["NULOS", '"Votos Nulos (prevenidos por validacao RF10)"', 0, "0.00"].join(";"));
  }

  const blob = new Blob(["\uFEFF" + linhas.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Mapa_Eleitoral_VotoChain_${st.tipoEleicao}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
