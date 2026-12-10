/**
 * Rotas REST da API VotoChain (/api/*)
 */

const blockchain = require("../services/blockchain.service");

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => (data += chunk));
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function handleApiRoute(req, res, urlObj) {
  const pathname = urlObj.pathname;

  try {
    if (req.method === "GET" && pathname === "/api/estado") {
      return sendJson(res, 200, await blockchain.obterEstadoCompleto());
    }

    if (req.method === "POST" && pathname === "/api/eleicao/selecionar") {
      const { tipo } = await readJsonBody(req);
      const estado = await blockchain.selecionarEleicao(tipo || "legislativas");
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "POST" && pathname === "/api/eleicao/reiniciar") {
      const { tipo } = await readJsonBody(req);
      const estado = await blockchain.reiniciarEleicaoAtual(tipo);
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "POST" && pathname === "/api/admin/reset-total") {
      const estado = await blockchain.resetTotalBD();
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "POST" && pathname === "/api/eleicao/criar") {
      const body = await readJsonBody(req);
      const estado = await blockchain.criarNovaEleicao(body);
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "POST" && pathname === "/api/eleicao/candidato") {
      const body = await readJsonBody(req);
      const estado = await blockchain.adicionarCandidatoEleicao(body);
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "POST" && pathname === "/api/eleicao/sortear") {
      const estado = await blockchain.sortearOrdemBoletim();
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "POST" && pathname === "/api/eleicao/selar") {
      const resSel = await blockchain.selarConfiguracaoBoletim();
      return sendJson(res, 200, { ok: true, ...resSel });
    }

    if (req.method === "POST" && pathname === "/api/votar") {
      const { credencial, candidatoId } = await readJsonBody(req);
      if (!credencial || !candidatoId) {
        return sendJson(res, 400, { erro: "Credencial e opção de voto são obrigatórias." });
      }
      const recibo = await blockchain.submeterVoto(credencial, candidatoId);
      return sendJson(res, 200, { ok: true, ...recibo });
    }

    if (req.method === "POST" && pathname === "/api/demo/simular-lote") {
      const resumo = await blockchain.simularLoteNacional();
      return sendJson(res, 200, { ok: true, ...resumo, estado: await blockchain.obterEstadoCompleto() });
    }

    if (req.method === "POST" && pathname === "/api/dgape/registar") {
      const { credencial, circuloId } = await readJsonBody(req);
      if (!credencial) return sendJson(res, 400, { erro: "Código de credencial obrigatório." });
      const resReg = await blockchain.registarEleitorDGAPE(credencial, circuloId);
      return sendJson(res, 200, { ok: true, ...resReg, estado: await blockchain.obterEstadoCompleto() });
    }

    if (req.method === "POST" && pathname === "/api/dgape/importar-lote") {
      const { registos } = await readJsonBody(req);
      const resImp = await blockchain.importarLoteDGAPE(registos);
      return sendJson(res, 200, { ok: true, ...resImp, estado: await blockchain.obterEstadoCompleto() });
    }

    if (req.method === "POST" && pathname === "/api/admin/acao") {
      const { acao } = await readJsonBody(req);
      const resAcao = await blockchain.executarAcaoCNE(acao);
      return sendJson(res, 200, { ok: true, ...resAcao, estado: await blockchain.obterEstadoCompleto() });
    }

    if (req.method === "POST" && pathname === "/api/guardiao/aprovar") {
      const { guardiaoId } = await readJsonBody(req);
      const resG = await blockchain.aprovarGuardiao(guardiaoId);
      return sendJson(res, 200, { ok: true, ...resG, estado: await blockchain.obterEstadoCompleto() });
    }

    if (req.method === "POST" && pathname === "/api/admin/apurar") {
      const resAp = await blockchain.executarApuramentoFinal();
      return sendJson(res, 200, { ok: true, ...resAp, estado: await blockchain.obterEstadoCompleto() });
    }

    if (req.method === "POST" && pathname === "/api/auditoria/ocorrencia") {
      const body = await readJsonBody(req);
      const estado = await blockchain.registarOcorrencia(body);
      return sendJson(res, 200, { ok: true, estado });
    }

    if (req.method === "GET" && pathname === "/api/auditoria/verificar") {
      const hash = urlObj.searchParams.get("hash");
      const resVer = await blockchain.verificarReciboE2E(hash);
      return sendJson(res, 200, resVer);
    }

    if (req.method === "GET" && pathname === "/api/auditoria/ata") {
      const estado = await blockchain.obterEstadoCompleto();
      const ata = {
        cabecalho: "ATA ELEITORAL DIGITAL AUDITÁVEL — PROTÓTIPO ACADÉMICO VOTOCHAIN (UNI-CV / FCT)",
        avisoLegal: "Documento gerado exclusivamente com dados fictícios para validação científica de TFC.",
        geradoEm: new Date().toISOString(),
        contratoEVM: estado.contrato,
        eleicao: { id: estado.electionId, tipo: estado.tipoEleicao, titulo: estado.tituloEleicao, estado: estado.estado },
        separacaoInstitucional: estado.contas,
        totais: { eleitoresRegistadosDGAPE: estado.totalEleitores, boletinsCifradosOnChain: estado.totalBoletins },
        mixNet: estado.mixNet,
        comiteGuardioesShamir: estado.guardioes,
        resultadosApurados: estado.resultadoDetalhado,
        hashEvidenciaOnChain: estado.hashEvidenciaApuramento,
        livroOcorrenciasProtestos: estado.ocorrencias || [],
        boletinsAuditaveis: estado.boletins
      };
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="Ata_Eleitoral_VotoChain_${estado.tipoEleicao}.json"`
      });
      return res.end(JSON.stringify(ata, null, 2));
    }

    return false;
  } catch (err) {
    const msg = err?.reason || err?.shortMessage || err?.message || "Erro na EVM";
    sendJson(res, 400, { erro: msg });
    return true;
  }
}

module.exports = { handleApiRoute };
