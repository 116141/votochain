# VotoChain v2.0 — Protótipo Experimental de Votação Eletrónica em Blockchain para Cabo Verde

Protótipo académico completo desenvolvido no âmbito do **Trabalho de Fim de Curso (TFC)** em Engenharia Informática e de Computadores na **Universidade de Cabo Verde (Uni-CV — FCT)**.

> **Aviso Académico:** Todos os dados, listas, candidaturas e credenciais eleitorais presentes neste protótipo são **estritamente fictícios**, destinados exclusivamente à validação experimental da arquitetura de 5 camadas proposta na monografia.

## O que esta versão v2.0 implementa

1. **Conformidade com o Sistema Eleitoral de Cabo Verde (CRCV Arts. 95.º, 96.º, 100.º, 101.º e Código Eleitoral):**
   - **3 Modalidades Eleitorais:**
     - **Legislativas:** 72 deputados distribuídos pelos **13 círculos eleitorais oficiais** (10 nacionais = 66 deputados + 3 diáspora: África, América, Europa e Resto do Mundo = 6 deputados) com cálculo automático pelo **Método de d'Hondt**.
     - **Presidenciais:** Círculo único (Nacional + Diáspora) com verificação de maioria absoluta (> 50% dos votos válidos / 2.ª volta).
     - **Autárquicas:** Município da Praia (9 vereadores pelo Método de d'Hondt).
   - **Separação Institucional On-Chain:** contas Ethereum independentes para **CNE**, **DGAPE**, **Relay Mix-Net** e **Comité de Guardiões**.
2. **Arquitetura VotoChain de 5 Camadas:**
   - **Camada 1 — Interface Web Acessível (WCAG 2.1):** skip-link de teclado, landmarks semânticos, controlos de alto contraste e escala de fonte, 4 portais dedicados (Eleitor, DGAPE, CNE & Guardiões, Auditoria E2E).
   - **Camada 2 — Identidade e Elegibilidade (DGAPE):** credenciais anónimas por círculo eleitoral com proteção contra voto duplo via `nullifierHash`.
   - **Camada 3 — Privacidade e Anonimato:** cifragem autenticada **AES-256-GCM** + **Rede de Mistura (Mix-Net) de 3 Relays** (Praia, Mindelo, Diáspora) com prova criptográfica registada on-chain + **Partilha de Segredos de Shamir (2-de-3 em GF(256))** entre CNE, Tribunal Constitucional e Sociedade Civil.
   - **Camada 4 — Smart Contract (`VotoChainCore.sol`, Solidity 0.8.20):** máquina de estados formal de 7 estados, separação entre boletim cifrado (`bytes`) e compromisso (`bytes32`), aprovação on-chain do quórum 2-de-3 e reconciliação matemática obrigatória.
   - **Camada 5 — Auditoria Pública E2E:** verificação individual (*Recorded-as-Cast*) via `eth_call` gratuito, reconciliação universal (*Tallied-as-Recorded*) e exportação da **Ata Eleitoral Digital em JSON**.

## Estrutura Modular do Projeto

```text
votochain/
├── contracts/
│   └── VotoChainCore.sol          # Camada 4 — Smart Contract (Solidity 0.8.20)
├── src/
│   ├── config/
│   │   └── caboverde.config.js    # 13 círculos oficiais de Cabo Verde e 3 tipos de eleição
│   ├── services/
│   │   ├── dhondt.service.js      # Método de d'Hondt (72 deputados) e Maioria Absoluta
│   │   ├── crypto.service.js      # Camada 3 — AES-256-GCM e Shamir 2-de-3 em GF(256)
│   │   ├── mixnet.service.js      # Camada 3 — Rede de Mistura Verificável (3 Relays)
│   │   └── blockchain.service.js  # Orquestração EVM Hardhat (CNE, DGAPE, Relay, Guardiões)
│   ├── routes/
│   │   └── api.routes.js          # Controlador HTTP REST (/api/*)
│   └── server.js                  # Servidor HTTP (estáticos + API)
├── public/                        # Camada 1 — Frontend modular (zero CSS/JS inline)
│   ├── index.html                 # HTML5 semântico (WCAG 2.1)
│   ├── css/styles.css             # Estilos institucionais e modo alto contraste
│   └── js/
│       ├── api.js                 # Cliente REST ES6
│       ├── ui.js                  # Renderização dos 4 portais e afluência em tempo real
│       └── app.js                 # Orquestração de eventos e acessibilidade
├── test/
│   ├── VotoChainCT01_CT15.test.js # 14 testes oficiais (CT01–CT15)
│   └── VotoChainV2_CaboVerde.test.js
├── server.js                      # Entry point (`npx hardhat run server.js`)
├── hardhat.config.js
└── package.json
```

## Como executar localmente

```bash
npm install
npx hardhat test
npx hardhat run server.js
```

Abrir no navegador: **http://localhost:3000**

## Suíte de Testes (18/18 Passing)

- `test/VotoChainCT01_CT15.test.js`: 14 testes cobrindo os 15 cenários oficiais (`CT01`–`CT15`) da monografia (segurança, unicidade, máquina de estados, ensaio de carga com 100 votos e verificação estática WCAG 2.1).
- `test/VotoChainV2_CaboVerde.test.js`: validação dos 13 círculos / 72 deputados, Shamir 2-de-3 em GF(256), separação CNE vs DGAPE, quórum on-chain de guardiões, Mix-Net e Método de d'Hondt.
