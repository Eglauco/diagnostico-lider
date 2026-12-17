package br.com.diagnosticolider.comunidade;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.ConversaAchada;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Membro;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PostResumo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.ResultadoDaBusca;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Totais;
import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A busca da comunidade: os líderes (pelo nome, pela linha e pelos temas) e as conversas (pelo texto do post e das
 * respostas e pelo nome de quem escreveu), só nesta comunidade. Todas as palavras, sem ligar para acentos nem
 * maiúsculas, com o plural simples ({@link TermosDaBusca}). Os conteúdos a tela busca no catálogo. O que a pessoa
 * denunciou e o que está escondido de todos não aparece ({@link ConsultasDaComunidade}).
 */
@Service
class BuscaNaComunidade {

	private final EntradaNaComunidade entrada;

	private final CartoesDaComunidade cartoes;

	private final ConsultasDaComunidade consultas;

	BuscaNaComunidade(EntradaNaComunidade entrada, CartoesDaComunidade cartoes, ConsultasDaComunidade consultas) {
		this.entrada = entrada;
		this.cartoes = cartoes;
		this.consultas = consultas;
	}

	/** tipo: "tudo", "lideres" ou "conversas". Os totais contam os dois tipos, para as abas da tela. */
	@Transactional
	public ResultadoDaBusca buscar(PortalService.Pessoa pessoa, String comunidade, String q, String tipo, Integer limite) {
		Contexto c = entrada.paraLer(pessoa, comunidade);
		String qual = tipo == null || tipo.isBlank() ? "tudo" : tipo.strip();
		if (!qual.equals("tudo") && !qual.equals("lideres") && !qual.equals("conversas")) {
			throw ErrosDaComunidade.pedidoInvalido("Escolha buscar em tudo, nos líderes ou nas conversas.");
		}
		List<String> termos = TermosDaBusca.termos(q);
		if (termos.isEmpty()) {
			return new ResultadoDaBusca(List.of(), List.of(), new Totais(0, 0));
		}
		int quantos = limite == null ? RegrasDaComunidade.NA_BUSCA : Math.clamp(limite, 1, RegrasDaComunidade.NA_BUSCA_MAXIMO);
		List<Membro> lideres = qual.equals("conversas") ? List.of()
				: consultas.buscarMembros(c.comunidade(), c.contaId(), termos, quantos).stream().map(CartoesDaComunidade::membro).toList();
		List<ConversaAchada> conversas = qual.equals("lideres") ? List.of() : conversas(c, termos, quantos);
		Totais totais = new Totais(Math.toIntExact(consultas.contarMembros(c.comunidade(), c.contaId(), termos)),
				Math.toIntExact(consultas.contarConversas(c.comunidade(), c.contaId(), termos)));
		return new ResultadoDaBusca(lideres, conversas, totais);
	}

	/**
	 * As conversas achadas, com o trecho: do post, se as palavras estão nele; senão, da resposta que tem mais delas (a
	 * primeira, no empate), com o id dela para a tela abrir a conversa na resposta. Se o post tem tantas palavras quanto
	 * a melhor resposta, o trecho é do post.
	 */
	private List<ConversaAchada> conversas(Contexto c, List<String> termos, int quantos) {
		List<PostDaComunidade> achados = consultas.buscarConversas(c.comunidade(), c.contaId(), termos, quantos);
		if (achados.isEmpty()) {
			return List.of();
		}
		List<Long> semNoPost = achados.stream().filter(p -> !TermosDaBusca.casa(p.getBusca(), termos)).map(PostDaComunidade::getId).toList();
		Map<Long, RespostaDaComunidade> melhor = new HashMap<>();
		for (RespostaDaComunidade r : consultas.respostasQueCasam(semNoPost, c.contaId(), termos)) {
			RespostaDaComunidade atual = melhor.get(r.getPostId());
			if (atual == null || TermosDaBusca.quantas(r.getBusca(), termos) > TermosDaBusca.quantas(atual.getBusca(), termos)) {
				melhor.put(r.getPostId(), r);
			}
		}
		List<PostResumo> resumos = cartoes.resumos(achados, c);
		return java.util.stream.IntStream.range(0, achados.size()).mapToObj(i -> {
			PostDaComunidade p = achados.get(i);
			RespostaDaComunidade melhorResposta = melhor.get(p.getId());
			RespostaDaComunidade r = melhorResposta != null
					&& TermosDaBusca.quantas(melhorResposta.getBusca(), termos) > TermosDaBusca.quantas(p.getBusca(), termos) ? melhorResposta : null;
			return r == null ? new ConversaAchada(resumos.get(i), TermosDaBusca.trecho(p.getTexto(), termos), null)
					: new ConversaAchada(resumos.get(i), TermosDaBusca.trecho(r.getTexto(), termos), String.valueOf(r.getId()));
		}).toList();
	}

}
