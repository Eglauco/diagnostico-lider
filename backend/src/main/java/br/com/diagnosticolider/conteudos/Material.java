package br.com.diagnosticolider.conteudos;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Um material de apoio de uma aula (PDF, planilha, apresentação), guardado no armazenamento. */
@Entity
@Table(name = "conteudo_material")
public class Material {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "aula_id")
	private Aula aula;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false)
	private String nome;

	/** O caminho no armazenamento (com um número aleatório: o nome nunca se repete). */
	@Column(nullable = false)
	private String arquivo;

	@Column(nullable = false)
	private String tipo;

	@Column(nullable = false)
	private int bytes;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	protected Material() {
	}

	Material(Aula aula, int ordem, String nome, String arquivo, String tipo, int bytes, Instant agora) {
		this.aula = aula;
		this.ordem = ordem;
		this.nome = nome;
		this.arquivo = arquivo;
		this.tipo = tipo;
		this.bytes = bytes;
		this.criadoEm = agora;
	}

	void renomear(String nome) {
		this.nome = nome;
	}

	public Long getId() {
		return id;
	}

	public Aula getAula() {
		return aula;
	}

	public int getOrdem() {
		return ordem;
	}

	public String getNome() {
		return nome;
	}

	public String getArquivo() {
		return arquivo;
	}

	public String getTipo() {
		return tipo;
	}

	public int getBytes() {
		return bytes;
	}

}
