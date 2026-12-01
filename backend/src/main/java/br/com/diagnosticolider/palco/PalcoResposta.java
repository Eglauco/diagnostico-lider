package br.com.diagnosticolider.palco;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import br.com.diagnosticolider.questionario.FaixaResultado;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.Table;

/**
 * Uma resposta da plateia num palco, sem nome nem contato. O celular guarda o id: responder de
 * novo nele troca a resposta, e a pessoa conta uma vez. As escolhas ficam por pergunta (pergunta →
 * opção).
 */
@Entity
@Table(name = "palco_resposta")
public class PalcoResposta {

	@Id
	private UUID id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "palco_id")
	private Palco palco;

	@Column(nullable = false)
	private int pontuacao;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "faixa_id")
	private FaixaResultado faixa;

	@Column(name = "respondido_em", nullable = false)
	private Instant respondidoEm;

	@Column(nullable = false)
	private int vezes;

	@ElementCollection(fetch = FetchType.LAZY)
	@CollectionTable(name = "palco_resposta_opcao", joinColumns = @JoinColumn(name = "resposta_id"))
	@MapKeyColumn(name = "pergunta_id")
	@Column(name = "opcao_id")
	private Map<Long, Long> escolhas = new HashMap<>();

	protected PalcoResposta() {
	}

	PalcoResposta(Palco palco, Instant agora) {
		this.id = UUID.randomUUID();
		this.palco = palco;
		this.respondidoEm = agora;
	}

	/** Grava (ou troca) a resposta. */
	void responder(int pontuacao, FaixaResultado faixa, Map<Long, Long> escolhas, Instant agora) {
		this.pontuacao = pontuacao;
		this.faixa = faixa;
		this.escolhas.clear();
		this.escolhas.putAll(escolhas);
		this.respondidoEm = agora;
		this.vezes++;
	}

	public UUID getId() {
		return id;
	}

	public Palco getPalco() {
		return palco;
	}

	public int getPontuacao() {
		return pontuacao;
	}

	public FaixaResultado getFaixa() {
		return faixa;
	}

	public Instant getRespondidoEm() {
		return respondidoEm;
	}

	public int getVezes() {
		return vezes;
	}

	public Map<Long, Long> getEscolhas() {
		return escolhas;
	}

}
