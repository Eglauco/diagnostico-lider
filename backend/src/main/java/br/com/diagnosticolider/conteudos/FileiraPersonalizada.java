package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Uma fileira personalizada da home do portal: o nome (com {nome}, cada líder vê o próprio primeiro
 * nome), uma frase embaixo (opcional), o estilo (numerada: o número grande ao lado do cartaz, como no
 * Top 10) e os conteúdos escolhidos, na ordem. Vive dentro da home: FILEIRA:{id} na lista de fileiras.
 */
@Entity
@Table(name = "conteudo_fileira")
public class FileiraPersonalizada {

	/** Quantos conteúdos cabem numa fileira. */
	static final int MAXIMO_DE_CONTEUDOS = 30;

	/** A numerada vai até 10, como o Top 10 (o portal desenha os números até o 10). */
	static final int MAXIMO_DA_NUMERADA = 10;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private String nome;

	@Column(nullable = false)
	private String frase = "";

	@Column(nullable = false)
	private boolean numerada;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	@ManyToMany
	@JoinTable(name = "conteudo_da_fileira", joinColumns = @JoinColumn(name = "fileira_id"), inverseJoinColumns = @JoinColumn(name = "conteudo_id"))
	@OrderColumn(name = "ordem")
	private List<Conteudo> conteudos = new ArrayList<>();

	protected FileiraPersonalizada() {
	}

	FileiraPersonalizada(Instant agora) {
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	/** Troca tudo de uma vez: o painel manda a fileira inteira ao salvar a home. */
	void dados(String nome, String frase, boolean numerada, List<Conteudo> conteudos, Instant agora) {
		if (numerada && conteudos.size() > MAXIMO_DA_NUMERADA) {
			throw new RegraNegocioException(
					"Uma fileira numerada vai até %d conteúdos, como o Top 10: tire alguns de \"%s\".".formatted(MAXIMO_DA_NUMERADA, nome));
		}
		if (conteudos.size() > MAXIMO_DE_CONTEUDOS) {
			throw new RegraNegocioException("Use até %d conteúdos na fileira \"%s\".".formatted(MAXIMO_DE_CONTEUDOS, nome));
		}
		this.nome = nome;
		this.frase = frase;
		this.numerada = numerada;
		this.conteudos.clear();
		this.conteudos.addAll(conteudos);
		this.atualizadoEm = agora;
	}

	public Long getId() {
		return id;
	}

	public String getNome() {
		return nome;
	}

	public String getFrase() {
		return frase;
	}

	public boolean isNumerada() {
		return numerada;
	}

	public List<Conteudo> getConteudos() {
		return conteudos;
	}

}
