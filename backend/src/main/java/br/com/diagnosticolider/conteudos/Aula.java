package br.com.diagnosticolider.conteudos;

import java.util.ArrayList;
import java.util.List;

import br.com.diagnosticolider.conteudos.videos.Video;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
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

/** Uma aula: o vídeo, a duração e os materiais de apoio. */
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

	/** Nulo: a aula ainda não tem vídeo. */
	@Embedded
	@AttributeOverride(name = "provedor", column = @Column(name = "video_provedor", length = 10))
	@AttributeOverride(name = "ref", column = @Column(name = "video_ref", length = 40))
	@AttributeOverride(name = "chave", column = @Column(name = "video_chave", length = 60))
	private Video video;

	@Column(nullable = false)
	private int segundos;

	/** A chave da imagem do vídeo, copiada para a S3 (ArquivosDoCatalogo.caminhoDaMiniatura). */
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

	void dados(int ordem, String nome, String resumo, Video video, int segundos, String miniatura) {
		this.ordem = ordem;
		this.nome = nome;
		this.resumo = resumo == null ? "" : resumo;
		this.video = video;
		this.segundos = Math.max(0, segundos);
		this.miniatura = miniatura;
	}

	/** Uma aula que mudou de módulo no painel (arrastada para outro). */
	void mudarDeModulo(Modulo novo) {
		this.modulo = novo;
	}

	boolean temVideo() {
		return video != null;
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

	public Video getVideo() {
		return video;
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
