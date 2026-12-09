const { expect } = require("chai");
const { ethers } = require("hardhat");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

/**
 * Helper: Cifragem real AES-256-GCM de um boletim de voto (off-chain)
 * com aleatoriedade (IV + salt) para evitar ataques de dicionário por baixa entropia.
 */
function cifrarBoletim(candidatoId, chaveEleicao) {
  const iv = crypto.randomBytes(12);
  const salt = crypto.randomBytes(16).toString("hex");
  const plaintext = JSON.stringify({ candidatoId, salt });
  const cipher = crypto.createCipheriv("aes-256-gcm", chaveEleicao, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Formato: [12 bytes IV][16 bytes authTag][ciphertext]
  return Buffer.concat([iv, tag, encrypted]);
}

function decifrarBoletim(bufferBytes, chaveEleicao) {
  const buf = Buffer.from(bufferBytes.replace(/^0x/, ""), "hex");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", chaveEleicao, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

function gerarCredencialENullifier(eleitorSeed, electionId) {
  const credencialHash = ethers.keccak256(ethers.toUtf8Bytes(`CRED_${eleitorSeed}`));
  const nullifierHash = ethers.keccak256(ethers.toUtf8Bytes(`NULLIFIER_${eleitorSeed}_ELECTION_${electionId}`));
  return { credencialHash, nullifierHash };
}

function percentil(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

describe("VotoChain — Plano Oficial de Testes CT01 a CT15 (Hardhat EVM)", function () {
  this.timeout(120000);

  const ELECTION_ID = 202601;
  const CHAVE_ELEICAO = crypto.randomBytes(32); // Chave simétrica experimental (em produção: partilha de limiar)
  const NOMES = ["Lista A", "Lista B", "Lista C", "Lista D"];
  const CIRCULOS = ["Santiago (Praia)", "São Vicente (Mindelo)", "Sal (Espargos)", "Fogo (São Filipe)"];

  let admin, relay, intruso, signers;
  let votoChain;
  const metricas = {
    ambiente: {
      solidity: "0.8.20",
      evmTarget: "paris",
      nodeVersion: process.version,
      dataExecucao: new Date().toISOString()
    },
    gas: {},
    latenciaMs: {},
    testes: {}
  };

  beforeEach(async function () {
    signers = await ethers.getSigners();
    admin = signers[0];
    relay = signers[1];
    intruso = signers[2];

    const Factory = await ethers.getContractFactory("VotoChainCore");
    votoChain = await Factory.deploy(ELECTION_ID, "Eleição Experimental VotoChain CV");
    await votoChain.waitForDeployment();
    const depTx = votoChain.deploymentTransaction();
    const depRec = await depTx.wait();
    metricas.gas.deploy = Number(depRec.gasUsed);
  });

  after(function () {
    metricas.memoriaMB = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2));
    const outPath = path.join(__dirname, "..", "resultados_CT01_CT15.json");
    fs.writeFileSync(outPath, JSON.stringify(metricas, null, 2), "utf8");
    console.log(`\n  [LOG] Resultados completos salvos em: ${outPath}`);
  });

  it("CT01: Criar e configurar eleição experimental", async function () {
    const tx = await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const rec = await tx.wait();
    metricas.gas.configurarCandidatos = Number(rec.gasUsed);
    expect(await votoChain.totalCandidatos()).to.equal(4);
    expect(await votoChain.estadoAtual()).to.equal(1); // Configurada
    metricas.testes.CT01 = "Passou";
  });

  it("CT02: Autenticar e registar eleitor elegível", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash } = gerarCredencialENullifier("ELEITOR_01", ELECTION_ID);
    const tx = await votoChain.registarCredencial(credencialHash);
    const rec = await tx.wait();
    metricas.gas.registarCredencialIndividual = Number(rec.gasUsed);
    expect(await votoChain.credenciaisElegiveis(credencialHash)).to.equal(true);
    metricas.testes.CT02 = "Passou";
  });

  it("CT03: Recusar eleitor não elegível", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    await votoChain.abrirEleicao();
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("NAO_ELEGIVEL", ELECTION_ID);
    const boletim = cifrarBoletim(1, CHAVE_ELEICAO);
    const comp = ethers.keccak256(boletim);
    await expect(
      votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, boletim, comp)
    ).to.be.revertedWith("Credencial nao elegivel no caderno eleitoral.");
    metricas.testes.CT03 = "Passou";
  });

  it("CT04: Submeter voto válido (cifrado AES-256-GCM + compromisso keccak256 via relay)", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("ELEITOR_04", ELECTION_ID);
    await votoChain.registarCredencial(credencialHash);
    const txAbrir = await votoChain.abrirEleicao();
    metricas.gas.abrirEleicao = Number((await txAbrir.wait()).gasUsed);

    const boletim = cifrarBoletim(2, CHAVE_ELEICAO);
    const comp = ethers.keccak256(boletim);
    const tx = await votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, boletim, comp);
    const rec = await tx.wait();
    metricas.gas.submeterBoletimUnico = Number(rec.gasUsed);
    expect(await votoChain.totalBoletinsRegistados()).to.equal(1);
    metricas.testes.CT04 = "Passou";
  });

  it("CT05: Rejeitar segundo voto indevido (mesma credencial anónima, mesmo usando carteira diferente)", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("ELEITOR_05", ELECTION_ID);
    await votoChain.registarCredencial(credencialHash);
    await votoChain.abrirEleicao();

    const b1 = cifrarBoletim(1, CHAVE_ELEICAO);
    await votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, b1, ethers.keccak256(b1));

    // Mesmo tentando submeter de OUTRA carteira (intruso), a unicidade por nullifierHash bloqueia!
    const b2 = cifrarBoletim(3, CHAVE_ELEICAO);
    await expect(
      votoChain.connect(intruso).submeterBoletim(credencialHash, nullifierHash, b2, ethers.keccak256(b2))
    ).to.be.revertedWith("Voto duplicado rejeitado: credencial ja utilizada.");
    metricas.testes.CT05 = "Passou";
  });

  it("CT06: Rejeitar voto antes da abertura da eleição", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("ELEITOR_06", ELECTION_ID);
    await votoChain.registarCredencial(credencialHash);
    const b = cifrarBoletim(1, CHAVE_ELEICAO);
    await expect(
      votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, b, ethers.keccak256(b))
    ).to.be.revertedWith("Operacao nao permitida no estado atual da eleicao.");
    metricas.testes.CT06 = "Passou";
  });

  it("CT07: Rejeitar voto após o encerramento da eleição", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("ELEITOR_07", ELECTION_ID);
    await votoChain.registarCredencial(credencialHash);
    await votoChain.abrirEleicao();
    const txEnc = await votoChain.encerrarEleicao();
    metricas.gas.encerrarEleicao = Number((await txEnc.wait()).gasUsed);

    const b = cifrarBoletim(1, CHAVE_ELEICAO);
    await expect(
      votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, b, ethers.keccak256(b))
    ).to.be.revertedWith("Operacao nao permitida no estado atual da eleicao.");
    metricas.testes.CT07 = "Passou";
  });

  it("CT08: Rejeitar boletim inválido (vazio ou compromisso inconsistente)", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("ELEITOR_08", ELECTION_ID);
    await votoChain.registarCredencial(credencialHash);
    await votoChain.abrirEleicao();

    // Boletim vazio
    await expect(
      votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, "0x", ethers.keccak256("0x"))
    ).to.be.revertedWith("Boletim cifrado invalido ou vazio.");

    // Compromisso adulterado (não corresponde ao ciphertext)
    const b = cifrarBoletim(1, CHAVE_ELEICAO);
    const hashErrado = ethers.keccak256(ethers.toUtf8Bytes("adulterado"));
    await expect(
      votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, b, hashErrado)
    ).to.be.revertedWith("Falha de integridade: hash nao corresponde ao boletim cifrado.");
    metricas.testes.CT08 = "Passou";
  });

  it("CT09: Rejeitar pedido de apuramento antecipado (com eleição ainda aberta)", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    await votoChain.abrirEleicao();
    await expect(votoChain.iniciarApuramento()).to.be.revertedWith(
      "Operacao nao permitida no estado atual da eleicao."
    );
    metricas.testes.CT09 = "Passou";
  });

  it("CT10 & CT11: Executar apuramento autorizado (decifragem off-chain + reconciliação) e verificar integridade", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const escolhas = [1, 1, 2, 3, 4, 1, 2, 4, 2, 1]; // 4x A, 3x B, 1x C, 2x D
    const creds = [];
    for (let i = 0; i < escolhas.length; i++) {
      creds.push(gerarCredencialENullifier(`E_APUR_${i}`, ELECTION_ID));
    }
    await votoChain.registarCredenciaisEmLote(creds.map(c => c.credencialHash));
    await votoChain.abrirEleicao();

    const compromissosEnviados = [];
    for (let i = 0; i < escolhas.length; i++) {
      const b = cifrarBoletim(escolhas[i], CHAVE_ELEICAO);
      const h = ethers.keccak256(b);
      compromissosEnviados.push(h);
      await votoChain.connect(relay).submeterBoletim(creds[i].credencialHash, creds[i].nullifierHash, b, h);
    }

    await votoChain.encerrarEleicao();
    await votoChain.iniciarApuramento();

    // Auditoria independente (CT11) + decifragem off-chain autorizada (CT10)
    const tApur0 = performance.now();
    const total = Number(await votoChain.totalBoletinsRegistados());
    expect(total).to.equal(escolhas.length);
    const contagens = [0, 0, 0, 0];
    for (let i = 0; i < total; i++) {
      const [, compHash, boletimCifrado] = await votoChain.obterBoletim(i);
      // Verifica recorded-as-cast (integridade do boletim registado)
      expect(ethers.keccak256(boletimCifrado)).to.equal(compHash);
      expect(compHash).to.equal(compromissosEnviados[i]);
      // Decifra boletim
      const dec = decifrarBoletim(boletimCifrado, CHAVE_ELEICAO);
      contagens[dec.candidatoId - 1]++;
    }
    const hashEvidencia = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify({ contagens, total })));
    const txPub = await votoChain.publicarResultados(contagens, hashEvidencia);
    const recPub = await txPub.wait();
    const tApurMs = performance.now() - tApur0;

    metricas.gas.publicarResultados = Number(recPub.gasUsed);
    metricas.latenciaMs.apuramento10Boletins = Number(tApurMs.toFixed(2));
    expect((await votoChain.candidatos(1)).totalVotos).to.equal(4);
    expect((await votoChain.candidatos(2)).totalVotos).to.equal(3);
    expect((await votoChain.candidatos(3)).totalVotos).to.equal(1);
    expect((await votoChain.candidatos(4)).totalVotos).to.equal(2);
    metricas.testes.CT10 = "Passou";
    metricas.testes.CT11 = "Passou";
  });

  it("CT12: Rejeitar operação administrativa não autorizada", async function () {
    await expect(
      votoChain.connect(intruso).configurarCandidatos(NOMES, CIRCULOS)
    ).to.be.revertedWith("Apenas administrador autorizado pode executar.");
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    await expect(
      votoChain.connect(intruso).abrirEleicao()
    ).to.be.revertedWith("Apenas administrador autorizado pode executar.");
    metricas.testes.CT12 = "Passou";
  });

  it("CT13: Simular suspensão controlada perante falha/incidente (Pausar e Retomar)", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const { credencialHash, nullifierHash } = gerarCredencialENullifier("ELEITOR_13", ELECTION_ID);
    await votoChain.registarCredencial(credencialHash);
    await votoChain.abrirEleicao();

    // Pausa perante incidente
    await votoChain.pausarEleicao();
    expect(await votoChain.estadoAtual()).to.equal(3); // Pausada
    const b = cifrarBoletim(1, CHAVE_ELEICAO);
    await expect(
      votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, b, ethers.keccak256(b))
    ).to.be.revertedWith("Operacao nao permitida no estado atual da eleicao.");

    // Retoma controlada e submissão bem-sucedida
    await votoChain.retomarEleicao();
    await votoChain.connect(relay).submeterBoletim(credencialHash, nullifierHash, b, ethers.keccak256(b));
    expect(await votoChain.totalBoletinsRegistados()).to.equal(1);
    metricas.testes.CT13 = "Passou";
  });

  it("CT14: Ensaio de carga (registo em lote 100 eleitores + 100 submissões com estatísticas de latência e gas)", async function () {
    await votoChain.configurarCandidatos(NOMES, CIRCULOS);
    const N = 100;
    const creds = [];
    for (let i = 0; i < N; i++) {
      creds.push(gerarCredencialENullifier(`LOAD_${i}`, ELECTION_ID));
    }

    const txLote = await votoChain.registarCredenciaisEmLote(creds.map(c => c.credencialHash));
    const recLote = await txLote.wait();
    metricas.gas.registoLote100Total = Number(recLote.gasUsed);
    metricas.gas.registoLote100PorEleitor = Math.round(Number(recLote.gasUsed) / N);

    await votoChain.abrirEleicao();

    const latencias = [];
    const gases = [];
    const tTotal0 = performance.now();

    for (let i = 0; i < N; i++) {
      const t0 = performance.now();
      const b = cifrarBoletim((i % 4) + 1, CHAVE_ELEICAO);
      const h = ethers.keccak256(b);
      const tx = await votoChain.connect(relay).submeterBoletim(creds[i].credencialHash, creds[i].nullifierHash, b, h);
      const rec = await tx.wait();
      latencias.push(performance.now() - t0);
      gases.push(Number(rec.gasUsed));
    }
    const duracaoSeg = (performance.now() - tTotal0) / 1000;

    const avgGas = Math.round(gases.reduce((a, b) => a + b, 0) / gases.length);
    const avgLat = latencias.reduce((a, b) => a + b, 0) / latencias.length;

    metricas.gas.submeter100Min = Math.min(...gases);
    metricas.gas.submeter100Max = Math.max(...gases);
    metricas.gas.submeter100Media = avgGas;

    metricas.latenciaMs.submeter100Min = Number(Math.min(...latencias).toFixed(2));
    metricas.latenciaMs.submeter100Max = Number(Math.max(...latencias).toFixed(2));
    metricas.latenciaMs.submeter100Media = Number(avgLat.toFixed(2));
    metricas.latenciaMs.submeter100Mediana = Number(percentil(latencias, 50).toFixed(2));
    metricas.latenciaMs.submeter100P95 = Number(percentil(latencias, 95).toFixed(2));
    metricas.latenciaMs.throughputLocalTPS = Number((N / duracaoSeg).toFixed(2));

    console.log(`\n      [CT14 - 100 VOTOS] Gas medio: ${avgGas} (min ${metricas.gas.submeter100Min}, max ${metricas.gas.submeter100Max})`);
    console.log(`      [CT14 - 100 VOTOS] Lote 100 registo: ${metricas.gas.registoLote100PorEleitor} gas/eleitor`);
    console.log(`      [CT14 - 100 VOTOS] Latencia local: media ${metricas.latenciaMs.submeter100Media}ms | mediana ${metricas.latenciaMs.submeter100Mediana}ms | P95 ${metricas.latenciaMs.submeter100P95}ms | TPS ${metricas.latenciaMs.throughputLocalTPS}`);

    expect(await votoChain.totalBoletinsRegistados()).to.equal(N);
    metricas.testes.CT14 = "Passou";
  });

  it("CT15: Verificação objetiva de critérios técnicos WCAG 2.1 na interface web experimental", async function () {
    const htmlPath = path.join(__dirname, "..", "public", "index.html");
    const cssPath = path.join(__dirname, "..", "public", "css", "styles.css");
    const html = fs.readFileSync(htmlPath, "utf8");
    const css = fs.readFileSync(cssPath, "utf8");

    const checks = {
      langAtributo: /<html\s+lang="pt"/i.test(html),
      skipLinkTeclado: /class="skip-link"/.test(html),
      focoVisivelCSS: /:focus\s*\{[^}]*outline:\s*3px/.test(css),
      landmarksSemanticos: /<header[^>]*role="banner"/.test(html) && /<main[^>]*role="main"/.test(html) && /<footer[^>]*role="contentinfo"/.test(html),
      rotulosAssociados: /<label\s+for="credencial-input"/.test(html) && /<fieldset>[\s\S]*<legend>/.test(html),
      mensagensErroAriaLive: /role="alert"\s+aria-live="assertive"/.test(html),
      contrastePrimarioAlto: /--navy:\s*#0A2D6E/.test(css) && /--text:\s*#0F172A/.test(css)
    };

    for (const [k, v] of Object.entries(checks)) {
      expect(v, `Falha no critério técnico WCAG: ${k}`).to.equal(true);
    }
    metricas.wcagVerificacaoTecnica = checks;
    metricas.testes.CT15 = "Passou (verificação estática técnica; testes com utilizadores reais mapeados para trabalho futuro)";
  });
});
