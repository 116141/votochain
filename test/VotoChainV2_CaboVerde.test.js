const { expect } = require("chai");
const { ethers } = require("hardhat");
const crypto = require("crypto");

const { CIRCULOS_CABO_VERDE } = require("../src/config/caboverde.config");
const { calcularDHondt, calcularResultadoPresidencial } = require("../src/services/dhondt.service");
const {
  shamirSplit,
  shamirCombine,
  cifrarBoletimAES,
  decifrarBoletimAES
} = require("../src/services/crypto.service");
const { executarEmbaralhamentoMixNet } = require("../src/services/mixnet.service");

describe("VotoChain v2.0 — Testes Cabo Verde (5 Camadas, Shamir 2-de-3, Mix-Net e d'Hondt)", function () {
  it("Deve validar os 13 círculos eleitorais de Cabo Verde totalizando 72 deputados (66 nacionais + 6 diáspora)", function () {
    expect(CIRCULOS_CABO_VERDE.length).to.equal(13);
    const nacionais = CIRCULOS_CABO_VERDE.filter(c => c.tipo === "Nacional").reduce((a, b) => a + b.mandatos, 0);
    const diaspora = CIRCULOS_CABO_VERDE.filter(c => c.tipo === "Diáspora").reduce((a, b) => a + b.mandatos, 0);
    expect(nacionais).to.equal(66);
    expect(diaspora).to.equal(6);
    expect(nacionais + diaspora).to.equal(72);
  });

  it("Deve reconstruir a chave AES-256 via Shamir 2-de-3 em GF(256) com qualquer par de guardiões", function () {
    const segredo = crypto.randomBytes(32);
    const shares = shamirSplit(segredo, 3, 2);
    expect(shares.length).to.equal(3);

    // Qualquer combinação de 2 fragmentos deve reconstruir exatamente o segredo
    expect(shamirCombine([shares[0], shares[1]]).equals(segredo)).to.equal(true);
    expect(shamirCombine([shares[0], shares[2]]).equals(segredo)).to.equal(true);
    expect(shamirCombine([shares[1], shares[2]]).equals(segredo)).to.equal(true);

    // 1 único fragmento deve falhar
    expect(() => shamirCombine([shares[0]])).to.throw();
  });

  it("Deve aplicar separação CNE vs DGAPE e exigir quórum 2-de-3 de guardiões on-chain antes da publicação", async function () {
    const [cne, dgape, relay, g1, g2, g3, intruso] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("VotoChainCore", cne);
    const contrato = await Factory.deploy(202699, "Legislativas Experimentais CV");
    await contrato.waitForDeployment();

    await contrato.connect(cne).definirDGAPE(dgape.address);
    await contrato.connect(cne).configurarGuardioes([g1.address, g2.address, g3.address], 2);
    await contrato.connect(cne).configurarCandidatos(["Lista 1", "Lista 2"], ["Lema 1", "Lema 2"]);

    // Intruso não pode registar eleitores
    const credHash = ethers.keccak256(ethers.toUtf8Bytes("CRED_CV-SS-001"));
    const nullHash = ethers.keccak256(ethers.toUtf8Bytes("NULL_CV-SS-001"));
    await expect(
      contrato.connect(intruso).registarCredencialComCirculo(credHash, 1)
    ).to.be.revertedWith("Apenas DGAPE ou CNE autorizada pode registar eleitores.");

    // DGAPE regista eleitor no círculo 1 (Santiago Sul)
    await contrato.connect(dgape).registarCredencialComCirculo(credHash, 1);
    expect(await contrato.circuloDaCredencial(credHash)).to.equal(1);

    await contrato.connect(cne).abrirEleicao();

    // Voto cifrado via AES-256-GCM com chave fragmentada em Shamir 2-de-3
    const chave = crypto.randomBytes(32);
    const shares = shamirSplit(chave, 3, 2);
    const boletim = cifrarBoletimAES(1, 1, chave);
    const comp = ethers.keccak256(boletim);

    await contrato.connect(relay).submeterBoletim(credHash, nullHash, boletim, comp);
    expect(await contrato.obterCirculoDoBoletim(0)).to.equal(1);

    await contrato.connect(cne).encerrarEleicao();
    await contrato.connect(cne).iniciarApuramento();

    // Mix-Net 3 relays
    const [, cHash, bCif] = await contrato.obterBoletim(0);
    const mixRes = executarEmbaralhamentoMixNet([{ compromissoHash: cHash, boletimCifrado: bCif, circuloId: 1 }]);
    expect(mixRes.integridadeGlobal).to.equal(true);
    await contrato.connect(cne).registarProvaMixNet(mixRes.hashProvaMixNet);

    // Tentar publicar com apenas 1 guardião -> DEVE FALHAR
    await contrato.connect(g1).aprovarDecifragem(shares[0].hash);
    const hashEv = ethers.keccak256(ethers.toUtf8Bytes("EVIDENCIA_TESTE"));
    await expect(
      contrato.connect(cne).publicarResultados([1, 0], hashEv)
    ).to.be.revertedWith("Quorum de guardioes (t-de-n) ainda nao atingido para decifragem.");

    // 2.º guardião aprova -> quórum 2-de-3 atingido -> decifragem e publicação com sucesso
    await contrato.connect(g2).aprovarDecifragem(shares[1].hash);
    const chaveRec = shamirCombine([shares[0], shares[1]]);
    const dec = decifrarBoletimAES(mixRes.boletinsEmbaralhados[0].boletimCifrado, chaveRec);
    expect(dec.candidatoId).to.equal(1);

    await contrato.connect(cne).publicarResultados([1, 0], hashEv);
    expect(await contrato.estadoAtual()).to.equal(6); // ResultadosPublicados
  });

  it("Deve calcular corretamente o Método de d'Hondt (excluindo votos em branco) e a Maioria Absoluta Presidencial", function () {
    const listas = [
      { id: 1, sigla: "L-ATL", nome: "Lista 1", votos: 100 },
      { id: 2, sigla: "L-ARC", nome: "Lista 2", votos: 60 },
      { id: 3, sigla: "L-FUT", nome: "Lista 3", votos: 30 },
      { id: 4, sigla: "BRANCO", nome: "Branco", votos: 20 }
    ];
    // 5 mandatos (ex. Círculo do Fogo): quocientes = 100(L1), 60(L2), 50(L1), 33.3(L1), 30(L2 ou L3)
    const dh = calcularDHondt(listas, 5);
    expect(dh.mandatosPorLista[1]).to.equal(3);
    expect(dh.mandatosPorLista[4]).to.equal(0); // Brancos não recebem mandatos
    const totalMandatos = dh.mandatosPorLista[1] + dh.mandatosPorLista[2] + dh.mandatosPorLista[3];
    expect(totalMandatos).to.equal(5);

    const pres1 = calcularResultadoPresidencial([
      { id: 1, sigla: "C1", nome: "C1", votos: 55 },
      { id: 2, sigla: "C2", nome: "C2", votos: 45 }
    ]);
    expect(pres1.eleitoPrimeiraVolta).to.equal(true);

    const pres2 = calcularResultadoPresidencial([
      { id: 1, sigla: "C1", nome: "C1", votos: 45 },
      { id: 2, sigla: "C2", nome: "C2", votos: 35 },
      { id: 3, sigla: "C3", nome: "C3", votos: 20 }
    ]);
    expect(pres2.eleitoPrimeiraVolta).to.equal(false);
    expect(pres2.segundaVolta.length).to.equal(2);
  });
});
