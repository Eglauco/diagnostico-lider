package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.EnumSet;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * As escolhas de avisos e e-mails de uma conta do Portal do Líder. Sem linha, vale o padrão: o resumo
 * semanal ligado e tudo no sino. O token é a chave dos links de descadastro do e-mail (aleatório, sem
 * prazo): quem tem o link só liga e desliga o resumo desta conta.
 */
@Entity
@Table(name = "portal_preferencia")
class PreferenciaPortal {

	/** Por onde o resumo semanal foi ligado ou desligado. */
	enum Origem {
		PREFERENCIAS, LINK, UM_CLIQUE, SPAM, DEVOLUCAO
	}

	@Id
	@Column(name = "conta_id")
	private Long contaId;

	@Column(name = "resumo_semanal", nullable = false)
	private boolean resumoSemanal;

	@Column(name = "resumo_mudou_em")
	private Instant resumoMudouEm;

	@Enumerated(EnumType.STRING)
	@Column(name = "resumo_mudou_por", length = 20)
	private Origem resumoMudouPor;

	@Column(name = "resumo_confirmado_em")
	private Instant resumoConfirmadoEm;

	@Column(name = "sino_sem", nullable = false, length = 200)
	private String sinoSem;

	@Column(name = "push_sem", nullable = false, length = 200)
	private String pushSem;

	@Column(nullable = false, length = 64, unique = true)
	private String token;

	@Column(name = "vistos_em")
	private Instant vistosEm;

	@Column(name = "criada_em", nullable = false)
	private Instant criadaEm;

	protected PreferenciaPortal() {
	}

	PreferenciaPortal(Long contaId, String token, Instant agora) {
		this.contaId = contaId;
		this.resumoSemanal = true;
		this.sinoSem = "";
		this.pushSem = "";
		this.token = token;
		this.criadaEm = agora;
	}

	/** Liga ou desliga o resumo semanal. Devolve se mudou. */
	boolean resumo(boolean ligado, Origem por, Instant agora) {
		if (resumoSemanal == ligado) {
			return false;
		}
		resumoSemanal = ligado;
		resumoMudouEm = agora;
		resumoMudouPor = por;
		if (ligado) {
			resumoConfirmadoEm = agora;
		}
		return true;
	}

	/** A pessoa disse que quer continuar recebendo o resumo. */
	void confirmarResumo(Instant agora) {
		resumoConfirmadoEm = agora;
	}

	/** As categorias que não aparecem no sino (as essenciais aparecem sempre). */
	Set<TipoDeAviso.Categoria> semNoSino() {
		if (sinoSem == null || sinoSem.isBlank()) {
			return EnumSet.noneOf(TipoDeAviso.Categoria.class);
		}
		Set<TipoDeAviso.Categoria> sem = EnumSet.noneOf(TipoDeAviso.Categoria.class);
		Arrays.stream(sinoSem.split(","))
			.map(String::strip)
			.filter(s -> !s.isEmpty())
			.forEach(s -> {
				try {
					TipoDeAviso.Categoria c = TipoDeAviso.Categoria.valueOf(s);
					if (c.opcional()) {
						sem.add(c);
					}
				}
				catch (IllegalArgumentException e) {
					// Uma categoria que não existe mais: fica de fora.
				}
			});
		return sem;
	}

	void semNoSino(Set<TipoDeAviso.Categoria> categorias) {
		this.sinoSem = categorias.stream()
			.filter(TipoDeAviso.Categoria::opcional)
			.sorted()
			.map(Enum::name)
			.collect(Collectors.joining(","));
	}

	/** Os assuntos que não tocam o celular (o app Liderança Adulta). */
	Set<AssuntoDoPush> semNoCelular() {
		return assuntos(pushSem);
	}

	void semNoCelular(Collection<AssuntoDoPush> assuntos) {
		this.pushSem = assuntos.stream().distinct().sorted().map(Enum::name).collect(Collectors.joining(","));
	}

	/** Os assuntos escritos na coluna ("COMUNIDADE,LOJA"); um que não existe mais fica de fora. */
	static Set<AssuntoDoPush> assuntos(String nomes) {
		Set<AssuntoDoPush> lidos = EnumSet.noneOf(AssuntoDoPush.class);
		if (nomes != null) {
			Arrays.stream(nomes.split(",")).map(String::strip).map(AssuntoDoPush::doNome).filter(Objects::nonNull).forEach(lidos::add);
		}
		return lidos;
	}

	/** Abriu o sino: o contador zera (os avisos continuam não lidos). */
	void viu(Instant agora) {
		vistosEm = agora;
	}

	Long getContaId() {
		return contaId;
	}

	boolean isResumoSemanal() {
		return resumoSemanal;
	}

	Instant getResumoMudouEm() {
		return resumoMudouEm;
	}

	Origem getResumoMudouPor() {
		return resumoMudouPor;
	}

	Instant getResumoConfirmadoEm() {
		return resumoConfirmadoEm;
	}

	String getToken() {
		return token;
	}

	Instant getVistosEm() {
		return vistosEm;
	}

}
