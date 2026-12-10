/**
 * Módulo de Renderização da Interface (Camada 1 — 4 Portais Institucionais)
 */

const ESTADOS_FSM = [
  "Criada",
  "Configurada",
  "Aberta",
  "Pausada",
  "Encerrada",
  "EmApuramento",
  "ResultadosPublicados"
];

export function shortHash(h) {
  if (!h || h.length < 18) return h || "—";
  return `${h.slice(0, 12)}...${h.slice(-8)}`;
}

export function renderEstadoGlobal(st) {
  renderCabecalhoEKpis(st);
  renderPortalEleitor(st);
  renderPortalDGAPE(st);
  renderPortalCNE(st);
  renderPortalAuditoria(st);
}

const LABELS_ELEICOES = {
  legislativas: "Legislativas 2026",
  presidenciais: "Presidenciais 2026",
  autarquicas: "Autárquicas Praia"
};

function obterProximoPasso(st) {
  if (st.estado === "Criada") {
    return st.candidatos.length < 2
      ? "Próximo passo (CNE): Adicionar pelo menos 2 candidaturas e selar o boletim."
      : "Próximo passo (CNE): Sortear ordem (opcional) e Selar Boletim para passar a Configurada.";
  }
  if (st.estado === "Configurada") return "Próximo passo (CNE): Abrir Eleição para iniciar a votação.";
  if (st.estado === "Aberta") return "Votação em curso — os eleitores podem votar na Cabine. Quando terminar, Encerrar Votação.";
  if (st.estado === "Pausada") return "Votação temporariamente suspensa — Retomar ou Encerrar Votação.";
  if (st.estado === "Encerrada") return "Próximo passo (CNE): Iniciar Apuramento para ativar Mix-Net e Guardiões.";
  if (st.estado === "EmApuramento") {
    if (!st.mixNet.executada && st.totalBoletins > 0) return "Próximo passo (CNE): Embaralhar Urna (Mix-Net) e aprovar 2 de 3 Guardiões.";
    if (!st.guardioes.quorumAtingido) return `Próximo passo (CNE): Aprovar fragmentos de pelo menos ${st.guardioes.quorum} Guardiões (${st.guardioes.aprovacoes}/${st.guardioes.quorum}).`;
    return "Quórum atingido! Próximo passo (CNE): Clicar em Apurar e Publicar Resultados.";
  }
  return "Eleição concluída — Resultados Oficiais e Edital PDF disponíveis em Auditoria & Resultados.";
}

function renderCabecalhoEKpis(st) {
  document.getElementById("subtituloEleicao").textContent = LABELS_ELEICOES[st.tipoEleicao] || st.tituloEleicao;
  document.getElementById("regraEleicaoTexto").textContent = st.regraEleicao;

  const sel = document.getElementById("seletorTipoEleicao");
  if (st.resumoEleicoes && st.resumoEleicoes.length > 0) {
    sel.innerHTML = st.resumoEleicoes
      .map(e => {
        const lbl = LABELS_ELEICOES[e.chave] || e.titulo || e.chave;
        return `<option value="${e.chave}">${lbl} (${e.estado})</option>`;
      })
      .join("");
  }
  sel.value = st.tipoEleicao;

  const badge = document.getElementById("badgeEstado");
  badge.textContent = st.estado === "Criada" ? "Em Configuração" : st.estado === "Configurada" ? "Fechada" : st.estado;
  badge.className = "badge-estado";
  if (st.estado === "Configurada" || st.estado === "Criada") badge.classList.add("configurada");
  else if (st.estado === "Pausada") badge.classList.add("pausada");
  else if (st.estado === "Encerrada") badge.classList.add("encerrada");
  else if (st.estado === "EmApuramento") badge.classList.add("apuramento");
  else if (st.estado === "ResultadosPublicados") badge.classList.add("publicados");

  // Indicadores nos separadores
  const dotCabine = document.getElementById("dotCabineAberta");
  if (dotCabine) dotCabine.classList.toggle("hidden", st.estado !== "Aberta");
  const badgeRes = document.getElementById("badgeResultadosProntos");
  if (badgeRes) badgeRes.classList.toggle("hidden", st.estado !== "ResultadosPublicados");

  // Ciclo de vida global no topo
  const proximoPasso = obterProximoPasso(st);
  const topHint = document.getElementById("cicloProximoPassoTop");
  if (topHint) topHint.textContent = proximoPasso;
  const guiaCne = document.getElementById("guiaProximoPassoCNE");
  if (guiaCne) guiaCne.textContent = proximoPasso;

  document.getElementById("kpiEleitores").textContent = st.totalEleitores;
  document.getElementById("kpiBoletins").textContent = st.totalBoletins;
  document.getElementById("kpiGuardioes").textContent = `${st.guardioes.aprovacoes} / ${st.guardioes.quorum}`;
  document.getElementById("kpiContrato").textContent = shortHash(st.contrato);
}

