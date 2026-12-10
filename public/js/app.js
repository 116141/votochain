/**
 * Orquestração de Eventos, Acessibilidade e Estado — VotoChain v2.0 (Frontend ES6)
 */

import { api } from "./api.js";
import { renderEstadoGlobal } from "./ui.js";
import { gerarEditalOficialPDF, exportarMapaCSV } from "./relatorios.js";

let fontScale = 1;
let perfilAtual = "eleitor";
let ultimoEstado = null;

// Hash SHA-256 das credenciais administrativas da CNE (utilizador: admin | senha: VotoChain2026)
const ADMIN_SESSION_KEY = "votochain_cne_admin_auth";
const ADMIN_USERS = ["admin", "cne", "dgape"];

async function sha256Text(txt) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}

function aplicarPerfil(perfil) {
  perfilAtual = perfil === "institucional" ? "institucional" : "eleitor";
  const mostrarInst = perfilAtual === "institucional";
  document.querySelectorAll('[data-role="institucional"]').forEach(el => {
    el.classList.toggle("hidden", !mostrarInst);
  });
  document.getElementById("btnAbrirLoginAdmin").classList.toggle("hidden", mostrarInst);
  document.getElementById("btnSairAdmin").classList.toggle("hidden", !mostrarInst);

  const ativa = document.querySelector(".tab-btn.active");
  if (!mostrarInst && ativa && ativa.dataset.role === "institucional") {
    abrirPortal("eleitor");
  }
}

function abrirModalAdmin() {
  document.getElementById("msgLoginAdmin").innerHTML = "";
  document.getElementById("adminPassInput").value = "";
  document.getElementById("modalLoginAdmin").classList.remove("hidden");
  document.getElementById("adminUserInput").focus();
}

function fecharModalAdmin() {
  document.getElementById("modalLoginAdmin").classList.add("hidden");
}

async function validarLoginAdmin() {
  const user = document.getElementById("adminUserInput").value.trim().toLowerCase();
  const pass = document.getElementById("adminPassInput").value.trim();
  const msg = document.getElementById("msgLoginAdmin");
  msg.innerHTML = "";

  const hashPass = await sha256Text(pass);
  // SHA-256 de "VotoChain2026" ou "cne2026"
  const hashEsperado1 = await sha256Text("VotoChain2026");
  const hashEsperado2 = await sha256Text("cne2026");

  if (ADMIN_USERS.includes(user) && (hashPass === hashEsperado1 || hashPass === hashEsperado2)) {
    sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
    fecharModalAdmin();
    aplicarPerfil("institucional");
    abrirPortal("cne");
  } else {
    msg.innerHTML = `<div class="msg-err">Credenciais institucionais inválidas.</div>`;
  }
}

function abrirPortal(nome) {
  document.querySelectorAll(".portal-section").forEach(sec => {
    sec.classList.toggle("hidden", sec.id !== `portal-${nome}`);
  });
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.portal === nome);
  });
}

async function carregarEstado() {
  try {
    const estado = await api.obterEstado();
    ultimoEstado = estado;
    renderEstadoGlobal(estado);
  } catch (err) {
    console.error("Erro ao sincronizar estado:", err);
  }
}

function abrirConfirmacaoVoto() {
  const credencial = document.getElementById("credencial-input").value.trim();
  const escolhido = document.querySelector('input[name="votoOpcao"]:checked');
  const msgEl = document.getElementById("msgEleitor");
  msgEl.innerHTML = "";

  if (!credencial || !escolhido) {
    msgEl.innerHTML = `<div class="msg-err">Indique a sua credencial e escolha uma opção no boletim.</div>`;
    return;
  }

  const labelEl = escolhido.closest(".ballot-option");
  const nomeOpcao = labelEl ? labelEl.querySelector("strong").textContent : `Opção #${escolhido.value}`;
  document.getElementById("confirmacaoResumoTxt").innerHTML = `Eleitor: <strong>${credencial}</strong> &bull; Escolha: <strong>${nomeOpcao}</strong>`;
  document.getElementById("confirmacaoVotoBox").classList.remove("hidden");
  document.getElementById("acoesVotarRow").classList.add("hidden");
  document.getElementById("btnConfirmarVoto").focus();
}

