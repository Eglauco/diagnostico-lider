package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * O plantão das denúncias graves (uma linha só): os e-mails de quem da equipe recebe o aviso na hora, a titular e a
 * substituta.
 */
@Entity
@Table(name = "comunidade_plantao")
@DynamicUpdate
class PlantaoDaComunidade {

	static final int UNICO = 1;

	@Id
	private Integer id;

	@Column(name = "titular_email", length = 254)
	private String titularEmail;

	@Column(name = "substituta_email", length = 254)
	private String substitutaEmail;

	@Column(name = "alterado_em")
	private Instant alteradoEm;

	@Column(name = "alterado_por", length = 120)
	private String alteradoPor;

	protected PlantaoDaComunidade() {
	}

	/** Para os testes (no sistema, a linha nasce na migração). */
	PlantaoDaComunidade(String titularEmail, String substitutaEmail) {
		this.id = UNICO;
		this.titularEmail = titularEmail;
		this.substitutaEmail = substitutaEmail;
	}

	void trocar(String titular, String substituta, Instant agora, String quem) {
		titularEmail = titular;
		substitutaEmail = substituta;
		alteradoEm = agora;
		alteradoPor = quem;
	}

	/** Para quem o aviso vai: a titular e a substituta (sem repetir e sem vazios). */
	List<String> destinatarios() {
		List<String> para = new ArrayList<>();
		if (titularEmail != null && !titularEmail.isBlank()) {
			para.add(titularEmail);
		}
		if (substitutaEmail != null && !substitutaEmail.isBlank() && !substitutaEmail.equalsIgnoreCase(titularEmail)) {
			para.add(substitutaEmail);
		}
		return para;
	}

	String getTitularEmail() {
		return titularEmail;
	}

	String getSubstitutaEmail() {
		return substitutaEmail;
	}

}
