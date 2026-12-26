package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma denúncia de um post, de uma resposta, de um perfil, de uma pergunta de uma aula ou das mensagens de alguém: uma só por alvo aberto,
 * somando quem denuncia depois (pessoas). O motivo é o mais grave de quem denunciou e o prazo, o desse motivo contado de quando ele chegou
 * (o mais cedo vale). A equipe decide: MANTIDO (o alvo volta, se estava escondido) ou REMOVIDO (o autor pode contestar por 30 dias). Nasce pelo banco ({@link ConsultasDaModeracao#abrirDenuncia}): duas pessoas ao mesmo tempo abrem uma só.
 * <p>
 * Nas mensagens (MENSAGENS), o alvo é a conta de quem as mandou, REMOVIDO quer dizer que a equipe pausou as mensagens dela
 * ({@link PausaDasMensagens}), e a denúncia fica mesmo se a conta for excluída (sem autor).
 */
@Entity
@Table(name = "comunidade_denuncia")
@DynamicUpdate
class DenunciaDaComunidade {

	/** O autor pode contestar uma remoção até 30 dias depois da decisão (as telas dizem o mesmo). */
	static final Duration JANELA_DA_CONTESTACAO = Duration.ofDays(30);

	enum Alvo {
		POST, RESPOSTA, PERFIL, MENSAGENS, PERGUNTA;

		/** Como a API do portal escreve: "post", "resposta", "perfil", "mensagens" ou "pergunta". */
		String naApi() {
			return name().toLowerCase(Locale.ROOT);
		}
	}

	enum Situacao {
		ABERTA, MANTIDO, REMOVIDO
	}

	@Id
	private Long id;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private Alvo alvo;

	@Column(name = "alvo_id", nullable = false)
	private Long alvoId;

	@Column(nullable = false, length = 24)
	private String comunidade;

	/** Nulo: a conta foi excluída (só nas denúncias de mensagens, que ficam). */
	@Column(name = "autor_id")
	private Long autorId;

	@Column(nullable = false, length = 20)
	private String motivo;

	@Column(name = "prazo_em", nullable = false)
	private Instant prazoEm;

	@Column(name = "criada_em", nullable = false)
	private Instant criadaEm;

	@Column(nullable = false)
	private int pessoas;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private Situacao situacao;

	@Column(name = "decidida_em")
	private Instant decididaEm;

	@Column(name = "decidida_por_id")
	private Long decididaPorId;

	@Column(name = "decidida_por", length = 120)
	private String decididaPor;

	@Column(name = "nota_da_decisao", length = 500)
	private String notaDaDecisao;

	/** O que a equipe explicou ao decidir (opcional): a quem publicou, se saiu do ar, ou a quem denunciou, se ficou. */
	@Column(length = 300)
	private String explicacao;

	@Column(nullable = false, length = 300)
	private String trecho;

	@Column(name = "contestavel_ate")
	private Instant contestavelAte;

	/** Por quanto tempo as mensagens da pessoa foram pausadas ({@link PausaDasMensagens}); nulo nas outras denúncias. */
	@Column(length = 9)
	private String pausa;

	/** A equipe acabou com a pausa antes do prazo (ou com a que não tinha prazo). */
	@Column(name = "liberada_em")
	private Instant liberadaEm;

	@Column(name = "liberada_por", length = 120)
	private String liberadaPor;

	protected DenunciaDaComunidade() {
	}

	/** Para os testes (no sistema, a denúncia nasce pelo banco). */
	DenunciaDaComunidade(Long id, Alvo alvo, Long alvoId, String comunidade, Long autorId, MotivoDaDenuncia motivo, String trecho,
			Instant agora) {
		this.id = id;
		this.alvo = alvo;
		this.alvoId = alvoId;
		this.comunidade = comunidade;
		this.autorId = autorId;
		this.motivo = motivo.id();
		this.prazoEm = agora.plus(motivo.prazo());
		this.criadaEm = agora;
		this.situacao = Situacao.ABERTA;
		this.trecho = trecho;
	}

	/**
	 * Mais uma pessoa denunciou: o motivo passa a ser o mais grave e o prazo, o mais cedo entre o de agora e o do
	 * motivo novo contado de agora. pessoasAgora: quantas pessoas denunciaram, com esta.
	 */
	void somar(MotivoDaDenuncia novo, int pessoasAgora, Instant agora) {
		motivo = MotivoDaDenuncia.maisGrave(motivo(), novo).id();
		Instant prazoDoNovo = agora.plus(novo.prazo());
		if (prazoDoNovo.isBefore(prazoEm)) {
			prazoEm = prazoDoNovo;
		}
		pessoas = pessoasAgora;
	}

	/** A equipe decidiu manter o alvo no ar. */
	void manter(Instant agora, Long usuarioId, String usuarioNome, String nota) {
		decidir(Situacao.MANTIDO, agora, usuarioId, usuarioNome, nota);
	}

	/** O que a equipe conta, além do motivo, a quem recebe a decisão. */
	void explicar(String texto) {
		explicacao = texto;
	}

	/** A equipe removeu o alvo: o autor pode contestar até 30 dias depois. */
	void remover(Instant agora, Long usuarioId, String usuarioNome, String nota) {
		decidir(Situacao.REMOVIDO, agora, usuarioId, usuarioNome, nota);
		contestavelAte = agora.plus(JANELA_DA_CONTESTACAO);
	}

	/** A equipe pausou as mensagens da pessoa: a denúncia guarda por quanto tempo. Devolve até quando. */
	Instant pausar(PausaDasMensagens tempo) {
		pausa = tempo.id();
		return pausadaAte();
	}

	/** Até quando vale a pausa das mensagens (nulo: não houve). */
	Instant pausadaAte() {
		return PausaDasMensagens.doId(pausa).filter(p -> decididaEm != null).map(p -> p.ate(decididaEm)).orElse(null);
	}

	/** A pausa ainda vale: não passou do prazo e ninguém da equipe liberou. */
	boolean pausada(Instant agora) {
		return situacao == Situacao.REMOVIDO && liberadaEm == null && pausadaAte() != null && pausadaAte().isAfter(agora);
	}

	/** A equipe liberou as mensagens antes do prazo. */
	void liberar(Instant agora, String usuarioNome) {
		liberadaEm = agora;
		liberadaPor = usuarioNome;
	}

	private void decidir(Situacao nova, Instant agora, Long usuarioId, String usuarioNome, String nota) {
		situacao = nova;
		decididaEm = agora;
		decididaPorId = usuarioId;
		decididaPor = usuarioNome;
		notaDaDecisao = nota;
	}

	boolean aberta() {
		return situacao == Situacao.ABERTA;
	}

	/** Removido e ainda dentro do prazo da contestação. */
	boolean contestavel(Instant agora) {
		return situacao == Situacao.REMOVIDO && contestavelAte != null && !agora.isAfter(contestavelAte);
	}

	MotivoDaDenuncia motivo() {
		return MotivoDaDenuncia.doId(motivo).orElse(MotivoDaDenuncia.OUTRO);
	}

	Long getId() {
		return id;
	}

	Alvo getAlvo() {
		return alvo;
	}

	Long getAlvoId() {
		return alvoId;
	}

	String getComunidade() {
		return comunidade;
	}

	Long getAutorId() {
		return autorId;
	}

	Instant getPrazoEm() {
		return prazoEm;
	}

	Instant getCriadaEm() {
		return criadaEm;
	}

	int getPessoas() {
		return pessoas;
	}

	Situacao getSituacao() {
		return situacao;
	}

	Instant getDecididaEm() {
		return decididaEm;
	}

	String getDecididaPor() {
		return decididaPor;
	}

	String getNotaDaDecisao() {
		return notaDaDecisao;
	}

	String getExplicacao() {
		return explicacao;
	}

	String getTrecho() {
		return trecho;
	}

	Instant getContestavelAte() {
		return contestavelAte;
	}

	String getPausa() {
		return pausa;
	}

	Instant getLiberadaEm() {
		return liberadaEm;
	}

	String getLiberadaPor() {
		return liberadaPor;
	}

}
