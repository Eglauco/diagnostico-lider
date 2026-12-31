package br.com.diagnosticolider.conteudos;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * Uma imagem de um conteúdo na S3: a versão, que vai no nome do arquivo, e o tamanho da maior. Zero: nunca houve uma; negativa: foi tirada. A
 * versão só sobe, e um endereço antigo nunca volta a valer.
 */
@Embeddable
class ImagemGuardada {

	@Column(nullable = false)
	private int versao;

	private Integer largura;

	private Integer altura;

	boolean tem() {
		return versao > 0;
	}

	int proximaVersao() {
		return Math.abs(versao) + 1;
	}

	/** Passa para a próxima versão. Devolve a que saiu (nula: não havia imagem). */
	Integer trocar(int largura, int altura) {
		Integer anterior = tem() ? versao : null;
		this.versao = proximaVersao();
		this.largura = largura;
		this.altura = altura;
		return anterior;
	}

	/** Tira a imagem. Devolve a versão que saiu (nula: não havia). */
	Integer tirar() {
		Integer anterior = tem() ? versao : null;
		if (anterior != null) {
			versao = -versao;
		}
		largura = null;
		altura = null;
		return anterior;
	}

	int getVersao() {
		return versao;
	}

	Integer getLargura() {
		return largura;
	}

	Integer getAltura() {
		return altura;
	}

}