function renderPortalEleitor(st) {
  const amostras = st.cadernoResumo.filter((_, i) => i < 5 || i % 2 === 1).slice(0, 16);
  const chipHtml = c => `
      <button type="button" class="chip ${c.jaVotou ? "usado" : ""}" data-cred="${c.codigo}" title="${c.circuloNome} (${c.tipo})">
        ${c.codigo} <span>(${c.circuloNome.split(" ")[0]})</span>
      </button>
    `;
  const principaisEl = document.getElementById("chipsCredenciaisPrincipais");
  if (principaisEl) {
    principaisEl.innerHTML = amostras.slice(0, 4).map(chipHtml).join("");
    document.getElementById("chipsCredenciais").innerHTML = amostras.slice(4).map(chipHtml).join("");
  } else {
    document.getElementById("chipsCredenciais").innerHTML = amostras.map(chipHtml).join("");
  }

  const atualChecked = document.querySelector('input[name="votoOpcao"]:checked')?.value || "1";
  document.getElementById("listaOpcoesBoletim").innerHTML =
    st.candidatos.length === 0
      ? `<p class="hint-text">Ainda não existem candidaturas associadas a esta eleição. Adicione candidatos no painel CNE.</p>`
      : st.candidatos
          .map(c => `
            <label class="ballot-option">
              <input type="radio" name="votoOpcao" value="${c.id}" ${String(c.id) === String(atualChecked) ? "checked" : ""} />
              <img src="${c.logo || "/img/indep.svg"}" alt="Emblema ${c.sigla}" class="party-logo" />
              <div>
                <strong>${c.sigla} — ${c.nome}</strong>
                <div class="hint-text">${c.lema}</div>
              </div>
            </label>
          `)
          .join("");

  const aberta = st.estado === "Aberta";
  document.getElementById("btnVotar").disabled = !aberta;
  document.getElementById("btnSimularLote").disabled = !aberta;

  const avisoEl = document.getElementById("avisoEleicaoFechada");
  if (!aberta) {
    avisoEl.classList.remove("hidden");
    avisoEl.innerHTML =
      st.estado === "Configurada"
        ? `<strong>Eleição fechada:</strong> Aguarda abertura oficial pela CNE.`
        : `<strong>Votação encerrada:</strong> Estado atual — <strong>${st.estado}</strong>.`;
  } else {
    avisoEl.classList.add("hidden");
  }

  const fluxoEl = document.getElementById("detalheUltimoFluxo");
  if (st.ultimoFluxoVoto) {
    const uf = st.ultimoFluxoVoto;
    fluxoEl.innerHTML = `
      <div class="mono-box mono-box-success">
        <strong>Último Boletim Processado (${uf.hora}) — ${uf.circulo}:</strong><br/>
        ${uf.mixRoute.circuito.map(s => `&rarr; ${s.relayNome} (${s.latenciaSimuladaMs} ms, env: ${s.envelopeHash})`).join("<br/>")}<br/>
        &rarr; <strong>EVM Commit:</strong> ${shortHash(uf.txHash)} (${uf.gasUsed.toLocaleString("pt-PT")} gas • ${uf.latenciaMs} ms)
      </div>
    `;
  } else {
    fluxoEl.innerHTML = "";
  }
}

