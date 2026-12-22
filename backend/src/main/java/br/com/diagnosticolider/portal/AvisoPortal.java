package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Objects;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Um aviso no sino de uma conta do Portal do Líder. O assunto (chave) é único por conta: o mesmo aviso
 * não aparece duas vezes, e o que a pessoa removeu não volta. Ver {@link TipoDeAviso}.
 */
@Entity
@Table(name = "portal_aviso")
class AvisoPortal {

	enum QuemOcultou {
		PESSOA, SISTEMA
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private TipoDeAviso tipo;

	@Column(nullable = false, length = 200)
	private String chave;

	@Column(nullable = false, length = 200)
	private String titulo;

	@Column(nullable = false, length = 600)
	private String texto;

	@Column(length = 500)
	private String link;

	@Column(length = 120)
	private String conteudo;

	@Column(nullable = false)
	private Instant quando;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "lido_em")
	private Instant lidoEm;

	@Column(name = "oculto_em")
	private Instant ocultoEm;

	@Enumerated(EnumType.STRING)
	@Column(name = "oculto_por", length = 10)
	private QuemOcultou ocultoPor;

	@Column(name = "expira_em")
	private Instant expiraEm;

	/** Quando a pessoa pediu para lembrar depois (nulo: nunca): o lembrete também toca o celular. */
	@Column(name = "adiado_em")
	private Instant adiadoEm;

	protected AvisoPortal() {
	}

	/** Para os testes (no sistema, o aviso nasce pelo {@link AvisoPortalRepository#criar}). */
	AvisoPortal(Long contaId, ProdutoresDeAvisos.Desejado d, Instant quando, Instant agora) {
		this.contaId = contaId;
		this.tipo = d.tipo();
		this.chave = d.chave();
		this.titulo = d.titulo();
		this.texto = d.texto();
		this.link = d.link();
		this.conteudo = d.conteudo();
		this.quando = quando;
		this.criadoEm = agora;
		this.expiraEm = d.tipo().validade() == null ? null : quando.plus(d.tipo().validade());
	}

	/** O texto do assunto mudou (a data da estreia, o nome do conteúdo): troca sem mexer no lido. */
	boolean atualizar(ProdutoresDeAvisos.Desejado d) {
		if (Objects.equals(titulo, d.titulo()) && Objects.equals(texto, d.texto()) && Objects.equals(link, d.link())
				&& Objects.equals(conteudo, d.conteudo())) {
			return false;
		}
		this.titulo = d.titulo();
		this.texto = d.texto();
		this.link = d.link();
		this.conteudo = d.conteudo();
		return true;
	}

	/** O assunto se resolveu sozinho (o certificado foi aberto, o conteúdo começou). */
	void resolver(Instant agora) {
		switch (tipo.aoResolver()) {
			case MARCAR_LIDO -> marcarLido(agora);
			case OCULTAR -> ocultar(QuemOcultou.SISTEMA, agora);
			case NADA -> {
			}
		}
	}

	void marcarLido(Instant agora) {
		if (lidoEm == null) {
			lidoEm = agora;
		}
	}

	void marcarNaoLido() {
		lidoEm = null;
	}

	void ocultar(QuemOcultou quem, Instant agora) {
		if (ocultoEm == null) {
			ocultoEm = agora;
			ocultoPor = quem;
		}
	}

	/** Desfaz o "Remover" da pessoa (o que o sistema tirou do sino não volta por aqui). */
	boolean restaurar() {
		if (ocultoPor != QuemOcultou.PESSOA) {
			return false;
		}
		ocultoEm = null;
		ocultoPor = null;
		return true;
	}

	/**
	 * Adia: o aviso some e volta na hora pedida como novo e não lido, no alto da lista. Só o que é da
	 * pessoa (as novidades do portal não têm por que voltar).
	 */
	void adiar(Instant ate, Instant agora) {
		quando = ate;
		lidoEm = null;
		adiadoEm = agora;
	}

	/** Está no sino agora: não foi ocultado, já chegou a hora dele e não venceu. */
	boolean visivel(Instant agora) {
		return ocultoEm == null && !quando.isAfter(agora) && (expiraEm == null || expiraEm.isAfter(agora));
	}

	/** Novo para o contador: entrou no sino (ou chegou a hora dele) depois da última vez que a pessoa abriu o sino. */
	boolean novoDesde(Instant vistosEm) {
		Instant chegou = quando.isAfter(criadoEm) ? quando : criadoEm;
		return vistosEm == null || chegou.isAfter(vistosEm);
	}

	boolean venceu(Instant agora) {
		return expiraEm != null && !expiraEm.isAfter(agora);
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	TipoDeAviso getTipo() {
		return tipo;
	}

	String getChave() {
		return chave;
	}

	String getTitulo() {
		return titulo;
	}

	String getTexto() {
		return texto;
	}

	String getLink() {
		return link;
	}

	String getConteudo() {
		return conteudo;
	}

	Instant getQuando() {
		return quando;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	Instant getLidoEm() {
		return lidoEm;
	}

	Instant getOcultoEm() {
		return ocultoEm;
	}

	QuemOcultou getOcultoPor() {
		return ocultoPor;
	}

	Instant getExpiraEm() {
		return expiraEm;
	}

}
