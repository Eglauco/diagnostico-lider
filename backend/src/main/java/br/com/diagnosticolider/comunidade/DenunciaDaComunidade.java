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
 * Uma denúncia de um post, de uma resposta ou de um perfil: uma só por alvo aberto, somando quem denuncia depois
 * (pessoas). O motivo é o mais grave de quem denunciou e o prazo, o desse motivo contado de quando ele chegou (o mais
 * cedo vale). A equipe decide: MANTIDO (o alvo volta, se estava escondido) ou REMOVIDO (o autor pode contestar por 24
 * horas). Nasce pelo banco ({@link ConsultasDaModeracao#abrirDenuncia}): duas pessoas ao mesmo tempo abrem uma só.
 */
@Entity
@Table(name = "comunidade_denuncia")
@DynamicUpdate
class DenunciaDaComunidade {

	/** O autor pode contestar uma remoção até 24 horas depois da decisão. */
	static final Duration JANELA_DA_CONTESTACAO = Duration.ofHours(24);

	enum Alvo {
		POST, RESPOSTA, PERFIL;

		/** Como a API do portal escreve: "post", "resposta" ou "perfil". */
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

	@Column(name = "autor_id", nullable = false)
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

	@Column(nullable = false, length = 300)
	private String trecho;

	@Column(name = "contestavel_ate")
	private Instant contestavelAte;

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

	/** A equipe removeu o alvo: o autor pode contestar até 24 horas depois. */
	void remover(Instant agora, Long usuarioId, String usuarioNome, String nota) {
		decidir(Situacao.REMOVIDO, agora, usuarioId, usuarioNome, nota);
		contestavelAte = agora.plus(JANELA_DA_CONTESTACAO);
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

	/** Removido e ainda dentro das 24 horas da contestação. */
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

	String getTrecho() {
		return trecho;
	}

	Instant getContestavelAte() {
		return contestavelAte;
	}

}
