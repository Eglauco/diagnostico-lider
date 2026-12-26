package br.com.diagnosticolider.mensagens;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.mensagens.BancoDasConversas.NaLista;
import br.com.diagnosticolider.mensagens.MensagensDtos.Contador;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.mensagens.MensagensDtos.Sobre;
import br.com.diagnosticolider.mensagens.MensagensDtos.Ultima;

/** As linhas da lista de conversas e o número do ícone, como cada pessoa vê. */
@Component
class ItensDaLista {

	/** Quem ainda não escolheu vê quem quer conversar, mas não o texto. */
	static final String ATIVE_PARA_LER = "Ative as mensagens para ler.";

	private final BancoDasConversas conversas;

	private final LideresDaComunidade lideres;

	private final CartoesDeMensagem cartoes;

	private final Clock clock;

	ItensDaLista(BancoDasConversas conversas, LideresDaComunidade lideres, CartoesDeMensagem cartoes, Clock clock) {
		this.conversas = conversas;
		this.lideres = lideres;
		this.cartoes = cartoes;
		this.clock = clock;
	}

	List<Item> lista(long eu, Ajuste meu) {
		return montar(eu, meu, conversas.lista(eu, RegrasDasMensagens.CONVERSAS));
	}

	/** A linha desta conversa (vazio: ela não está na lista da pessoa). */
	Optional<Item> daConversa(long eu, Ajuste meu, long conversa) {
		return conversas.naLista(eu, conversa).map(n -> montar(eu, meu, List.of(n)).getFirst());
	}

	/** A linha desta conversa mesmo que ela não esteja na lista (limpa e sem nada novo). */
	Item sempre(Vista v) {
		Lado lado = conversas.lado(v.conversa().id(), v.eu());
		return daConversa(v.eu(), v.de().ajuste(), v.conversa().id())
			.orElseGet(() -> montar(v.eu(), v.de().ajuste(), List.of(new NaLista(v.conversa(), lado, null, 0, 0))).getFirst());
	}

	List<Item> montar(long eu, Ajuste meu, List<NaLista> linhas) {
		if (linhas.isEmpty()) {
			return List.of();
		}
		List<Long> outras = linhas.stream().map(n -> n.conversa().outra(eu)).filter(Objects::nonNull).distinct().toList();
		Map<Long, LideresDaComunidade.Lider> pessoas = lideres.cartoes(outras);
		Map<Long, String> posts = lideres
			.comecosDosPosts(linhas.stream().map(n -> n.conversa().postId()).filter(Objects::nonNull).distinct().toList());
		Map<String, ConteudoNoMapa> nomes = cartoes.nomes(linhas.stream().map(NaLista::ultima).filter(Objects::nonNull).toList());
		Set<Long> bloqueadas = lideres.bloqueadas(eu, outras);
		Set<Long> mostramQuandoLeram = meu.mostrarLeitura() ? mostramQuandoLeram(eu, outras, pessoas) : Set.of();
		Map<Long, Long> lidas = meu.mostrarLeitura() ? conversas.lidasPelaOutra(eu, linhas.stream().map(n -> n.conversa().id()).toList()) : Map.of();
		return linhas.stream().map(n -> {
			Conversa c = n.conversa();
			Long conta = c.outra(eu);
			LideresDaComunidade.Lider pessoa = conta == null ? null : pessoas.get(conta);
			boolean mostram = c.aceita() && conta != null && mostramQuandoLeram.contains(conta);
			Lado lado = n.lado();
			return new Item(lado.outroCodigo(), pessoa, pessoa == null ? RegrasDasMensagens.CONTA_EXCLUIDA : pessoa.nome(),
					QuemPodeEscrever.situacao(c, eu).naApi(), sobre(c, posts), ultima(eu, meu, n.ultima(), nomes, mostram ? lidas.get(c.id()) : null),
					lado.novidade() == null ? null : lado.novidade().toLowerCase(Locale.ROOT), n.naoLidas(), lado.naoLida(), lado.silenciada(),
					lado.fixadaEm() != null, lado.arquivada(), rascunho(lado), n.combinadosAbertos(), c.ultimaEm(), c.versao(),
					conta != null && bloqueadas.contains(conta));
		}).toList();
	}

	/** Quem mostra quando leu e está recebendo mensagens da pessoa: sem isso o "Lida" some, qualquer que seja o motivo. */
	private Set<Long> mostramQuandoLeram(long eu, List<Long> outras, Map<Long, LideresDaComunidade.Lider> pessoas) {
		Instant agora = clock.instant();
		Set<Long> aVista = lideres.quemVe(eu, outras);
		return conversas.ajustes(outras)
			.entrySet()
			.stream()
			.filter(e -> e.getValue().mostrarLeitura() && aVista.contains(e.getKey()) && pessoas.containsKey(e.getKey())
					&& QuemPodeEscrever.recebe(pessoas.get(e.getKey()).mentor() != null, e.getValue(), agora))
			.map(Map.Entry::getKey)
			.collect(Collectors.toSet());
	}

	private Ultima ultima(long eu, Ajuste meu, Guardada m, Map<String, ConteudoNoMapa> nomes, Long lidaAte) {
		if (m == null) {
			return null;
		}
		boolean minha = m.de(eu);
		String resumo = minha || meu.escolheu() ? cartoes.resumoPara(eu, m, nomes) : ATIVE_PARA_LER;
		return new Ultima(m.seq(), minha, m.tipo().naApi(), resumo, m.criadaEm(), m.apagada(), minha && lidaAte != null ? lidaAte >= m.seq() : null);
	}

	/** De onde veio a conversa (nulo: direto do perfil, ou o post não está mais no ar). */
	Sobre sobre(Conversa c) {
		return sobre(c, c.postId() == null ? Map.of() : lideres.comecosDosPosts(List.of(c.postId())));
	}

	private static Sobre sobre(Conversa c, Map<Long, String> posts) {
		if (c.postId() != null && posts.containsKey(c.postId())) {
			return new Sobre("post", posts.get(c.postId()), String.valueOf(c.postId()));
		}
		return c.tema() == null ? null : new Sobre("tema", c.tema(), null);
	}

	String rascunho(Lado lado) {
		return cartoes.abrir(lado.rascunho(), CartoesDeMensagem.contextoDoRascunho(lado.conversaId(), lado.contaId()));
	}

	/** O número do ícone. Com as mensagens desligadas, nada chama a atenção. */
	Contador contador(long eu, Ajuste meu, Instant agora) {
		if (meu.desligou()) {
			return Contador.de(0, 0);
		}
		BancoDasConversas.Contador c = conversas.contador(eu, agora.minus(RegrasDasMensagens.PEDIDO_CONTA_POR));
		return Contador.de(c.conversas(), c.pedidos());
	}

}