function cancelarConfirmacaoVoto() {
  document.getElementById("confirmacaoVotoBox").classList.add("hidden");
  document.getElementById("acoesVotarRow").classList.remove("hidden");
}

async function submeterVoto() {
  const credencial = document.getElementById("credencial-input").value.trim();
  const escolhido = document.querySelector('input[name="votoOpcao"]:checked');
  const msgEl = document.getElementById("msgEleitor");
  const recBox = document.getElementById("reciboEleitorBox");
  msgEl.innerHTML = "";

  if (!credencial || !escolhido) {
    msgEl.innerHTML = `<div class="msg-err">Indique a sua credencial e escolha uma opção no boletim.</div>`;
    return;
  }

  const btnConf = document.getElementById("btnConfirmarVoto");
  btnConf.disabled = true;
  try {
    const res = await api.votar(credencial, Number(escolhido.value));
    cancelarConfirmacaoVoto();
    msgEl.innerHTML = `<div class="msg-ok">Voto confirmado e registado com sucesso de forma secreta e segura!</div>`;
    recBox.classList.remove("hidden");
    recBox.innerHTML = `
      <strong>O Seu Recibo de Votação (guarde para confirmar — não revela em quem votou):</strong><br/>
      <strong>Círculo Eleitoral:</strong> ${res.circulo} (${res.tipoCirculo})<br/>
      <strong>Compromisso (keccak256):</strong> ${res.compromissoHash}<br/>
      <strong>NullifierHash (Anónimo):</strong> ${res.nullifierHash}<br/>
      <strong>Tx Hash (EVM):</strong> ${res.txHash}<br/>
      <strong>Gas Real Consumido:</strong> ${res.gasUsed.toLocaleString("pt-PT")} gas (${res.latenciaMs} ms • ${res.tamanhoBytes} bytes)<br/>
      <button type="button" class="btn btn-sm btn-outline mt-12" data-verify-hash="${res.compromissoHash}">Verificar o Meu Recibo</button>
    `;
    await carregarEstado();
  } catch (err) {
    cancelarConfirmacaoVoto();
    msgEl.innerHTML = `<div class="msg-err">Voto recusado: ${err.message}</div>`;
  } finally {
    btnConf.disabled = false;
  }
}

async function simularLote() {
  const msgEl = document.getElementById("msgEleitor");
  const btn = document.getElementById("btnSimularLote");
  btn.disabled = true;
  msgEl.innerHTML = `<div class="fw-bold">A simular votos cifrados nas 9 ilhas e 3 círculos da Diáspora...</div>`;
  try {
    const res = await api.simularLote();
    msgEl.innerHTML = `<div class="msg-ok">${res.submetidos} boletins cifrados submetidos via Mix-Net (média: ${res.gasMedio.toLocaleString("pt-PT")} gas/voto).</div>`;
    renderEstadoGlobal(res.estado);
  } catch (err) {
    msgEl.innerHTML = `<div class="msg-err">${err.message}</div>`;
  } finally {
    btn.disabled = false;
  }
}

async function verificarReciboE2E() {
  const hash = document.getElementById("inputVerificarHash").value.trim();
  const box = document.getElementById("resultadoVerificacaoE2E");
  box.innerHTML = "";
  try {
    const res = await api.verificarRecibo(hash);
    if (!res.encontrado) {
      box.innerHTML = `<div class="msg-err">${res.mensagem}</div>`;
      return;
    }
    box.innerHTML = `
      <div class="mono-box mono-box-success">
        <strong class="msg-ok">VALIDAÇÃO E2E CONFIRMADA (Recorded-as-Cast)</strong><br/>
        <strong>Posição na Urna:</strong> Boletim #${res.indice} • <strong>Círculo:</strong> ${res.circuloNome}<br/>
        <strong>Compromisso On-Chain:</strong> ${res.compromissoHash}<br/>
        <strong>Hash Recalculado (keccak256):</strong> ${res.hashRecalculado}<br/>
        <strong>Integridade Criptográfica:</strong> ${res.integridadeValida ? "ÍNTEGRO (100% coincidente)" : "ADULTERADO"}<br/>
        <em>${res.notaSigilo}</em>
      </div>
    `;
  } catch (err) {
    box.innerHTML = `<div class="msg-err">${err.message}</div>`;
  }
}

