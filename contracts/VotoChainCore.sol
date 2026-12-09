// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title VotoChainCore
 * @notice Protótipo mínimo experimental da arquitetura VotoChain (TFC Uni-CV).
 * Demonstra:
 *  - Ciclo de vida formal da eleição (Criada -> Configurada -> Aberta -> Pausada -> Encerrada -> EmApuramento -> ResultadosPublicados)
 *  - Unicidade por credencial eleitoral anónima (nullifierHash) por eleição (não apenas por carteira msg.sender)
 *  - Separação explícita entre boletim cifrado (bytes) e compromisso/hash de integridade (bytes32)
 *  - Registo auditável de eventos administrativos e eleitorais
 */
contract VotoChainCore {
    address public admin;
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
    }

    // Caderno eleitoral experimental (compromissos de elegibilidade)
    mapping(bytes32 => bool) public credenciaisElegiveis;
    mapping(bytes32 => bool) public credencialUtilizada;
    uint256 public totalEleitoresRegistados;

    // Candidatos e boletins
    mapping(uint256 => Candidato) public candidatos;
    uint256 public totalCandidatos;
    RegistoBoletim[] private boletinsRegistados;

    // Evidência do apuramento verificado (off-chain + publicação on-chain)
    bytes32 public hashEvidenciaApuramento;

    // Eventos auditáveis
    event EleicaoConfigurada(uint256 indexed electionId, uint256 totalCandidatos);
    event CredencialRegistada(bytes32 indexed credencialHash);
    event EstadoAlterado(EstadoEleicao anterior, EstadoEleicao novo, address indexed autor);
    event BoletimRegistado(
        uint256 indexed indice,
        bytes32 indexed nullifierHash,
        bytes32 compromissoHash,
        uint256 timestamp
    );
    event ResultadoPublicado(uint256 indexed candidatoId, string nome, uint256 totalVotos);
    event EvidenciaApuramentoPublicada(bytes32 indexed hashEvidencia, uint256 totalBoletins);

    modifier apenasAdmin() {
        require(msg.sender == admin, "Apenas administrador autorizado pode executar.");
        _;
    }

    modifier noEstado(EstadoEleicao _estado) {
        require(estadoAtual == _estado, "Operacao nao permitida no estado atual da eleicao.");
        _;
    }

    constructor(uint256 _electionId, string memory _nomeEleicao) {
        admin = msg.sender;
        electionId = _electionId;
        nomeEleicao = _nomeEleicao;
        estadoAtual = EstadoEleicao.Criada;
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

    function registarCredencial(bytes32 _credencialHash) external apenasAdmin {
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

    function registarCredenciaisEmLote(bytes32[] calldata _credenciais) external apenasAdmin {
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
     * Permite submissão via relay/carteira sem vincular msg.sender à identidade civil.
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
        uint256 indice = boletinsRegistados.length;
        boletinsRegistados.push(
            RegistoBoletim({
                nullifierHash: _nullifierHash,
                compromissoHash: _compromissoHash,
                boletimCifrado: _boletimCifrado,
                timestamp: block.timestamp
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
     * @notice Publica o resultado apurado (apos decifragem autorizada off-chain)
     * garantindo reconciliacao exata com o numero de boletins registados on-chain.
     */
    function publicarResultados(
        uint256[] calldata _contagensPorCandidato,
        bytes32 _hashEvidenciaApuramento
    ) external apenasAdmin noEstado(EstadoEleicao.EmApuramento) {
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
}
