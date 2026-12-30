package br.com.diagnosticolider.planos;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.compartilhado.TextoEscrito;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Compra;
import br.com.diagnosticolider.pagamentos.FalhaNoProvedor;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;
import br.com.diagnosticolider.planos.Assinatura.Aceite;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.BancoDosPlanos.Plano;
import br.com.diagnosticolider.planos.BancoDosPlanos.Preco;
import br.com.diagnosticolider.planos.PlanosDtos.AbrirCompra;
import br.com.diagnosticolider.planos.PlanosDtos.CompraAberta;
import br.com.diagnosticolider.planos.PlanosDtos.Comprovacao;
import br.com.diagnosticolider.planos.PlanosDtos.Comprovada;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A assinatura feita dentro do app. Quem cobra é a loja de aplicativos do aparelho, e o app traz o comprovante: ele só vira acesso depois de a
 * própria loja confirmar. "Restaurar compras" traz os mesmos comprovantes de novo, e nada acontece duas vezes.
 */
@Service
class ComprasNaLoja {

	private static final Logger log = LoggerFactory.getLogger(ComprasNaLoja.class);

	private static final int MAIOR_FRASE = 600;

	private final AssinaturasDoLider doLider;

	private final VendaDosPlanos venda;

	private final Provedores provedores;

	private final BancoDosPlanos planos;

	private final BancoDasAssinaturas assinaturas;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final TransactionTemplate transacao;

	private final Clock clock;

	ComprasNaLoja(AssinaturasDoLider doLider, VendaDosPlanos venda, Provedores provedores, BancoDosPlanos planos, BancoDasAssinaturas assinaturas,
			AcompanhamentoDasAssinaturas acompanhamento, TransactionTemplate transacao, Clock clock) {
		this.doLider = doLider;
		this.venda = venda;
		this.provedores = provedores;
		this.planos = planos;
		this.assinaturas = assinaturas;
		this.acompanhamento = acompanhamento;
		this.transacao = transacao;
		this.clock = clock;
	}

	/** A pessoa tocou em assinar: abre a assinatura daqui, e o código dela vai com a compra até a loja. */
	CompraAberta abrir(PortalService.Pessoa p, String qual, AbrirCompra pedido, String ip, String navegador) {
		LojaDeAplicativos loja = venda.loja(qual).orElseThrow(() -> RegraNegocioException.conflito("Ainda não dá para assinar pelo app. Tente mais tarde."));
		AssinaturasDoLider.exigirOsTermos(p);
		Plano plano = planos.pago();
		Preco preco = (pedido.preco() == null ? Optional.<Preco>empty() : planos.precoAVenda(pedido.preco())).filter(x -> x.planoId() == plano.id())
			.orElseThrow(() -> RegraNegocioException.conflito("O plano mudou. Feche esta tela e abra de novo."));
		String frase = TextoEscrito.numaLinha(pedido.aceite());
		if (frase.isEmpty()) {
			throw new RegraNegocioException("Falta o preço que a loja mostrou.").noCampo("aceite");
		}
		doLider.exigirQueFalteOPlano(p);
		Assinatura a = transacao.execute(
				t -> doLider.abrir(p, plano, preco, loja, TextoEscrito.cortado(frase, MAIOR_FRASE), pedido.conteudo(), ip, navegador));
		return new CompraAberta(a.codigo, loja.produto(preco.periodo()));
	}

