package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Um pedido da Store (o número é o id). O nome, o preço e as etapas ficam como estavam no dia da troca: o
 * painel pode mudar o item depois sem mudar o que o líder trocou.
 */
@Entity
@Table(name = "loja_pedido")
class PedidoDaLoja {

	enum Situacao {
		ABERTO, CONCLUIDO, CANCELADO, RECUSADO
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(name = "item_id", nullable = false)
	private Long itemId;

	@Column(name = "item_nome", nullable = false, length = 120)
	private String itemNome;

	@Column(nullable = false)
	private int preco;

	@Column(nullable = false)
	private String etapas;

	@Column(nullable = false)
	private int etapa;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private Situacao situacao;

	@Column(name = "aguarda_aprovacao", nullable = false)
	private boolean aguardaAprovacao;

	@Column(name = "opcao_id")
	private Long opcaoId;

	@Column(name = "opcao_texto", length = 200)
	private String opcaoTexto;

	@Column(name = "escolha_texto", length = 500)
	private String escolhaTexto;

	private Integer exemplar;

	@Column(name = "endereco_nome", length = 120)
	private String enderecoNome;

	@Column(name = "endereco_cep", length = 9)
	private String enderecoCep;

	@Column(name = "endereco_rua", length = 160)
	private String enderecoRua;

	@Column(name = "endereco_numero", length = 20)
	private String enderecoNumero;

	@Column(name = "endereco_complemento", length = 80)
	private String enderecoComplemento;

	@Column(name = "endereco_bairro", length = 80)
	private String enderecoBairro;

	@Column(name = "endereco_cidade", length = 80)
	private String enderecoCidade;

	@Column(name = "endereco_uf", length = 2)
	private String enderecoUf;

	@Column(name = "endereco_apagado_em")
	private Instant enderecoApagadoEm;

	@Column(length = 60)
	private String rastreio;

	@Column(name = "previsto_em")
	private Instant previstoEm;

	/** Quando saiu o lembrete da turma (o link da sala, um dia antes). */
	@Column(name = "lembrete_em")
	private Instant lembreteEm;

	/** Quando saiu o lembrete da hora. */
	@Column(name = "lembrete_da_hora_em")
	private Instant lembreteDaHoraEm;

	/** O código do arquivo de agenda, que abre sem senha. */
	@Column(nullable = false)
	private UUID agenda;

	/** A data de antes, quando a equipe mudou a turma (nulo: não mudou). */
	@Column(name = "opcao_antes", length = 200)
	private String opcaoAntes;

	@Column(nullable = false)
	private int remarcacoes;

	@Column(name = "feito_em", nullable = false)
	private Instant feitoEm;

	@Column(name = "concluido_em")
	private Instant concluidoEm;

	@Column(name = "cancelado_em")
	private Instant canceladoEm;

	@Column(length = 300)
	private String motivo;

	protected PedidoDaLoja() {
	}

	PedidoDaLoja(Long contaId, ItemDaLoja item, boolean aguardaAprovacao, Instant agora) {
		this.contaId = contaId;
		this.itemId = item.getId();
		this.itemNome = item.getNome();
		this.preco = item.getPreco();
		this.etapas = item.getEtapasTexto();
		this.etapa = 0;
		this.situacao = Situacao.ABERTO;
		this.aguardaAprovacao = aguardaAprovacao;
		this.feitoEm = agora;
		this.agenda = UUID.randomUUID();
	}

	void escolher(Long opcaoId, String opcaoTexto, String escolhaTexto, Integer exemplar) {
		this.opcaoId = opcaoId;
		this.opcaoTexto = opcaoTexto;
		this.escolhaTexto = escolhaTexto;
		this.exemplar = exemplar;
	}

	void entregarEm(Endereco e) {
		this.enderecoNome = e.nome();
		this.enderecoCep = e.cep();
		this.enderecoRua = e.rua();
		this.enderecoNumero = e.numero();
		this.enderecoComplemento = e.complemento();
		this.enderecoBairro = e.bairro();
		this.enderecoCidade = e.cidade();
		this.enderecoUf = e.uf();
	}

	/** O endereço de entrega (nulo: o item não é físico ou o endereço já foi apagado). */
	Endereco getEndereco() {
		if (enderecoRua == null) {
			return null;
		}
		return new Endereco(enderecoNome, enderecoCep, enderecoRua, enderecoNumero, enderecoComplemento, enderecoBairro,
				enderecoCidade, enderecoUf);
	}