function bindEvents() {
  // Acessibilidade WCAG 2.1
  document.getElementById("btnFonteMenos").addEventListener("click", () => {
    fontScale = Math.max(0.85, Number((fontScale - 0.1).toFixed(2)));
    document.documentElement.style.setProperty("--font-scale", fontScale);
  });
  document.getElementById("btnFonteMais").addEventListener("click", () => {
    fontScale = Math.min(1.35, Number((fontScale + 0.1).toFixed(2)));
    document.documentElement.style.setProperty("--font-scale", fontScale);
  });
  document.getElementById("btnContraste").addEventListener("click", () => {
    document.body.classList.toggle("high-contrast");
  });

  // Autenticação institucional (Acesso CNE / Admin)
  document.getElementById("btnAbrirLoginAdmin").addEventListener("click", abrirModalAdmin);
  document.getElementById("btnFecharLoginAdmin").addEventListener("click", fecharModalAdmin);
  document.getElementById("btnConfirmarLoginAdmin").addEventListener("click", validarLoginAdmin);
  document.getElementById("adminPassInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") validarLoginAdmin();
  });
  document.getElementById("btnSairAdmin").addEventListener("click", () => {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    aplicarPerfil("eleitor");
  });

  // Troca de modalidade eleitoral (preserva estado independente das 3 eleições)
  document.getElementById("seletorTipoEleicao").addEventListener("change", async (e) => {
    try {
      const res = await api.selecionarEleicao(e.target.value);
      cancelarConfirmacaoVoto();
      document.getElementById("reciboEleitorBox").classList.add("hidden");
      ["msgEleitor", "msgCne", "msgApuramento", "msgDgape"].forEach(id => (document.getElementById(id).innerHTML = ""));
      renderEstadoGlobal(res.estado);
    } catch (err) {
      alert("Erro ao trocar eleição: " + err.message);
    }
  });

  // Navegação por abas
  document.querySelector(".tabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (btn && btn.dataset.portal) abrirPortal(btn.dataset.portal);
  });

  // Portal Eleitor
  const onChipClick = (e) => {
    const chip = e.target.closest(".chip");
    if (chip && chip.dataset.cred) {
      document.getElementById("credencial-input").value = chip.dataset.cred;
      cancelarConfirmacaoVoto();
    }
  };
  document.getElementById("chipsCredenciais").addEventListener("click", onChipClick);
  const chipsPrinc = document.getElementById("chipsCredenciaisPrincipais");
  if (chipsPrinc) chipsPrinc.addEventListener("click", onChipClick);
  document.getElementById("btnVotar").addEventListener("click", abrirConfirmacaoVoto);
  document.getElementById("btnConfirmarVoto").addEventListener("click", submeterVoto);
  document.getElementById("btnCancelarVoto").addEventListener("click", cancelarConfirmacaoVoto);
  document.getElementById("btnSimularLote").addEventListener("click", simularLote);
  document.getElementById("reciboEleitorBox").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-verify-hash]");
    if (btn) {
      document.getElementById("inputVerificarHash").value = btn.dataset.verifyHash;
      abrirPortal("auditoria");
      verificarReciboE2E();
      const cardVer = document.getElementById("cardVerificarRecibo");
      if (cardVer) cardVer.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Portal DGAPE
  document.getElementById("btnRegistarDGAPE").addEventListener("click", async () => {
    const cred = document.getElementById("novaCredInput").value.trim();
    const circId = Number(document.getElementById("novoCirculoSelect").value);
    const msg = document.getElementById("msgDgape");
    msg.innerHTML = "";
    try {
      const res = await api.registarDGAPE(cred, circId);
      msg.innerHTML = `<div class="msg-ok">Credencial registada pela conta DGAPE (${res.gasUsed.toLocaleString("pt-PT")} gas).</div>`;
      document.getElementById("novaCredInput").value = "";
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">Bloqueado pela EVM: ${err.message}</div>`;
    }
  });

  document.getElementById("btnModeloCsvDGAPE").addEventListener("click", () => {
    const csvModelo = [
      "credencial,circuloId",
      "CV-SS-101,6",
      "CV-SS-102,6",
      "CV-SV-101,2",
      "CV-SL-101,4",
      "CV-FG-101,9",
      "CV-EUR-101,12",
      "CV-AME-101,13"
    ].join("\r\n");
    const blob = new Blob(["\uFEFF" + csvModelo], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo_caderno_dgape.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("btnImportarCsvDGAPE").addEventListener("click", async () => {
    const input = document.getElementById("arquivoCsvDGAPE");
    const msg = document.getElementById("msgImportarDgape");
    msg.innerHTML = "";
    const file = input.files && input.files[0];
    if (!file) {
      msg.innerHTML = `<div class="msg-err">Selecione primeiro um ficheiro CSV (.csv ou .txt).</div>`;
      return;
    }
    try {
      const texto = await file.text();
      const linhas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const registos = [];
      for (const linha of linhas) {
        if (/^credencial[,;]/i.test(linha)) continue;
        const partes = linha.split(/[,;]/).map(p => p.trim());
        if (partes[0]) {
          registos.push({ credencial: partes[0], circuloId: Number(partes[1]) || 6 });
        }
      }
      const res = await api.importarLoteDGAPE(registos);
      msg.innerHTML = `<div class="msg-ok">Lote importado (RF03): ${res.importados} eleitores registados (${res.ignorados} ignorados • ${res.gasUsed.toLocaleString("pt-PT")} gas).</div>`;
      input.value = "";
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  // Registo de novas eleições e associação de partidos/candidatos (CNE)
  document.getElementById("btnCriarEleicao").addEventListener("click", async () => {
    const nome = document.getElementById("novaEleicaoNome").value.trim();
    const tipoRegra = document.getElementById("novaEleicaoTipo").value;
    const msg = document.getElementById("msgCriarEleicao");
    msg.innerHTML = "";
    try {
      const res = await api.criarEleicao(nome, tipoRegra);
      document.getElementById("novaEleicaoNome").value = "";
      msg.innerHTML = `<div class="msg-ok">Eleição criada no estado Criada! Associe agora os partidos/candidatos ao lado.</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  document.getElementById("btnAddCandidato").addEventListener("click", async () => {
    const partido = document.getElementById("selPartidoCandidato").value;
    const nomeCand = document.getElementById("inputNomeCandidato").value.trim();
    const msg = document.getElementById("msgCandidatoCNE");
    msg.innerHTML = "";
    try {
      const res = await api.adicionarCandidato(partido, nomeCand, "");
      document.getElementById("inputNomeCandidato").value = "";
      msg.innerHTML = `<div class="msg-ok">Candidatura associada à eleição!</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  document.getElementById("btnSortearBoletim").addEventListener("click", async () => {
    const msg = document.getElementById("msgCandidatoCNE");
    msg.innerHTML = "";
    try {
      const res = await api.sortearBoletim();
      msg.innerHTML = `<div class="msg-ok">Ordem do boletim sorteada aleatoriamente (CNE / Tribunal Constitucional)!</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  document.getElementById("btnSelarBoletim").addEventListener("click", async () => {
    const msg = document.getElementById("msgCandidatoCNE");
    msg.innerHTML = "";
    try {
      const res = await api.selarBoletim();
      msg.innerHTML = `<div class="msg-ok">Boletim selado on-chain (${res.gasUsed.toLocaleString("pt-PT")} gas) — Estado: Configurada (pronta a abrir)!</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  // Portal CNE (delegação de ações)
  document.getElementById("portal-cne").addEventListener("click", async (e) => {
    const btnAcao = e.target.closest("[data-cne-acao]");
    if (btnAcao) {
      const msg = document.getElementById("msgCne");
      msg.innerHTML = "";
      try {
        const res = await api.acaoCNE(btnAcao.dataset.cneAcao);
        msg.innerHTML = `<div class="msg-ok">Ação '${btnAcao.dataset.cneAcao}' confirmada na EVM (${res.gasUsed.toLocaleString("pt-PT")} gas).</div>`;
        renderEstadoGlobal(res.estado);
      } catch (err) {
        msg.innerHTML = `<div class="msg-err">Erro CNE: ${err.message}</div>`;
      }
      return;
    }

    const btnGuardiao = e.target.closest("[data-guardiao-id]");
    if (btnGuardiao) {
      const msg = document.getElementById("msgApuramento");
      msg.innerHTML = "";
      try {
        const res = await api.aprovarGuardiao(Number(btnGuardiao.dataset.guardiaoId));
        msg.innerHTML = `<div class="msg-ok">Fragmento Shamir #${btnGuardiao.dataset.guardiaoId} submetido on-chain (${res.gasUsed.toLocaleString("pt-PT")} gas).</div>`;
        renderEstadoGlobal(res.estado);
      } catch (err) {
        msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
      }
    }
  });

  document.getElementById("btnReiniciarEleicao").addEventListener("click", async () => {
    const msg = document.getElementById("msgCne");
    msg.innerHTML = "";
    try {
      const tipo = document.getElementById("seletorTipoEleicao").value;
      const res = await api.reiniciarEleicao(tipo);
      msg.innerHTML = `<div class="msg-ok">Eleição reiniciada com sucesso para o estado Configurada (pronta a abrir).</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  document.getElementById("btnResetTotalBD").addEventListener("click", async () => {
    if (!confirm("Tem a certeza que pretende limpar TODA a base de dados? Todos os votos, ocorrências e eleições criadas serão apagados em todos os dispositivos.")) {
      return;
    }
    const msg = document.getElementById("msgCne");
    msg.innerHTML = "";
    try {
      const res = await api.resetTotalBD();
      document.getElementById("reciboEleitorBox").classList.add("hidden");
      msg.innerHTML = `<div class="msg-ok">Base de dados limpa (Reset Total concluído e sincronizado na cloud)! Todas as eleições voltaram ao estado inicial.</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  document.getElementById("btnApurarFinal").addEventListener("click", async () => {
    const msg = document.getElementById("msgApuramento");
    msg.innerHTML = "";
    try {
      const res = await api.apurarFinal();
      msg.innerHTML = `<div class="msg-ok">Chave AES-256 reconstruída por Lagrange, urna decifrada e resultados publicados na EVM (${res.gasUsed.toLocaleString("pt-PT")} gas)!</div>`;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });

  // Portal Auditoria E2E
  document.getElementById("btnVerificarE2E").addEventListener("click", verificarReciboE2E);
  document.getElementById("btnDescarregarAta").addEventListener("click", () => api.descarregarAta());
  document.getElementById("btnEditalPDF").addEventListener("click", async () => {
    const st = ultimoEstado || (await api.obterEstado());
    gerarEditalOficialPDF(st);
  });
  document.getElementById("btnExportarCSV").addEventListener("click", async () => {
    const st = ultimoEstado || (await api.obterEstado());
    exportarMapaCSV(st);
  });
  document.getElementById("btnRegistarOcorrencia").addEventListener("click", async () => {
    const autor = document.getElementById("ocorrenciaAutor").value.trim();
    const tipo = document.getElementById("ocorrenciaTipo").value;
    const desc = document.getElementById("ocorrenciaDesc").value.trim();
    const msg = document.getElementById("msgOcorrencia");
    msg.innerHTML = "";
    try {
      const res = await api.registarOcorrencia(autor, tipo, desc);
      document.getElementById("ocorrenciaDesc").value = "";
      msg.innerHTML = `<div class="msg-ok">Ocorrência registada na Ata Oficial e incluída no Edital!</div>`;
      ultimoEstado = res.estado;
      renderEstadoGlobal(res.estado);
    } catch (err) {
      msg.innerHTML = `<div class="msg-err">${err.message}</div>`;
    }
  });
}

bindEvents();
const autenticado = sessionStorage.getItem(ADMIN_SESSION_KEY) === "1";
aplicarPerfil(autenticado ? "institucional" : "eleitor");
if (!autenticado && new URLSearchParams(window.location.search).get("admin") === "1") {
  abrirModalAdmin();
}
carregarEstado();
setInterval(() => {
  if (!document.hidden) carregarEstado();
}, 3000);
