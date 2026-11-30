package br.com.diagnosticolider.apresentador;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A marca dona do diagnóstico, que assina as apresentações para a diretoria: o nome, a logo e o
 * site. O e-mail e o WhatsApp do encerramento são os de quem apresenta (o usuário logado).
 * Linha única (id = 1), criada pela migração.
 */
@Entity
@Table(name = "apresentador")
class Apresentador {

	static final short ID = 1;

	@Id
	private Short id;

	private String nome;

	private String site;

	@Column(name = "logo_versao")
	private Integer logoVersao;

	@Column(name = "logo_largura")
	private Integer logoLargura;

	@Column(name = "logo_altura")
	private Integer logoAltura;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected Apresentador() {
	}

	String getNome() {
		return nome;
	}

	String getSite() {
		return site;
	}

	Integer getLogoVersao() {
		return logoVersao;
	}

	Integer getLogoLargura() {
		return logoLargura;
	}

	Integer getLogoAltura() {
		return logoAltura;
	}

	void atualizar(String nome, String site, Instant agora) {
		this.nome = nome;
		this.site = site;
		this.atualizadoEm = agora;
	}

	/** Devolve a versão anterior (para apagar o arquivo antigo depois do commit). */
	Integer trocarLogo(int largura, int altura, Instant agora) {
		Integer anterior = logoVersao;
		this.logoVersao = (anterior == null ? 0 : anterior) + 1;
		this.logoLargura = largura;
		this.logoAltura = altura;
		this.atualizadoEm = agora;
		return anterior;
	}

	Integer removerLogo(Instant agora) {
		Integer anterior = logoVersao;
		this.logoVersao = null;
		this.logoLargura = null;
		this.logoAltura = null;
		this.atualizadoEm = agora;
		return anterior;
	}

}