	/** Apaga o endereço (90 dias depois da entrega ou do cancelamento): fica só a cidade, para o histórico. */
	void apagarEndereco(Instant agora) {
		this.enderecoNome = null;
		this.enderecoCep = null;
		this.enderecoRua = null;
		this.enderecoNumero = null;
		this.enderecoComplemento = null;
		this.enderecoBairro = null;
		this.enderecoApagadoEm = agora;
	}

	List<String> getEtapas() {
		return ItemDaLoja.linhas(etapas);
	}

	int ultimaEtapa() {
		return getEtapas().size() - 1;
	}

	boolean isAberto() {
		return situacao == Situacao.ABERTO;
	}

	/** Os créditos voltam (cancelamento ou recusa): o pedido não conta mais para vagas, estoque e limites. */
	boolean isDesfeito() {
		return situacao == Situacao.CANCELADO || situacao == Situacao.RECUSADO;
	}

	void aprovar() {
		this.aguardaAprovacao = false;
	}

	/** Passa para a etapa seguinte; a última conclui o pedido. */
	void avancar(Instant agora) {
		if (etapa < ultimaEtapa()) {
			etapa++;
		}
		if (etapa >= ultimaEtapa()) {
			situacao = Situacao.CONCLUIDO;
			concluidoEm = agora;
			previstoEm = null;
		}
	}

	/** Os itens que abrem na hora já nascem concluídos. */
	void concluirNaHora(Instant agora) {
		this.etapa = ultimaEtapa();
		this.situacao = Situacao.CONCLUIDO;
		this.concluidoEm = agora;
	}

	void cancelar(Instant agora, String motivo) {
		this.situacao = Situacao.CANCELADO;
		this.canceladoEm = agora;
		this.motivo = motivo;
		this.aguardaAprovacao = false;
		this.previstoEm = null;
	}

	void recusar(Instant agora, String motivo) {
		this.situacao = Situacao.RECUSADO;
		this.canceladoEm = agora;
		this.motivo = motivo;
		this.aguardaAprovacao = false;
		this.previstoEm = null;
	}

	void mudarRastreio(String rastreio) {
		this.rastreio = rastreio;
	}

	void prever(Instant previsto) {
		this.previstoEm = previsto;
	}

	void lembrar(Instant agora) {
		this.lembreteEm = agora;
	}

	void lembrarDaHora(Instant agora) {
		this.lembreteDaHoraEm = agora;
	}

	/** A equipe mudou a data da turma: o pedido guarda a de antes, e os lembretes valem para a nova. */
	void remarcar(String opcaoTexto) {
		this.opcaoAntes = this.opcaoTexto;
		this.opcaoTexto = opcaoTexto;
		this.remarcacoes++;
		this.lembreteEm = null;
		this.lembreteDaHoraEm = null;
	}

	/** O encontro aconteceu: o pedido vai direto para a última etapa. */
	void realizar(Instant agora) {
		concluirNaHora(agora);
		this.previstoEm = null;
	}

	Long getId() {
		return id;
	}

	String getNumero() {
		return String.valueOf(id);
	}

	Long getContaId() {
		return contaId;
	}

	Long getItemId() {
		return itemId;
	}

	String getItemNome() {
		return itemNome;
	}

	int getPreco() {
		return preco;
	}

	int getEtapa() {
		return etapa;
	}

	Situacao getSituacao() {
		return situacao;
	}

	boolean isAguardaAprovacao() {
		return aguardaAprovacao;
	}

	Long getOpcaoId() {
		return opcaoId;
	}

	String getOpcaoTexto() {
		return opcaoTexto;
	}

	String getEscolhaTexto() {
		return escolhaTexto;
	}

	Integer getExemplar() {
		return exemplar;
	}

	Instant getLembreteEm() {
		return lembreteEm;
	}

	UUID getAgenda() {
		return agenda;
	}

	String getOpcaoAntes() {
		return opcaoAntes;
	}

	int getRemarcacoes() {
		return remarcacoes;
	}

	boolean isRemarcado() {
		return remarcacoes > 0;
	}

	String getEnderecoCidade() {
		return enderecoCidade;
	}

	String getEnderecoUf() {
		return enderecoUf;
	}

	Instant getEnderecoApagadoEm() {
		return enderecoApagadoEm;
	}

	String getRastreio() {
		return rastreio;
	}

	Instant getPrevistoEm() {
		return previstoEm;
	}

	Instant getFeitoEm() {
		return feitoEm;
	}

	Instant getConcluidoEm() {
		return concluidoEm;
	}

	Instant getCanceladoEm() {
		return canceladoEm;
	}

	String getMotivo() {
		return motivo;
	}

}
