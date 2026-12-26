package br.com.diagnosticolider.mensagens;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.ConteudoEmComum;
import br.com.diagnosticolider.mensagens.MensagensDtos.ConversaAberta;
import br.com.diagnosticolider.mensagens.MensagensDtos.EmComumNaTela;
import br.com.diagnosticolider.mensagens.MensagensDtos.PaginaDeMensagens;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Situacao;

/**
 * Acha a conversa de uma pessoa com o dono de um código e a abre. Só quem participa a acha: para qualquer outra pessoa, ela não
 * existe (404).
 */
@Component
class ConversasAbertas {

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final LideresDaComunidade lideres;

	private final QuemPodeEscrever quemPode;

	private final CartoesDeMensagem cartoes;

	private final ItensDaLista itens;

	private final CatalogoService catalogo;

	ConversasAbertas(BancoDasConversas conversas, BancoDasMensagens mensagens, BancoDosCombinados combinados, LideresDaComunidade lideres,
			QuemPodeEscrever quemPode, CartoesDeMensagem cartoes, ItensDaLista itens, CatalogoService catalogo) {
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.lideres = lideres;
		this.quemPode = quemPode;
		this.cartoes = cartoes;
		this.itens = itens;
		this.catalogo = catalogo;
	}

	// ------------------------------------------------------------------ achar

	/** A conversa com o dono deste código, mesmo que os dois ainda não tenham se escrito. 404: não existe ou não é vista. */
	Vista achar(Contexto de, String codigo) {
		String c = Conferencia.codigo(codigo);
		Conversa conversa = conversas.doCodigo(de.conta(), c).orElse(null);
		if (conversa != null) {
			return daConversa(de, conversa);
		}
		LideresDaComunidade.Conta conta = lideres.doCodigo(de.conta(), c).orElseThrow(ErrosDasMensagens::naoEncontrada);
		LideresDaComunidade.Outra outra = lideres.outra(de.conta(), conta.contaId()).orElseThrow(ErrosDasMensagens::naoEncontrada);
		return new Vista(de, conta.codigo(), null, null, outra, conversas.ajuste(conta.contaId()));
	}

	/** Só uma conversa que já existe. */
	Vista acharComMensagens(Contexto de, String codigo) {
		Vista v = achar(de, codigo);
		if (v.conversa() == null) {
			throw ErrosDasMensagens.naoEncontrada();
		}
		return v;
	}

	Vista daConversa(Contexto de, Conversa conversa) {
		Lado lado = conversas.lado(conversa.id(), de.conta());
		Long conta = conversa.outra(de.conta());
		LideresDaComunidade.Outra outra = conta == null ? null : lideres.outra(de.conta(), conta).orElse(null);
		return new Vista(de, lado.outroCodigo(), conversa, lado, outra, conta == null ? Ajuste.SEM_ESCOLHA : conversas.ajuste(conta));
	}

	/** Trava a conversa até o fim da transação e relê tudo: quem bloqueou ou desligou um instante antes já conta. */
	Vista travada(Vista v) {
		return daConversa(v.de(), conversas.travar(v.conversa().id()));
	}

	// ------------------------------------------------------------------ abrir

	/**
	 * As mensagens que esta pessoa pode ler agora: quem ainda não ativou não lê o pedido que recebeu. O pedido que quem escreveu
	 * apagou depois de ser lido continua na lista por uns dias, sem o texto, para dar para denunciar.
	 */
	boolean le(Vista v) {
		return switch (v.situacao()) {
			case ACEITA, PEDIDO_ENVIADO -> true;
			case PEDIDO_RECEBIDO -> v.de().ajuste().escolheu();
			case NOVA -> v.conversa() != null && conversas.naLista(v.eu(), v.conversa().id()).isPresent();
		};
	}

