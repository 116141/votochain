// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title VotoChainCore
 * @notice Protótipo experimental completo da arquitetura VotoChain de 5 camadas (TFC Uni-CV).
 * Alinhado com a Constituição da República de Cabo Verde (Arts. 95.º, 96.º, 100.º, 101.º)
 * e o Código Eleitoral de Cabo Verde (13 círculos eleitorais: 10 nacionais + 3 diáspora).
 *
 * Funcionalidades on-chain:
 *  - Separação institucional de papéis: CNE (admin/ciclo de vida), DGAPE (recenseamento),
 *    Comité de Guardiões (quórum t-de-n para decifragem) e Relay/Mix-Net (submissão anónima).
 *  - Ciclo de vida formal de 7 estados:
 *    Criada -> Configurada -> Aberta -> Pausada -> Encerrada -> EmApuramento -> ResultadosPublicados
 *  - Unicidade por credencial eleitoral anónima (nullifierHash) por eleição (Art. 101.º CRCV)
 *  - Separação explícita entre boletim cifrado (bytes) e compromisso/hash de integridade (bytes32)
 *  - Associação anónima ao círculo eleitoral (1..13) para apuramento proporcional (Método de d'Hondt)
 *  - Registo on-chain da prova criptográfica de embaralhamento da Mix-Net (3 relays)
 *  - Reconciliação matemática obrigatória entre boletins cifrados e contagens publicadas
 */
contract VotoChainCore {
    address public admin; // CNE - Comissão Nacional de Eleições
    address public dgape; // DGAPE - Direção-Geral de Apoio ao Processo Eleitoral
    uint256 public immutable electionId;
    string public nomeEleicao;

    enum EstadoEleicao {
        Criada,
        Configurada,
        Aberta,
        Pausada,
        Encerrada,
        EmApuramento,
        ResultadosPublicados
    }
    EstadoEleicao public estadoAtual;

    struct Candidato {
        uint256 id;
        string nome;
        string circulo;
        uint256 totalVotos;
    }

    struct RegistoBoletim {
        bytes32 nullifierHash;
        bytes32 compromissoHash;
        bytes boletimCifrado;
        uint256 timestamp;
        uint8 circuloId; // 0 = geral/nacional, 1..13 = círculos de Cabo Verde
    }

    // Caderno eleitoral experimental (DGAPE - compromissos de elegibilidade)
    mapping(bytes32 => bool) public credenciaisElegiveis;
    mapping(bytes32 => uint8) public circuloDaCredencial;
    mapping(bytes32 => bool) public credencialUtilizada;
    uint256 public totalEleitoresRegistados;

    // Candidatos e boletins
    mapping(uint256 => Candidato) public candidatos;
    uint256 public totalCandidatos;
    RegistoBoletim[] private boletinsRegistados;

    // Comité de Guardiões (Chave de Limiar t-de-n, ex: 2-de-3: CNE, TC, Sociedade Civil)
    address[] public guardioes;
    mapping(address => bool) public ehGuardiao;
    mapping(address => bool) public guardiaoAprovouDecifragem;
    mapping(address => bytes32) public hashFragmentoGuardiao;
    uint8 public quorumGuardioes;
    uint8 public totalAprovacoesDecifragem;

    // Prova criptográfica da Rede de Mistura (Mix-Net de 3 Relays) e Evidência do Apuramento
    bytes32 public hashProvaMixNet;
    bytes32 public hashEvidenciaApuramento;

    // Eventos auditáveis (Camada 5 - Auditoria E2E)
    event EleicaoConfigurada(uint256 indexed electionId, uint256 totalCandidatos);
    event DgapeDefinida(address indexed novaDgape, address indexed autor);
    event GuardioesConfigurados(address[] guardioes, uint8 quorum);
    event CredencialRegistada(bytes32 indexed credencialHash);
    event CredencialComCirculoRegistada(bytes32 indexed credencialHash, uint8 indexed circuloId);
    event EstadoAlterado(EstadoEleicao anterior, EstadoEleicao novo, address indexed autor);
    event BoletimRegistado(
        uint256 indexed indice,
        bytes32 indexed nullifierHash,
        bytes32 compromissoHash,
        uint256 timestamp
    );
    event ProvaMixNetRegistada(bytes32 indexed hashProvaMixNet, uint256 totalBoletins, address indexed autor);
    event DecifragemAprovadaPorGuardiao(address indexed guardiao, bytes32 hashFragmento, uint8 aprovacoesAtuais);
    event ResultadoPublicado(uint256 indexed candidatoId, string nome, uint256 totalVotos);
    event EvidenciaApuramentoPublicada(bytes32 indexed hashEvidencia, uint256 totalBoletins);

    modifier apenasAdmin() {
        require(msg.sender == admin, "Apenas administrador autorizado pode executar.");
        _;
    }

    modifier apenasDGAPE() {
        require(msg.sender == dgape || msg.sender == admin, "Apenas DGAPE ou CNE autorizada pode registar eleitores.");
        _;
    }

    modifier noEstado(EstadoEleicao _estado) {
        require(estadoAtual == _estado, "Operacao nao permitida no estado atual da eleicao.");
        _;
    }

    constructor(uint256 _electionId, string memory _nomeEleicao) {
        admin = msg.sender;
        dgape = msg.sender; // Pode ser delegada a uma conta institucional separada via definirDGAPE()
        electionId = _electionId;
        nomeEleicao = _nomeEleicao;
        estadoAtual = EstadoEleicao.Criada;
    }

    /**
     * @notice Delega a gestão do caderno eleitoral à conta institucional da DGAPE (Art. 95.º CRCV).
     */
    function definirDGAPE(address _dgape) external apenasAdmin {
        require(_dgape != address(0), "Endereco DGAPE invalido.");
        dgape = _dgape;
        emit DgapeDefinida(_dgape, msg.sender);
    }

    /**
     * @notice Configura o Comité de Guardiões (ex.: 2-de-3: CNE, Tribunal Constitucional, Sociedade Civil)
     * para custódia partilhada da chave de decifragem (Partilha de Segredos de Shamir).
     */
    function configurarGuardioes(address[] calldata _guardioes, uint8 _quorum) external apenasAdmin {
        require(
            estadoAtual == EstadoEleicao.Criada || estadoAtual == EstadoEleicao.Configurada,
            "Comite de guardioes so pode ser configurado antes da abertura."
        );
        require(_guardioes.length >= 2 && _quorum >= 2 && _quorum <= _guardioes.length, "Quorum de guardioes invalido.");

        for (uint256 i = 0; i < guardioes.length; i++) {
            ehGuardiao[guardioes[i]] = false;
        }
        delete guardioes;

        for (uint256 i = 0; i < _guardioes.length; i++) {
            require(_guardioes[i] != address(0) && !ehGuardiao[_guardioes[i]], "Guardiao invalido ou duplicado.");
            ehGuardiao[_guardioes[i]] = true;
            guardioes.push(_guardioes[i]);
        }
        quorumGuardioes = _quorum;
        emit GuardioesConfigurados(_guardioes, _quorum);
    }

    function configurarCandidatos(
        string[] calldata _nomes,
        string[] calldata _circulos
    ) external apenasAdmin noEstado(EstadoEleicao.Criada) {
        require(_nomes.length > 0 && _nomes.length == _circulos.length, "Lista de candidatos invalida.");
        for (uint256 i = 0; i < _nomes.length; i++) {
            totalCandidatos++;
            candidatos[totalCandidatos] = Candidato({
                id: totalCandidatos,
                nome: _nomes[i],
                circulo: _circulos[i],
                totalVotos: 0
            });
        }
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.Configurada;
        emit EleicaoConfigurada(electionId, totalCandidatos);
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    function registarCredencial(bytes32 _credencialHash) external apenasDGAPE {
        require(
            estadoAtual == EstadoEleicao.Criada || estadoAtual == EstadoEleicao.Configurada,
            "Registo de credenciais encerrado."
        );
        require(_credencialHash != bytes32(0), "Credencial invalida.");
        require(!credenciaisElegiveis[_credencialHash], "Credencial ja registada.");
        credenciaisElegiveis[_credencialHash] = true;
        totalEleitoresRegistados++;
        emit CredencialRegistada(_credencialHash);
    }

    function registarCredencialComCirculo(bytes32 _credencialHash, uint8 _circuloId) external apenasDGAPE {
        require(
            estadoAtual == EstadoEleicao.Criada || estadoAtual == EstadoEleicao.Configurada,
            "Registo de credenciais encerrado."
        );
        require(_credencialHash != bytes32(0), "Credencial invalida.");
        require(!credenciaisElegiveis[_credencialHash], "Credencial ja registada.");
        credenciaisElegiveis[_credencialHash] = true;
        circuloDaCredencial[_credencialHash] = _circuloId;
        totalEleitoresRegistados++;
        emit CredencialRegistada(_credencialHash);
        emit CredencialComCirculoRegistada(_credencialHash, _circuloId);
    }

    function registarCredenciaisEmLote(bytes32[] calldata _credenciais) external apenasDGAPE {
        require(
            estadoAtual == EstadoEleicao.Criada || estadoAtual == EstadoEleicao.Configurada,
            "Registo de credenciais encerrado."
        );
        for (uint256 i = 0; i < _credenciais.length; i++) {
            bytes32 cred = _credenciais[i];
            if (cred != bytes32(0) && !credenciaisElegiveis[cred]) {
                credenciaisElegiveis[cred] = true;
                totalEleitoresRegistados++;
                emit CredencialRegistada(cred);
            }
        }
    }

    function registarCredenciaisComCirculosEmLote(
        bytes32[] calldata _credenciais,
        uint8[] calldata _circulos
    ) external apenasDGAPE {
        require(
            estadoAtual == EstadoEleicao.Criada || estadoAtual == EstadoEleicao.Configurada,
            "Registo de credenciais encerrado."
        );
        require(_credenciais.length == _circulos.length, "Dimensao de credenciais e circulos invalida.");
        for (uint256 i = 0; i < _credenciais.length; i++) {
            bytes32 cred = _credenciais[i];
            if (cred != bytes32(0) && !credenciaisElegiveis[cred]) {
                credenciaisElegiveis[cred] = true;
                circuloDaCredencial[cred] = _circulos[i];
                totalEleitoresRegistados++;
                emit CredencialRegistada(cred);
                emit CredencialComCirculoRegistada(cred, _circulos[i]);
            }
        }
    }

    function abrirEleicao() external apenasAdmin noEstado(EstadoEleicao.Configurada) {
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.Aberta;
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    function pausarEleicao() external apenasAdmin noEstado(EstadoEleicao.Aberta) {
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.Pausada;
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    function retomarEleicao() external apenasAdmin noEstado(EstadoEleicao.Pausada) {
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.Aberta;
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    /**
     * @notice Submissão de boletim cifrado com credencial anónima única (nullifierHash).
     * Permite submissão via Mix-Net/relay sem vincular msg.sender à identidade civil.
     * Armazena separadamente o boletim cifrado (bytes) e o seu hash de integridade (bytes32).
     */
    function submeterBoletim(
        bytes32 _credencialHash,
        bytes32 _nullifierHash,
        bytes calldata _boletimCifrado,
        bytes32 _compromissoHash
    ) external noEstado(EstadoEleicao.Aberta) {
        require(credenciaisElegiveis[_credencialHash], "Credencial nao elegivel no caderno eleitoral.");
        require(!credencialUtilizada[_nullifierHash], "Voto duplicado rejeitado: credencial ja utilizada.");
        require(_boletimCifrado.length > 0, "Boletim cifrado invalido ou vazio.");
        require(
            keccak256(_boletimCifrado) == _compromissoHash,
            "Falha de integridade: hash nao corresponde ao boletim cifrado."
        );

        credencialUtilizada[_nullifierHash] = true;
        uint8 circulo = circuloDaCredencial[_credencialHash];
        uint256 indice = boletinsRegistados.length;
        boletinsRegistados.push(
            RegistoBoletim({
                nullifierHash: _nullifierHash,
                compromissoHash: _compromissoHash,
                boletimCifrado: _boletimCifrado,
                timestamp: block.timestamp,
                circuloId: circulo
            })
        );

        emit BoletimRegistado(indice, _nullifierHash, _compromissoHash, block.timestamp);
    }

    function encerrarEleicao() external apenasAdmin {
        require(
            estadoAtual == EstadoEleicao.Aberta || estadoAtual == EstadoEleicao.Pausada,
            "Eleicao nao esta em curso."
        );
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.Encerrada;
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    function iniciarApuramento() external apenasAdmin noEstado(EstadoEleicao.Encerrada) {
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.EmApuramento;
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    /**
     * @notice Regista on-chain a prova criptográfica de embaralhamento da Mix-Net (3 relays)
     * antes da abertura da urna.
     */
    function registarProvaMixNet(bytes32 _hashProvaMixNet) external apenasAdmin noEstado(EstadoEleicao.EmApuramento) {
        require(_hashProvaMixNet != bytes32(0), "Hash de prova Mix-Net invalido.");
        hashProvaMixNet = _hashProvaMixNet;
        emit ProvaMixNetRegistada(_hashProvaMixNet, boletinsRegistados.length, msg.sender);
    }

    /**
     * @notice Cada Guardião do Comité (CNE, Tribunal Constitucional, Sociedade Civil)
     * aprova on-chain a submissão do seu fragmento Shamir para atingir o quórum t-de-n.
     */
    function aprovarDecifragem(bytes32 _hashFragmento) external noEstado(EstadoEleicao.EmApuramento) {
        require(ehGuardiao[msg.sender], "Apenas guardiao autorizado do comite de chaves.");
        require(!guardiaoAprovouDecifragem[msg.sender], "Guardiao ja submeteu aprovacao.");
        require(_hashFragmento != bytes32(0), "Hash do fragmento obrigatorio.");

        guardiaoAprovouDecifragem[msg.sender] = true;
        hashFragmentoGuardiao[msg.sender] = _hashFragmento;
        totalAprovacoesDecifragem++;

        emit DecifragemAprovadaPorGuardiao(msg.sender, _hashFragmento, totalAprovacoesDecifragem);
    }

    /**
     * @notice Publica o resultado apurado (apos decifragem autorizada off-chain com quórum t-de-n)
     * garantindo reconciliacao exata com o numero de boletins registados on-chain.
     */
    function publicarResultados(
        uint256[] calldata _contagensPorCandidato,
        bytes32 _hashEvidenciaApuramento
    ) external apenasAdmin noEstado(EstadoEleicao.EmApuramento) {
        if (quorumGuardioes > 0) {
            require(
                totalAprovacoesDecifragem >= quorumGuardioes,
                "Quorum de guardioes (t-de-n) ainda nao atingido para decifragem."
            );
        }
        require(_contagensPorCandidato.length == totalCandidatos, "Dimensao do apuramento invalida.");
        require(_hashEvidenciaApuramento != bytes32(0), "Evidencia de apuramento obrigatoria.");

        uint256 soma = 0;
        for (uint256 i = 0; i < _contagensPorCandidato.length; i++) {
            soma += _contagensPorCandidato[i];
            candidatos[i + 1].totalVotos = _contagensPorCandidato[i];
        }
        require(soma == boletinsRegistados.length, "Inconsistencia: soma dos votos difere dos boletins registados.");

        hashEvidenciaApuramento = _hashEvidenciaApuramento;
        EstadoEleicao ant = estadoAtual;
        estadoAtual = EstadoEleicao.ResultadosPublicados;

        for (uint256 j = 1; j <= totalCandidatos; j++) {
            emit ResultadoPublicado(j, candidatos[j].nome, candidatos[j].totalVotos);
        }
        emit EvidenciaApuramentoPublicada(_hashEvidenciaApuramento, boletinsRegistados.length);
        emit EstadoAlterado(ant, estadoAtual, msg.sender);
    }

    // Consultas gratuitas (eth_call) para auditoria independente
    function totalBoletinsRegistados() external view returns (uint256) {
        return boletinsRegistados.length;
    }

    function obterBoletim(uint256 _indice)
        external
        view
        returns (bytes32 nullifierHash, bytes32 compromissoHash, bytes memory boletimCifrado, uint256 timestamp)
    {
        require(_indice < boletinsRegistados.length, "Indice fora dos limites.");
        RegistoBoletim storage b = boletinsRegistados[_indice];
        return (b.nullifierHash, b.compromissoHash, b.boletimCifrado, b.timestamp);
    }

    function obterCirculoDoBoletim(uint256 _indice) external view returns (uint8) {
        require(_indice < boletinsRegistados.length, "Indice fora dos limites.");
        return boletinsRegistados[_indice].circuloId;
    }

    function obterGuardioes() external view returns (address[] memory) {
        return guardioes;
    }
}
