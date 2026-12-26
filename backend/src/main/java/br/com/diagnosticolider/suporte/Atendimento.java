package br.com.diagnosticolider.suporte;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * Um atendimento e os passos dele: NA_FILA, EM_ATENDIMENTO, ENCERRADO, e de volta à fila quando o líder reabre ou quando quem atendia
 * caiu. Não sabe de banco, de tela nem de aviso: quem chama já travou a linha ({@link BancoDoSuporte#travar}) e grava depois
 * ({@link BancoDoSuporte#salvar}). Os campos são do pacote só para o banco ler e gravar; o resto usa os passos.
 */
final class Atendimento implements OrdemDaFila.Esperando {

	enum Situacao {
		NA_FILA, EM_ATENDIMENTO, ENCERRADO
	}

	enum Fim {

		RESOLVIDO, NAO_RESOLVIDO,

		/** Ficou sem a resposta do líder: nunca conta como resolvido. */
		INATIVIDADE,

		/** O líder saiu da fila antes de alguém assumir. */
		DESISTENCIA

	}

	enum Quem {
		LIDER, EQUIPE, SISTEMA
	}

	enum Origem {
		SITE, APP
	}

	/** O aparelho e o lugar em que o líder estava quando pediu ajuda. Tudo pode faltar, menos a origem. */
	record Contexto(Origem origem, String aparelho, String versao, String onde, String conteudo, String aula, Integer segundos) {
	}

	// O que não muda depois de abrir (a conta e o nome saem se a pessoa excluir a conta).
	long id;
	Long contaId;
	String nome;
	UUID chave;
	boolean teste;
	Contexto contexto;
	Instant abertoEm;

	/** O Suporte estava aberto quando o líder pediu ajuda. */
	boolean naHora = true;
	byte[] sal;

	Situacao situacao;
	boolean recado;
	boolean voltou;
	Long assuntoId;
	String assunto;
	Instant naFilaDesde;

	/** Desde quando está de volta na fila (nulo: nunca saiu dela). A ordem da fila é pela primeira espera. */
	Instant voltouEm;
	Instant prometidoAte;

	/** A espera coube no que a tela disse ao líder (nulo: a tela não disse nenhum tempo, ou ainda não dá para saber). */
	Boolean contaCerta;

	Long atendenteId;
	Long preferidoId;
	Instant assumidoEm;
	Instant comAtendenteDesde;
	Instant primeiraRespostaEm;
	Instant ultimaDoLiderEm;
	Instant ultimaDaEquipeEm;
	Instant esperandoDesde;

	long ultimaSeq;
	long versao;
	long lidaPeloLider;
	long lidaPelaEquipe;

	Instant lembradoEm;
	Instant encerraEm;
	Instant perguntouEm;

	Instant encerradoEm;
	Quem encerradoPor;
	Long encerradoPorId;
	Fim fim;
	int reaberturas;
	Instant reabertoEm;

	Integer espera;
	Integer resposta;
	int conversa;
	Instant emailEm;

	int registroSeq;
	byte[] registroMarca;
	Instant textosApagadosEm;
	Instant imagensApagadasEm;

	// ------------------------------------------------------------------ os passos

	/** Alguém da equipe assume. esperou: o tempo de expediente desde que o líder abriu. */
	void assumir(long quem, Duration esperou, Instant agora) {
		exigir(Situacao.NA_FILA);
		situacao = Situacao.EM_ATENDIMENTO;
		atendenteId = quem;
		comAtendenteDesde = agora;
		voltou = false;
		voltouEm = null;
		lembradoEm = null;
		if (assumidoEm == null) {
			assumidoEm = agora;
			espera = segundos(esperou);
			contaCerta = prometidoAte == null ? null : !agora.isAfter(prometidoAte);
		}
		recomecarOSilencio(agora);
	}

	/** Outra pessoa da equipe continua a conversa. */
	void passarPara(long quem, Instant agora) {
		exigir(Situacao.EM_ATENDIMENTO);
		preferidoId = atendenteId;
		atendenteId = quem;
		comAtendenteDesde = agora;
		recomecarOSilencio(agora);
	}

	/** Quem atendia saiu: o líder volta para o começo da fila, com o lugar que tinha. */
	void voltarParaAFila(Instant agora) {
		exigir(Situacao.EM_ATENDIMENTO);
		situacao = Situacao.NA_FILA;
		voltou = true;
		voltouEm = agora;
		preferidoId = atendenteId;
		atendenteId = null;
		comAtendenteDesde = null;
		pararOFim();
	}

	void encerrar(Fim como, Quem quem, Long usuario, Instant agora) {
		if (encerrado()) {
			throw new IllegalStateException("O atendimento " + id + " já está encerrado");
		}
		if (assumidoEm == null && prometidoAte != null && agora.isAfter(prometidoAte)) {
			// Saiu da fila sem ser atendido, depois da hora que a tela disse.
			contaCerta = false;
		}
		situacao = Situacao.ENCERRADO;
		fim = como;
		encerradoEm = agora;
		encerradoPor = quem;
		encerradoPorId = usuario;
		comAtendenteDesde = null;
		esperandoDesde = null;
		voltou = false;
		voltouEm = null;
		pararOFim();
	}

	/**
	 * "Ainda preciso de ajuda": o mesmo atendimento volta para o começo da fila. Quem saiu da fila antes de ser atendido volta para o fim
	 * dela, senão sair e voltar passaria na frente dos outros. foraDoHorario: vira um recado.
	 */
	void reabrir(boolean foraDoHorario, Instant agora) {
		exigir(Situacao.ENCERRADO);
		situacao = Situacao.NA_FILA;
		voltou = assumidoEm != null;
		voltouEm = voltou ? agora : null;
		recado = foraDoHorario;
		naFilaDesde = agora;
		prometidoAte = null;
		// Quem já tinha voltado à fila e saiu dela não tem atendente: o último continua sendo o preferido.
		preferidoId = quemAtendeu();
		atendenteId = null;
		reaberturas++;
		reabertoEm = agora;
		fim = null;
		encerradoEm = null;
		encerradoPor = null;
		encerradoPorId = null;
		esperandoDesde = agora;
	}

	/** A equipe volta a falar com quem já saiu: a conversa continua com esta pessoa, sem passar pela fila. */
	void retomar(long quem, Instant agora) {
		exigir(Situacao.ENCERRADO);
		situacao = Situacao.EM_ATENDIMENTO;
		atendenteId = quem;
		comAtendenteDesde = agora;
		if (assumidoEm == null) {
			assumidoEm = agora;
		}
		// O silêncio conta a partir de agora: senão a conversa voltaria já parada há dias.
		ultimaDaEquipeEm = agora;
		esperandoDesde = null;
		reaberturas++;
		reabertoEm = agora;
		fim = null;
		encerradoEm = null;
		encerradoPor = null;
		encerradoPorId = null;
	}

	/** "SIM" ou "NAO": quem encerrou foi o próprio líder, e ele já disse. A avaliação não pergunta de novo (nulo: ela pergunta). */
	String disseQueResolveu() {
		if (encerradoPor != Quem.LIDER || fim == Fim.DESISTENCIA) {
			return null;
		}
		return fim == Fim.RESOLVIDO ? "SIM" : "NAO";
	}

	/** Alguém da equipe esteve com o líder desde a última vez que isto abriu: só aí há o que avaliar. */
	boolean atendidoDestaVez() {
		if (assumidoEm == null || reabertoEm == null) {
			return assumidoEm != null;
		}
		return atendenteId != null || ultimaDaEquipeEm != null && !ultimaDaEquipeEm.isBefore(reabertoEm);
	}

	boolean podeReabrir(Instant agora) {
		return encerrado() && reabreAte().isAfter(agora);
	}

	Instant reabreAte() {
		return encerradoEm == null ? null : encerradoEm.plus(RegrasDoSuporte.REABRIR_ATE);
	}

	/** O líder escreveu: o que ia encerrar por falta de resposta continua. */
	void escreveuOLider(Instant agora) {
		contarAConversa(agora);
		ultimaDoLiderEm = agora;
		emailEm = null;
		if (esperandoDesde == null) {
			esperandoDesde = agora;
		}
		pararOFim();
	}

	/** A equipe escreveu. desdeAAbertura: o tempo de expediente até a primeira resposta. */
	void escreveuAEquipe(Duration desdeAAbertura, Instant agora) {
		contarAConversa(agora);
		ultimaDaEquipeEm = agora;
		esperandoDesde = null;
		pararOFim();
		if (primeiraRespostaEm == null) {
			primeiraRespostaEm = agora;
			resposta = segundos(desdeAAbertura);
		}
	}

	/** O líder escreveu enquanto a resposta saía, e quem atende ainda não viu: ele continua esperando, desde essa mensagem. */
	void aindaEspera(Instant desde) {
		esperandoDesde = desde;
	}

	/** Quem espera na tela depois de deixar um recado: a equipe já abriu, e o lugar é o de quando escreveu. */
	void chegouParaEsperar() {
		recado = false;
	}

	/** O líder viu até esta mensagem. Falso: já tinha visto. */
	boolean leuOLider(long ate) {
		long novo = Math.min(ate, ultimaSeq);
		if (novo <= lidaPeloLider) {
			return false;
		}
		lidaPeloLider = novo;
		emailEm = null;
		return true;
	}

	boolean leuAEquipe(long ate) {
		long novo = Math.min(ate, ultimaSeq);
		if (novo <= lidaPelaEquipe) {
			return false;
		}
		lidaPelaEquipe = novo;
		return true;
	}

	/** "Resolveu?": a vez passa a ser do líder, mas a pergunta não conta como a primeira resposta. */
	void perguntou(Instant agora) {
		exigir(Situacao.EM_ATENDIMENTO);
		contarAConversa(agora);
		ultimaDaEquipeEm = agora;
		esperandoDesde = null;
		pararOFim();
		perguntouEm = agora;
	}

	/** O líder foi avisado: sem resposta até lá, o atendimento encerra sozinho. */
	void vaiEncerrar(Instant quando) {
		exigir(Situacao.EM_ATENDIMENTO);
		encerraEm = quando;
	}

	/** O celular tocou de novo por falta de resposta (uma vez só até o líder escrever). */
	void lembrou(Instant agora) {
		lembradoEm = agora;
	}

	private void pararOFim() {
		lembradoEm = null;
		encerraEm = null;
		perguntouEm = null;
	}

	/**
	 * O tempo de conversa cresce a cada palavra, com o silêncio antes dela contando até um limite. O que vem depois da última palavra não
	 * entra: esperar para encerrar não é atendimento.
	 */
	private void contarAConversa(Instant agora) {
		if (!emAtendimento() || comAtendenteDesde == null) {
			return;
		}
		Duration desde = Duration.between(maior(comAtendenteDesde, maior(ultimaDoLiderEm, ultimaDaEquipeEm)), agora);
		conversa += segundos(desde.compareTo(RegrasDoSuporte.SILENCIO_QUE_CONTA) > 0 ? RegrasDoSuporte.SILENCIO_QUE_CONTA : desde);
	}

	/** A vez já era do líder quando a conversa mudou de mãos: o silêncio dele conta a partir de agora, e ela não nasce parada. */
	private void recomecarOSilencio(Instant agora) {
		if (esperandoDesde == null) {
			ultimaDaEquipeEm = agora;
		}
	}

	// ------------------------------------------------------------------ o que dá para saber

	boolean naFila() {
		return situacao == Situacao.NA_FILA;
	}

	/**
	 * Um recado de quem ainda não voltou a escrever: responde quando puder, e os minutos de silêncio não dizem nada. Quando escreve, é uma
	 * conversa como as outras.
	 */
	boolean recadoSemVolta() {
		if (!recado || !emAtendimento()) {
			return recado;
		}
		Instant desdeQueAssumiram = reabertoEm == null ? assumidoEm : comAtendenteDesde;
		return ultimaDoLiderEm == null || !ultimaDoLiderEm.isAfter(desdeQueAssumiram);
	}

	/** Desde quando espera na fila desta vez. */
	Instant esperaNaFilaDesde() {
		return voltouEm != null ? voltouEm : naFilaDesde;
	}

	/** Quem atendeu por último: quem volta para a fila fica sem atendente, mas alguém já conversou com ele. */
	Long quemAtendeu() {
		return atendenteId != null ? atendenteId : preferidoId;
	}

	boolean emAtendimento() {
		return situacao == Situacao.EM_ATENDIMENTO;
	}

	boolean encerrado() {
		return situacao == Situacao.ENCERRADO;
	}

	boolean com(long usuario) {
		return emAtendimento() && atendenteId == usuario;
	}

	/** Desde quando a equipe espera o líder responder (nulo: a vez é da equipe, ou não há conversa). */
	Instant silencioDesde() {
		return emAtendimento() && esperandoDesde == null ? ultimaDaEquipeEm : null;
	}

	Optional<Duration> silencio(Instant agora) {
		return Optional.ofNullable(silencioDesde()).map(desde -> Duration.between(desde, agora));
	}

	String protocolo() {
		return RegrasDoSuporte.protocolo(id, abertoEm);
	}

	@Override
	public long id() {
		return id;
	}

	@Override
	public boolean voltou() {
		return voltou;
	}

	@Override
	public boolean recado() {
		return recado;
	}

	@Override
	public Instant naFilaDesde() {
		return naFilaDesde;
	}

	private void exigir(Situacao precisa) {
		if (situacao != precisa) {
			throw new IllegalStateException("O atendimento " + id + " está " + situacao + ", e não " + precisa);
		}
	}

	private static Instant maior(Instant a, Instant b) {
		if (a == null || b == null) {
			return a == null ? b : a;
		}
		return a.isAfter(b) ? a : b;
	}

	private static int segundos(Duration d) {
		return (int) Math.clamp(d.toSeconds(), 0, Integer.MAX_VALUE);
	}

}