	ConversaAberta abrir(Vista v) {
		QuemPodeEscrever.Parada parada = quemPode.parada(v);
		Conversa c = v.conversa();
		Lado lado = v.lado();
		boolean le = le(v);
		PaginaDeMensagens pagina = le ? pagina(v, 0, 0, quantas(c, lado)) : new PaginaDeMensagens(List.of(), false);
		boolean recebe = QuemPodeEscrever.disponivel(v);
		LideresDaComunidade.Ficha ficha = recebe ? lideres.ficha(v.contaDela()) : new LideresDaComunidade.Ficha(List.of(), null, 0);
		return new ConversaAberta(v.codigo(), v.outra() == null ? null : v.outra().cartao(), v.nome(), v.situacao().naApi(),
				c == null || v.situacao() == Situacao.NOVA ? null : itens.sobre(c), parada == null ? null : parada.impedimento().naApi(),
				parada == null ? null : parada.frase(), recebe, c == null ? 0 : c.versao(), pagina.mensagens(), pagina.temAntes(),
				lado == null ? 0 : lado.lidaAte(), lidaPelaOutra(v), lado != null && lado.silenciada(), lado != null && lado.fixadaEm() != null,
				lado != null && lado.arquivada(), lado == null ? null : itens.rascunho(lado), v.outra() != null && v.outra().bloqueei(),
				le ? cartoes.combinados(v.eu(), c.id(), combinados.daConversa(c.id(), RegrasDasMensagens.COMBINADOS_NA_FICHA)) : List.of(),
				le ? cartoes.aulas(mensagens.comAula(c.id(), v.eu(), lado.limpaAte(), RegrasDasMensagens.AULAS_NA_FICHA)) : List.of(),
				ficha.temas(), recebe ? emComum(v) : null, ficha.desde(), ficha.ajudou());
	}

	/** As últimas 30, ou todas as não lidas e mais 10 antes delas. */
	private static int quantas(Conversa c, Lado lado) {
		long naoLidas = c.ultimaSeq() - Math.max(lado.lidaAte(), lado.limpaAte());
		return (int) Math.clamp(naoLidas + RegrasDasMensagens.ANTES_DAS_NAO_LIDAS, RegrasDasMensagens.POR_PAGINA, RegrasDasMensagens.POR_PAGINA_MAXIMO);
	}

	/** Uma página, em ordem. antes 0: do fim. desde 0: até onde couber. */
	PaginaDeMensagens pagina(Vista v, long antes, long desde, int quantas) {
		if (v.conversa() == null || !le(v)) {
			return new PaginaDeMensagens(List.of(), false);
		}
		List<Guardada> lidas = new ArrayList<>(
				mensagens.pagina(v.conversa().id(), v.eu(), v.lado().limpaAte(), antes, desde, quantas + 1));
		boolean temAntes = lidas.size() > quantas;
		if (temAntes) {
			lidas.removeLast();
		}
		else if (desde > 0 && !lidas.isEmpty()) {
			// Parou no "desde": ainda pode haver mais antes dele.
			temAntes = !mensagens.pagina(v.conversa().id(), v.eu(), v.lado().limpaAte(), lidas.getLast().seq(), 0, 1).isEmpty();
		}
		Collections.reverse(lidas);
		return new PaginaDeMensagens(cartoes.montar(v.eu(), v.conversa(), lidas), temAntes);
	}

	/** Até onde a outra pessoa leu: só numa conversa aceita, se os dois mostram e ela está recebendo mensagens. */
	Long lidaPelaOutra(Vista v) {
		if (v.situacao() != Situacao.ACEITA || !QuemPodeEscrever.disponivel(v) || v.outra().bloqueei() || !v.de().ajuste().mostrarLeitura()
				|| !v.dela().mostrarLeitura()) {
			return null;
		}
		return conversas.lado(v.conversa().id(), v.contaDela()).lidaAte();
	}

	private EmComumNaTela emComum(Vista v) {
		LideresDaComunidade.EmComum e = lideres.emComum(v.eu(), v.contaDela());
		Map<String, CatalogoService.ConteudoNoMapa> nomes = e.conteudos().isEmpty() ? Map.of() : catalogo.citaveis(e.conteudos());
		return new EmComumNaTela(e.temas(),
				e.conteudos().stream().filter(nomes::containsKey).map(s -> new ConteudoEmComum(s, nomes.get(s).nome())).toList(), e.momento(),
				e.conversaramNoMural());
	}

}
