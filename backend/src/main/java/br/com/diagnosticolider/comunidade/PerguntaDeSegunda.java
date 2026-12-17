package br.com.diagnosticolider.comunidade;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma pergunta do rodízio da "Pergunta de segunda". ordem: a posição na lista do painel (o rodízio segue esta ordem).
 * Nunca se apaga: a que sai do rodízio fica desativada.
 */
@Entity
@Table(name = "comunidade_pergunta_de_segunda")
class PerguntaDeSegunda {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 300)
	private String texto;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false)
	private boolean ativa;

	protected PerguntaDeSegunda() {
	}

	PerguntaDeSegunda(String texto, int ordem, boolean ativa) {
		this.texto = texto;
		this.ordem = ordem;
		this.ativa = ativa;
	}

	/** O que a equipe salvou no painel: o texto, a posição e se entra no rodízio. */
	void mudar(String texto, int ordem, boolean ativa) {
		this.texto = texto;
		this.ordem = ordem;
		this.ativa = ativa;
	}

	Long getId() {
		return id;
	}

	String getTexto() {
		return texto;
	}

	int getOrdem() {
		return ordem;
	}

	boolean isAtiva() {
		return ativa;
	}

}
