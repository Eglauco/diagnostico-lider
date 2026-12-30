package br.com.diagnosticolider.conteudos;

import java.time.Instant;

import br.com.diagnosticolider.conteudos.videos.Video;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * Um clipe de um conteúdo: um vídeo curto em pé (9:16), que passa na tela Clipes do app. A frase é opcional
 * (vazia: o app mostra o resumo do conteúdo).
 */
@Entity
@Table(name = "conteudo_clipe")
public class Clipe {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "conteudo_id")
	private Conteudo conteudo;

	@Column(nullable = false)
	private int ordem;

	@Embedded
	@AttributeOverride(name = "provedor", column = @Column(name = "video_provedor", length = 10, nullable = false))
	@AttributeOverride(name = "ref", column = @Column(name = "video_ref", length = 40, nullable = false))
	@AttributeOverride(name = "chave", column = @Column(name = "video_chave", length = 60))
	private Video video;

	@Column(nullable = false)
	private int segundos;

	@Column(nullable = false, length = 200)
	private String frase = "";

	/** A chave da imagem do vídeo, copiada para a S3 (ArquivosDoCatalogo.caminhoDoClipe). */
	@Column(length = 16)
	private String miniatura;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	protected Clipe() {
	}

	Clipe(Conteudo conteudo, int ordem, Video video, int segundos, String frase, String miniatura, Instant agora) {
		this.conteudo = conteudo;
		this.ordem = ordem;
		this.video = video;
		this.segundos = segundos;
		this.frase = frase;
		this.miniatura = miniatura;
		this.criadoEm = agora;
	}

	void ordem(int ordem) {
		this.ordem = ordem;
	}

	void frase(String frase) {
		this.frase = frase;
	}

	public Long getId() {
		return id;
	}

	public Conteudo getConteudo() {
		return conteudo;
	}

	public int getOrdem() {
		return ordem;
	}

	public Video getVideo() {
		return video;
	}

	public int getSegundos() {
		return segundos;
	}

	public String getFrase() {
		return frase;
	}

	public String getMiniatura() {
		return miniatura;
	}

}
