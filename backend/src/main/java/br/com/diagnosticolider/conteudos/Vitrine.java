package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** A home do Portal do Líder (uma linha só): o conteúdo em destaque no topo e as fileiras, na ordem. */
@Entity
@Table(name = "conteudo_vitrine")
public class Vitrine {

	public static final int UNICA = 1;

	@Id
	private Integer id;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "destaque_id")
	private Conteudo destaque;

	@Column(name = "destaque_frase", nullable = false)
	private String destaqueFrase = "";

	@Convert(converter = ListaDeLinhas.class)
	@Column(nullable = false)
	private List<String> fileiras = new ArrayList<>();

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected Vitrine() {
	}

	void dados(Conteudo destaque, String frase, List<String> fileiras, Instant agora) {
		this.destaque = destaque;
		this.destaqueFrase = frase == null ? "" : frase;
		this.fileiras = new ArrayList<>(fileiras);
		this.atualizadoEm = agora;
	}

	public Conteudo getDestaque() {
		return destaque;
	}

	public String getDestaqueFrase() {
		return destaqueFrase;
	}

	public List<String> getFileiras() {
		return fileiras;
	}

}
