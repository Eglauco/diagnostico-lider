package br.com.diagnosticolider.conteudos;

import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;

/** Uma aula: o vídeo no Vimeo (id e, no vídeo não listado, o hash), a duração e os materiais de apoio. */
@Entity
@Table(name = "conteudo_aula")
public class Aula {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "modulo_id")
	private Modulo modulo;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false)
	private String nome;

	@Column(nullable = false)
	private String resumo = "";

	@Column(name = "vimeo_id")
	private String vimeoId;

	@Column(name = "vimeo_hash")
	private String vimeoHash;

	@Column(nullable = false)
	private int segundos;

	/** A chave da imagem do vídeo, copiada do Vimeo para a S3 (ArquivosDoCatalogo.caminhoDaMiniatura). */
	@Column(length = 16)
	private String miniatura;

	@OneToMany(mappedBy = "aula", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("ordem")
	private List<Material> materiais = new ArrayList<>();

	protected Aula() {
	}

	Aula(Modulo modulo, int ordem, String nome) {
		this.modulo = modulo;
		this.ordem = ordem;
		this.nome = nome;
	}

	void dados(int ordem, String nome, String resumo, String vimeoId, String vimeoHash, int segundos, String miniatura) {
		this.ordem = ordem;
		this.nome = nome;
		this.resumo = resumo == null ? "" : resumo;
		this.vimeoId = vimeoId;
		this.vimeoHash = vimeoHash;
		this.segundos = Math.max(0, segundos);
		this.miniatura = miniatura;
	}

	/** Uma aula que mudou de módulo no painel (arrastada para outro). */
	void mudarDeModulo(Modulo novo) {
		this.modulo = novo;
	}

	boolean temVideo() {
		return vimeoId != null && !vimeoId.isBlank();
	}

	public Long getId() {
		return id;
	}

	public Modulo getModulo() {
		return modulo;
	}

	public int getOrdem() {
		return ordem;
	}

	public String getNome() {
		return nome;
	}

	public String getResumo() {
		return resumo;
	}

	public String getVimeoId() {
		return vimeoId;
	}

	public String getVimeoHash() {
		return vimeoHash;
	}

	public int getSegundos() {
		return segundos;
	}

	public String getMiniatura() {
		return miniatura;
	}

	public List<Material> getMateriais() {
		return materiais;
	}

}
