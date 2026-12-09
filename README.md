# VotoChain — Protótipo Experimental de Votação Eletrónica Baseado em Blockchain (Uni-CV)

**Trabalho de Fim de Curso (TFC)**  
**Título:** *VotoChain: Conceção e Prototipagem de um Sistema de Votação Eletrónica Baseado em Blockchain para Cabo Verde*  
**Estudante:** Edmilson Gil De Carvalho Fernandes  
**Orientador:** Prof. Dr. Celestino Lopes de Barros  
**Instituição:** Universidade de Cabo Verde (Uni-CV) — Faculdade de Ciências e Tecnologia (FCT)

---

## Sobre o Protótipo

Este repositório contém o **protótipo mínimo experimental** desenvolvido em ambiente controlado (**Hardhat EVM + Solidity 0.8.20**) com dados estritamente fictícios, em resposta à **Opção B (Preferencial)** da avaliação metodológica DSR.

### Funcionalidades Implementadas
- **Contrato Inteligente (`contracts/VotoChainCore.sol`):**
  - Ciclo de vida formal em 7 estados: `Criada → Configurada → Aberta → Pausada → Encerrada → EmApuramento → ResultadosPublicados`.
  - Registo individual e em lote de credenciais elegíveis (`registarCredenciaisEmLote`).
  - Controlo de unicidade por **credencial anónima única por eleição (`nullifierHash`)**, independente do endereço da carteira/relay emissora (`msg.sender`).
  - Separação explícita entre **boletim cifrado (`bytes`, AES-256-GCM com IV + salt)** e **compromisso de integridade (`bytes32`, `keccak256`)**.
  - Apuramento reconciliado (`soma == totalBoletinsRegistados`) com publicação de `hashEvidenciaApuramento`.
  - Consultas gratuitas (`eth_call`) para auditoria pública independente.
- **Plano Oficial de 15 Testes Automatizados (`test/VotoChainCT01_CT15.test.js`):**
  - Cobre integralmente os cenários **`CT01` a `CT15`** (incluindo ensaio de carga com 100 credenciais/100 boletins, estatísticas de gas, latência mínima/mediana/média/P95, TPS e verificação estática WCAG 2.1).
  - Gera relatório reprodutível em JSON (`resultados_CT01_CT15.json`).
- **Aplicação Web Interativa (`server.js` + `frontend/index.html`):**
  - **Portal do Eleitor:** fluxo acessível em 3 etapas (Identificação → Boletim → Confirmação com recibo sem revelar escolha).
  - **Portal Administrativo (CNE / DGAPE):** controlo de pausa/retoma, encerramento e publicação reconciliada de resultados.
  - **Portal de Auditoria Pública:** visualização de resultados, boletins cifrados *on-chain* e logs de transações + *gas*.

---

## Requisitos e Instalação

- **Node.js** v18+ (testado em `v22.22.3`)
- **npm** v9+

```bash
git clone https://github.com/116141/votochain.git
cd votochain
npm install
```

---

## Reprodução dos 15 Testes (`CT01`–`CT15`)

```bash
npx hardhat test test/VotoChainCT01_CT15.test.js
```

Os logs completos e métricas empíricas são gravados automaticamente em `resultados_CT01_CT15.json`.

---

## Execução da Interface Web Interativa

```bash
npx hardhat run server.js
```

Abrir no navegador: **http://localhost:3000**  
Credenciais experimentais pré-registadas: `CV-2026-001` até `CV-2026-005`.

---

## Aviso de Âmbito Académico
Este protótipo destina-se exclusivamente a demonstração e avaliação académica em ambiente controlado com dados fictícios, **não constituindo** um sistema apto para eleições vinculativas reais.