function renderPortalDGAPE(st) {
  document.getElementById("contaDgapeTxt").textContent = st.contas.dgape;
  document.getElementById("contaCneTxt").textContent = st.contas.cne;
  document.getElementById("contasInstitucionaisBox").innerHTML = `
    <strong>CNE (Ciclo de Vida / Apuramento):</strong> ${st.contas.cne}<br/>
    <strong>DGAPE (Recenseamento / Caderno):</strong> ${st.contas.dgape}<br/>
    <strong>Mix-Net Exit Relay (Submissão Anónima):</strong> ${st.contas.relay}<br/>
    <strong>Guardião 1 (CNE):</strong> ${st.guardioes.lista[0].address}<br/>
    <strong>Guardião 2 (Tribunal Constitucional):</strong> ${st.guardioes.lista[1].address}<br/>
    <strong>Guardião 3 (Sociedade Civil / Uni-CV):</strong> ${st.guardioes.lista[2].address}
  `;

  const selCirc = document.getElementById("novoCirculoSelect");
  if (selCirc.options.length === 0) {
    selCirc.innerHTML = st.circulos
      .map(c => `<option value="${c.id}">${c.id}. ${c.nome} (${c.tipo} — ${c.mandatos} mandatos)</option>`)
      .join("");
  }

  document.getElementById("tabelaCirculosDGAPE").innerHTML = st.participacaoPorCirculo
    .map(c => `
      <tr>
        <td><strong>${c.codigo}</strong></td>
        <td>${c.nome}</td>
        <td><span class="pill ${c.tipo === "Diáspora" ? "pill-dia" : "pill-nac"}">${c.tipo}</span></td>
        <td><strong>${c.mandatos}</strong></td>
        <td>${c.registados}</td>
        <td><strong>${c.votosRegistados}</strong></td>
      </tr>
    `)
    .join("");
}