	/** O app trouxe um comprovante: a compra de agora ou, em "Restaurar compras", uma de antes. */
	Comprovada comprovar(PortalService.Pessoa p, String qual, String comprovante) {
		LojaDeAplicativos loja = provedores.loja(qual).orElseThrow(() -> new NaoEncontradoException("Este servidor não vende por esta loja."));
		try {
			Compra compra = loja.comprovar(comprovante).orElse(null);
			if (compra == null) {
				return new Comprovada(Comprovacao.DESCONHECIDA, null, doLider.meu(p, qual));
			}
			boolean vale = loja.consultar(compra.de()).filter(ComprasNaLoja::vale).isPresent();
			Long id = transacao.execute(t -> trazer(p, loja, compra, vale));
			if (id == null) {
				return new Comprovada(Comprovacao.DE_OUTRA_CONTA, null, doLider.meu(p, qual));
			}
			Assinatura a = acompanhamento.conferir(id);
			return new Comprovada(situacao(a), a.veioDe, doLider.meu(p, qual));
		}
		catch (FalhaNoProvedor e) {
			log.warn("A loja {} não confirmou uma compra: {}", qual, e.getMessage());
			throw RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE,
					"Ainda não deu para confirmar a compra com a loja. Se você já pagou, o plano abre sozinho em alguns minutos.");
		}
	}

	private static boolean vale(Retrato r) {
		return r.situacao() == Retrato.Situacao.EM_DIA && Assinatura.ultimoPagamento(r.cobrancas()) != CobrancaNoProvedor.Situacao.DEVOLVIDA;
	}

	private Comprovacao situacao(Assinatura a) {
		if (a.estado.valendo() || a.contaId != null && assinaturas.valendo(a.contaId).isPresent()) {
			return Comprovacao.VALENDO;
		}
		return a.estado == Estado.PENDENTE ? Comprovacao.ESPERANDO : Comprovacao.ACABOU;
	}

	/**
	 * Um aviso fala de uma compra que o app ainda não trouxe: ele fechou, ou a internet caiu logo depois do pagamento. A própria compra diz de
	 * qual assinatura daqui ela é. Sem isto, o plano não abriria, e o Google devolveria o dinheiro depois de 3 dias sem a entrega. Vazio: não é
	 * de ninguém daqui. Fala com a loja: fora de transação.
	 */
	Optional<Assinatura> doAviso(String qual, String comprovante) {
		LojaDeAplicativos loja = provedores.loja(qual).orElse(null);
		Compra compra = loja == null || comprovante == null ? null : loja.comprovar(comprovante).orElse(null);
		return compra == null ? Optional.empty() : Optional.ofNullable(transacao.execute(t -> ligar(loja, compra)));
	}

	private Assinatura ligar(LojaDeAplicativos loja, Compra compra) {
		// Quem volta a assinar pela página da loja não passa pelo app: a compra só diz qual ela continua, e a dona é a mesma.
		Assinatura achada = daqui(loja, compra.de()).or(() -> daqui(loja, new Referencias(null, null, compra.anterior(), null))).orElse(null);
		if (achada == null) {
			return null;
		}
		if (achada.contaId != null) {
			assinaturas.travarConta(achada.contaId);
		}
		// De novo, agora com a conta travada: o app pode ter acabado de trazer o comprovante.
		Instant agora = clock.instant();
		Assinatura a = daqui(loja, compra.de()).flatMap(x -> assinaturas.travar(x.id)).orElse(null);
		if (a == null && achada.contaId == null) {
			return null;
		}
		a = a == null ? deFora(achada.contaId, achada.teste, loja, compra, agora) : a;
		guardar(a, compra, agora);
		return a;
	}

	/** O código da compra passa a ser desta assinatura. */
	private void guardar(Assinatura a, Compra compra, Instant agora) {
		a.assinaturaRef = compra.de().assinatura();
		acompanhamento.soltar(a, agora);
		assinaturas.salvar(a);
	}

	/**
	 * Liga a compra à conta de quem trouxe o comprovante, e devolve a assinatura daqui (nulo: ela é de outra conta). A que ficou sem dono,
	 * porque a conta foi excluída, passa para esta: quem paga é a mesma pessoa.
	 */
	private Long trazer(PortalService.Pessoa p, LojaDeAplicativos loja, Compra compra, boolean vale) {
		assinaturas.travarConta(p.contaId()).orElseThrow(() -> new NaoEncontradoException("Esta conta não existe mais."));
		Referencias de = compra.de();
		Optional<Assinatura> conhecida = daqui(loja, de);
		Optional<Assinatura> dona = conhecida.or(() -> daqui(loja, new Referencias(null, null, compra.anterior(), null)));
		if (dona.filter(a -> a.contaId != null && !a.contaId.equals(p.contaId())).isPresent()) {
			return null;
		}
		Instant agora = clock.instant();
		Assinatura a = conhecida.flatMap(x -> assinaturas.travar(x.id)).orElseGet(() -> deFora(p.contaId(), p.teste(), loja, compra, agora));
		a.contaId = p.contaId();
		// Acabou por decisão daqui (a devolução, a conta excluída), e a loja diz que a pessoa voltou a pagar. Com outra valendo, não faz falta.
		if (a.desfeita && vale && a.aDevolverDesde == null && !assinaturas.vaiDesfazer(a.id) && assinaturas.valendo(p.contaId()).isEmpty()) {
			a.desfeita = false;
		}
		guardar(a, compra, agora);
		return a.id;
	}

	private Optional<Assinatura> daqui(LojaDeAplicativos loja, Referencias de) {
		Optional<Assinatura> peloCodigo = de.codigo() == null ? Optional.empty() : assinaturas.doCodigo(de.codigo()).filter(a -> a.provedor.equals(loja.codigo()));
		return peloCodigo.or(() -> de.assinatura() == null ? Optional.empty() : assinaturas.doProvedor(loja.codigo(), de.assinatura()));
	}

	/** Assinou pela página da loja, sem passar pelo botão do app. */
	private Assinatura deFora(long conta, boolean teste, LojaDeAplicativos loja, Compra compra, Instant agora) {
		Plano plano = planos.pago();
		Preco preco = planos.precos(plano.id())
			.stream()
			.sorted((a, b) -> Boolean.compare(b.periodo() == compra.periodo(), a.periodo() == compra.periodo()))
			.findFirst()
			.orElseThrow(() -> RegraNegocioException.conflito("Este plano não está à venda agora. Fale com o Suporte."));
		var a = new Assinatura();
		a.codigo = UUID.randomUUID();
		a.contaId = conta;
		a.teste = teste;
		a.planoId = plano.id();
		a.precoId = preco.id();
		a.centavos = preco.centavos();
		a.periodo = compra.periodo();
		a.provedor = loja.codigo();
		a.estado = Estado.PENDENTE;
		a.aceite = new Aceite("Assinou direto " + FrasesDosPlanos.naLoja(loja) + ".", assinaturas.travarConta(conta).orElse(null), null, null);
		a.criadaEm = agora;
		assinaturas.abrir(a);
		assinaturas.anotar(a, new Mudanca(Passo.PEDIU, Quem.LIDER, a.aceite.frase()), agora);
		return a;
	}

}
