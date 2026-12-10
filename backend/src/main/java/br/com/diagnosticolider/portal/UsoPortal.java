package br.com.diagnosticolider.portal;

import java.io.Serializable;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/**
 * O tempo assistido por uma conta numa hora, num conteúdo, numa aula e num aparelho (portal_uso). Só se lê
 * daqui: a soma de cada aviso do player é um "insert ... on conflict" ({@link UsoPortalRepository#somar}). A
 * aula vazia ("") é o tempo de antes de o player dizer a aula.
 */
@Entity
@Table(name = "portal_uso")
class UsoPortal {

	@EmbeddedId
	private Chave chave;

	@Column(nullable = false)
	private int segundos;

	protected UsoPortal() {
	}

	Long getContaId() {
		return chave.contaId;
	}

	Instant getHora() {
		return chave.hora;
	}

	String getConteudo() {
		return chave.conteudo;
	}

	/** A aula ("a" + id); vazia no tempo de antes de o player dizer a aula. */
	String getAula() {
		return chave.aula;
	}

	UsoNoPortal.Aparelho getAparelho() {
		return chave.aparelho;
	}

	int getSegundos() {
		return segundos;
	}

	@Embeddable
	static class Chave implements Serializable {

		@Column(name = "conta_id")
		private Long contaId;

		private Instant hora;

		@Column(length = 120)
		private String conteudo;

		@Column(length = 60)
		private String aula;

		@Enumerated(EnumType.STRING)
		@Column(length = 10)
		private UsoNoPortal.Aparelho aparelho;

		protected Chave() {
		}

		@Override
		public boolean equals(Object outro) {
			return outro instanceof Chave c && java.util.Objects.equals(contaId, c.contaId) && java.util.Objects.equals(hora, c.hora)
					&& java.util.Objects.equals(conteudo, c.conteudo) && java.util.Objects.equals(aula, c.aula) && aparelho == c.aparelho;
		}

		@Override
		public int hashCode() {
			return java.util.Objects.hash(contaId, hora, conteudo, aula, aparelho);
		}

	}

}