function renderPortalCNE(st) {
  // Catálogo de partidos e gestão de candidaturas (apenas no estado Criada)
  const selPart = document.getElementById("selPartidoCandidato");
  if (selPart && selPart.options.length === 0 && st.partidosCatalogo) {
    selPart.innerHTML = st.partidosCatalogo
      .map(p => `<option value="${p.sigla}">${p.sigla} — ${p.nome}</option>`)
      .join("");
  }

  const emCriacao = st.estado === "Criada";
  document.getElementById("formCandidaturasBox").classList.toggle("hidden", !emCriacao);
  document.getElementById("avisoBoletimSelado").classList.toggle("hidden", emCriacao);
  document.getElementById("btnSortearBoletim").disabled = !emCriacao || st.candidatos.length < 2;
  document.getElementById("btnSelarBoletim").disabled = !emCriacao || st.candidatos.length < 2;

  const detGestao = document.getElementById("detalhesGestaoEleicoes");
  if (detGestao && emCriacao) detGestao.open = true;

  document.getElementById("listaCandidatosCNE").innerHTML =
    st.candidatos.length === 0
      ? `<p class="hint-text">Nenhuma candidatura adicionada ainda (adicione pelo menos 2 para selar o boletim).</p>`
      : st.candidatos
          .map((c, idx) => `
            <div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.86rem;">
              <strong>#${idx + 1}</strong>
              <img src="${c.logo || "/img/indep.svg"}" alt="${c.sigla}" class="party-logo-sm" />
              <span><strong>${c.sigla}</strong> — ${c.nome}</span>
            </div>
          `)
          .join("");

  document.getElementById("barraFSM").innerHTML = ESTADOS_FSM.map((nome, idx) => {
    let cls = "fsm-step";
    if (idx === st.estadoIdx) cls += " current";
    else if (idx < st.estadoIdx) cls += " done";
    return `<span class="${cls}">${idx + 1}. ${nome}</span>`;
  }).join("");

  document.getElementById("btnAbrir").disabled = st.estado !== "Configurada";
  document.getElementById("btnPausar").disabled = st.estado !== "Aberta";
  document.getElementById("btnRetomar").disabled = st.estado !== "Pausada";
  document.getElementById("btnEncerrar").disabled = !(st.estado === "Aberta" || st.estado === "Pausada");
  document.getElementById("btnIniciarApur").disabled = st.estado !== "Encerrada";
  document.getElementById("btnMixNet").disabled = st.estado !== "EmApuramento" || st.totalBoletins === 0;

  const mixBox = document.getElementById("resultadoMixNetBox");
  if (st.mixNet.executada) {
    mixBox.innerHTML = `
      <div class="mono-box mono-box-success">
        <strong class="msg-ok">Prova Mix-Net Selada On-Chain:</strong> ${st.mixNet.hashProvaOnChain}<br/>
        ${st.mixNet.rondas.map(r => `• ${r.relayNome}: ${r.totalBoletins} boletins embaralhados | Integridade: <strong>${r.integridadePreservada ? "OK" : "FALHA"}</strong>`).join("<br/>")}
      </div>
    `;
  } else if (st.estado === "EmApuramento" && st.totalBoletins === 0) {
    mixBox.innerHTML = `<p class="hint-text">A urna foi encerrada com <strong>0 boletins</strong>. Para testar a Mix-Net e o Método de d'Hondt com votos, troque a eleição no menu do topo (ou reinicie), vote / clique em <em>Simular Lote</em> no Portal 1 e só depois encerre.</p>`;
  } else {
    mixBox.innerHTML = `<p class="hint-text">Aguarda fase <code>EmApuramento</code> para embaralhar os ${st.totalBoletins} boletins cifrados nos 3 relays.</p>`;
  }

  document.getElementById("gridGuardioes").innerHTML = st.guardioes.lista
    .map(g => `
      <div class="guardian-card ${g.submetido ? "ok" : ""}">
        <div class="fw-bold">${g.sigla} — Guardião #${g.id}</div>
        <div class="hint-text">${g.instituicao}</div>
        <div class="td-mono hint-text">
          Conta: ${shortHash(g.address)}<br/>
          Fragmento Shamir: ${g.fragmentoPreview}
        </div>
        ${g.submetido
          ? `<span class="pill pill-ok">Aprovado On-Chain (${shortHash(g.txHash)})</span>`
          : `<button type="button" class="btn btn-sm" data-guardiao-id="${g.id}" ${st.estado !== "EmApuramento" ? "disabled" : ""}>Submeter Fragmento #${g.id}</button>`
        }
      </div>
    `)
    .join("");

  document.getElementById("statusQuorumTxt").innerHTML = st.guardioes.quorumAtingido
    ? `<span class="msg-ok">Quórum Shamir (${st.guardioes.aprovacoes}/${st.guardioes.quorum}) ATINGIDO! Chave AES-256 pronta para reconstrução por Lagrange.</span>`
    : st.estado === "EmApuramento"
      ? `<span class="hint-text">Quórum Shamir: ${st.guardioes.aprovacoes} de ${st.guardioes.quorum} guardiões submetidos — clique em <strong>Submeter Fragmento</strong> em pelo menos 2 guardiões acima.</span>`
      : `<span class="hint-text">Quórum Shamir: ${st.guardioes.aprovacoes} de ${st.guardioes.quorum} guardiões necessários (ative EmApuramento primeiro).</span>`;

  document.getElementById("btnApurarFinal").disabled = !(st.estado === "EmApuramento" && st.guardioes.quorumAtingido);
}

function renderPortalAuditoria(st) {
  renderAfluenciaTempoReal(st);
  renderResultadosOficiais(st);

  const ocBox = document.getElementById("listaOcorrenciasBox");
  if (ocBox) {
    const listaOc = st.ocorrencias || [];
    ocBox.innerHTML =
      listaOc.length === 0
        ? `<p class="hint-text">Nenhuma ocorrência ou protesto registado até ao momento.</p>`
        : listaOc
            .map(o => `
              <div class="mono-box" style="margin:6px 0;font-family:inherit;">
                <strong>[${o.hora} — ${o.tipo}]</strong> ${o.autor} <span class="pill pill-nac">${o.estadoEleicao}</span><br/>
                <span>${o.descricao}</span>
              </div>
            `)
            .join("");
  }

  document.getElementById("tabelaBoletins").innerHTML =
    st.boletins.length === 0
      ? `<tr><td colspan="5" class="hint-text">Nenhum boletim cifrado registado ainda.</td></tr>`
      : st.boletins
          .map(b => `
            <tr>
              <td>${b.indice}</td>
              <td>${b.circuloNome}</td>
              <td class="td-mono">${shortHash(b.nullifierHash)}</td>
              <td class="td-mono">${shortHash(b.compromissoHash)}</td>
              <td>${b.tamanhoBytes} bytes</td>
            </tr>
          `)
          .join("");

  document.getElementById("tabelaLogs").innerHTML = st.logs
    .map(l => `
      <tr>
        <td>${l.hora}</td>
        <td><strong>${l.ator}</strong></td>
        <td>${l.acao}</td>
        <td><strong>${l.gas.toLocaleString("pt-PT")}</strong></td>
        <td class="td-mono">${shortHash(l.txHash)}</td>
      </tr>
    `)
    .join("");
}

function renderAfluenciaTempoReal(st) {
  const totReg = st.totalEleitores || 0;
  const totVot = st.totalBoletins || 0;
  const totAbs = Math.max(0, totReg - totVot);
  document.getElementById("afluenciaGlobalPct").textContent = `${totReg > 0 ? ((totVot / totReg) * 100).toFixed(1) : "0.0"}%`;
  document.getElementById("afluenciaGlobalTxt").textContent = `Participação Global (${totVot} / ${totReg})`;
  document.getElementById("abstencaoGlobalPct").textContent = `${totReg > 0 ? ((totAbs / totReg) * 100).toFixed(1) : "0.0"}%`;
  document.getElementById("abstencaoGlobalTxt").textContent = `Abstenção (${totAbs} / ${totReg})`;

  const nac = st.participacaoPorCirculo.filter(c => c.tipo === "Nacional");
  const dia = st.participacaoPorCirculo.filter(c => c.tipo === "Diáspora");
  const nacReg = nac.reduce((a, c) => a + c.registados, 0);
  const nacVot = nac.reduce((a, c) => a + c.votosRegistados, 0);
  const diaReg = dia.reduce((a, c) => a + c.registados, 0);
  const diaVot = dia.reduce((a, c) => a + c.votosRegistados, 0);

  document.getElementById("afluenciaNacionalPct").textContent = `${nacReg > 0 ? ((nacVot / nacReg) * 100).toFixed(1) : "0.0"}%`;
  document.getElementById("afluenciaNacionalTxt").textContent = `Território Nacional — 10 Círculos (${nacVot} / ${nacReg})`;
  document.getElementById("afluenciaDiasporaPct").textContent = `${diaReg > 0 ? ((diaVot / diaReg) * 100).toFixed(1) : "0.0"}%`;
  document.getElementById("afluenciaDiasporaTxt").textContent = `Diáspora — 3 Círculos (${diaVot} / ${diaReg})`;

  const badgeSigilo = document.getElementById("badgeSigiloTempoReal");
  if (st.estado === "ResultadosPublicados") {
    badgeSigilo.textContent = "Resultados Publicados";
    badgeSigilo.className = "pill pill-nac";
  } else {
    badgeSigilo.textContent = "Ao Vivo • Votos Secretos";
    badgeSigilo.className = "pill pill-ok";
  }

  document.getElementById("painelAfluenciaCirculos").innerHTML = st.participacaoPorCirculo
    .map(c => {
      const pct = c.registados > 0 ? Math.round((c.votosRegistados / c.registados) * 100) : 0;
      const cor = c.tipo === "Diáspora" ? "#D97706" : "#003893";
      return `
        <div class="bar-wrap">
          <div class="bar-head">
            <span>${c.nome} <span class="pill ${c.tipo === "Diáspora" ? "pill-dia" : "pill-nac"}">${c.tipo}</span></span>
            <span>${c.votosRegistados}/${c.registados} (${pct}%)</span>
          </div>
          <div class="bar-bg bar-bg-sm">
            <div class="bar-fill" style="width:${pct}%;background:${cor};"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderResultadosOficiais(st) {
  const regraEfetiva = st.tipoRegra || st.tipoEleicao;
  const tituloEl = document.getElementById("tituloResultadosOficiais");
  if (tituloEl) {
    tituloEl.textContent =
      regraEfetiva === "presidenciais"
        ? "Resultados Oficiais — Presidenciais (Maioria Absoluta)"
        : "Resultados Oficiais & Método de d'Hondt";
  }

  const cardRes = document.getElementById("cardResultadosOficiais");
  if (cardRes) {
    cardRes.classList.toggle("resultados-destaque", st.estado === "ResultadosPublicados");
  }

  const resBox = document.getElementById("painelResultadosOficiais");
  if (st.estado !== "ResultadosPublicados" || !st.resultadoDetalhado) {
    resBox.innerHTML = `<p class="desc"><em>Resultados bloqueados até ao encerramento, embaralhamento Mix-Net e quórum Shamir 2-de-3 (RNF16 — Equidade Eleitoral).</em></p>`;
    return;
  }

  const rd = st.resultadoDetalhado;
  const inscritos = rd.totalInscritos ?? st.totalEleitores ?? 0;
  const abstencao = rd.abstencaoTotal ?? Math.max(0, inscritos - rd.totalBoletins);
  const taxaPart = rd.taxaParticipacao ?? (inscritos > 0 ? ((rd.totalBoletins / inscritos) * 100).toFixed(2) : "0.00");
  const taxaAbst = rd.taxaAbstencao ?? (inscritos > 0 ? ((abstencao / inscritos) * 100).toFixed(2) : "0.00");
  const validos = rd.votosValidos ?? rd.totalBoletins;
  const brancos = rd.votosBrancos ?? 0;

  let html = `
    <div class="mono-box mono-box-success">
      <strong class="msg-ok">RESULTADOS RECONCILIADOS ON-CHAIN (${rd.totalBoletins} boletins decifrados)</strong><br/>
      <strong>Método Aplicado:</strong> ${rd.analiseEleitoral.metodo}<br/>
      <strong>Hash de Evidência On-Chain:</strong> ${rd.hashEvidenciaOnChain}
    </div>
    <div class="kpi-grid">
      <div class="kpi">
        <div class="val">${inscritos}</div>
        <div class="lbl">Eleitores Inscritos (DGAPE)</div>
      </div>
      <div class="kpi kpi-nacional">
        <div class="val">${taxaPart}%</div>
        <div class="lbl">Participação (${rd.totalBoletins} votantes)</div>
      </div>
      <div class="kpi kpi-abstencao">
        <div class="val">${taxaAbst}%</div>
        <div class="lbl">Abstenção (${abstencao} não votantes)</div>
      </div>
      <div class="kpi">
        <div class="val">${validos} / ${brancos} / 0</div>
        <div class="lbl">Válidos / Brancos / Nulos (RF10)</div>
      </div>
    </div>
    <h3>Votação Global (Território Nacional + Diáspora)</h3>
    ${rd.listasResumo.map(l => `
      <div class="bar-wrap">
        <div class="bar-head">
          <span><img src="${l.logo || "/img/indep.svg"}" alt="Emblema ${l.sigla}" class="party-logo-sm" />${l.sigla} — ${l.nome}</span>
          <span>${l.votos} voto(s) (${l.percentagem}%)</span>
        </div>
        <div class="bar-bg">
          <div class="bar-fill" style="width:${Math.max(2, l.percentagem)}%;background:${l.cor};"></div>
        </div>
      </div>
    `).join("")}
  `;

  if (regraEfetiva === "legislativas" && rd.analiseEleitoral.mandatosTotaisPorLista) {
    html += `
      <h3>Atribuição de Deputados à Assembleia Nacional — Método de d'Hondt (13 Círculos)</h3>
      <div class="kpi-grid">
        ${rd.analiseEleitoral.mandatosTotaisPorLista.map(m => `
          <div class="kpi" style="border-top-color:${m.cor};">
            <div class="val" style="color:${m.cor};">${m.mandatos} dep.</div>
            <div class="lbl"><strong>${m.sigla}</strong> — ${m.votos} votos</div>
          </div>
        `).join("")}
      </div>
      <h3>Desdobramento por Círculo Eleitoral (Círculos com Votos)</h3>
      <div class="table-scroll">
        <table>
          <thead>
            <tr><th>Círculo</th><th>Âmbito</th><th>Mandatos</th><th>Votos</th><th>Distribuição d'Hondt</th></tr>
          </thead>
          <tbody>
            ${rd.analiseEleitoral.detalhesCirculos.filter(c => c.totalVotos > 0).map(c => {
              const dist = Object.entries(c.mandatosPorLista)
                .filter(([, qtd]) => qtd > 0)
                .map(([lId, qtd]) => {
                  const cand = st.candidatos.find(x => String(x.id) === String(lId));
                  return `<strong>${cand ? cand.sigla : lId}</strong>: ${qtd}`;
                }).join(" • ") || "—";
              return `
                <tr>
                  <td><strong>${c.nome}</strong></td>
                  <td><span class="pill ${c.tipo === "Diáspora" ? "pill-dia" : "pill-nac"}">${c.tipo}</span></td>
                  <td>${c.mandatosEmDisputa}</td>
                  <td>${c.totalVotos}</td>
                  <td>${dist}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  } else if (regraEfetiva === "presidenciais") {
    html += `<div class="veredito-box"><strong>Veredito Presidencial (Código Eleitoral CV):</strong> ${rd.analiseEleitoral.resumo}</div>`;
  } else if (rd.analiseEleitoral.mandatosPorLista) {
    const distAut = Object.entries(rd.analiseEleitoral.mandatosPorLista)
      .filter(([, qtd]) => qtd > 0)
      .map(([lId, qtd]) => {
        const cand = st.candidatos.find(x => String(x.id) === String(lId));
        return `<strong>${cand ? cand.sigla : lId}</strong>: ${qtd} vereadores`;
      }).join(" • ");
    html += `<div class="veredito-box"><strong>Distribuição d'Hondt (9 Vereadores):</strong> ${distAut || "Sem mandatos"}</div>`;
  }

  resBox.innerHTML = html;
}
