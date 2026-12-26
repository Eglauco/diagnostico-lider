package br.com.diagnosticolider.comunidade;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Membro;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Post;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PostResumo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Resposta;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;
import br.com.diagnosticolider.portal.PerfilDoPortal;

/**
 * Como a comunidade mostra os líderes, os posts e as respostas a quem lê: o cartão de cada autor (com a foto pelo
 * endereço da comunidade) e o que é de quem lê (o que ele marcou, o que segue, o que escreveu). Tudo em lote: uma
 * consulta por página, não uma por post.
 */
@Component
class CartoesDaComunidade {

	static final String POST = "POST";

	static final String RESPOSTA = "RESPOSTA";

	static final String PERFIL = "PERFIL";

	static final String PERGUNTA = "PERGUNTA";

	private final ConsultasDaComunidade consultas;

	CartoesDaComunidade(ConsultasDaComunidade consultas) {
		this.consultas = consultas;
	}

	/** O cartão de um líder. foto: a chave da foto da conta (nula: sem foto). */
	static Membro membro(String codigo, String nome, String linha, String momento, String foto) {
		String endereco = foto == null ? null
				: "/api/portal/comunidade/lideres/" + codigo + "/foto/" + foto + "/" + PerfilDoPortal.largurasDaFoto().getFirst() + ".jpg";
		return new Membro(codigo, nome, linha == null ? "" : linha, momento, RegrasDaComunidade.cor(codigo), endereco, null, null);
	}

	static Membro membro(ConsultasDaComunidade.Cartao c) {
		MentorPublico m = c.mentor();
		if (m == null) {
			return membro(c.codigo(), c.nome(), c.linha(), c.momento(), c.foto());
		}
		// O mentor aparece como na página dele: o nome, a foto e a especialidade do cadastro (uma pessoa, um cadastro).
		String linha = m.especialidade() == null || m.especialidade().isBlank() ? c.linha() : m.especialidade();
		return new Membro(c.codigo(), m.nome(), linha == null ? "" : linha, c.momento(), RegrasDaComunidade.cor(c.codigo()), m.foto(),
				String.valueOf(m.id()), m.foco());
	}

	/** Os cartões de algumas contas, na ordem dada (as que não estão em comunidade nenhuma ficam de fora). */
	List<Membro> membros(List<Long> contas) {
		Map<Long, Membro> mapa = mapaDeMembros(contas);
		return contas.stream().map(mapa::get).filter(Objects::nonNull).toList();
	}

	Map<Long, Membro> mapaDeMembros(Collection<Long> contas) {
		Map<Long, Membro> mapa = new HashMap<>();
		consultas.cartoes(Set.copyOf(contas)).forEach((conta, cartao) -> mapa.put(conta, membro(cartao)));
		return mapa;
	}

	/** Os posts como o mural mostra, na ordem dada. */
	List<PostResumo> resumos(List<PostDaComunidade> posts, EntradaNaComunidade.Contexto c) {
		if (posts.isEmpty()) {
			return List.of();
		}
		List<Long> ids = posts.stream().map(PostDaComunidade::getId).toList();
		Map<Long, Membro> autores = mapaDeMembros(posts.stream().map(PostDaComunidade::getAutorId).filter(Objects::nonNull).toList());
		Set<Long> reagidos = c.equipe() ? Set.of() : consultas.reagidos(c.contaId(), POST, ids);
		Set<Long> seguidos = c.equipe() ? Set.of() : consultas.seguidos(c.contaId(), ids);
		// Quem tem bloqueios não vê as respostas dessas pessoas: o número também não as conta.
		Map<Long, Integer> visiveis = c.equipe() || consultas.bloqueiosDe(c.contaId()).isEmpty() ? null
				: consultas.respostasQueVe(ids, c.contaId());
		return posts.stream()
			.map(p -> resumo(p, autores, reagidos.contains(p.getId()), seguidos.contains(p.getId()), c.contaId(),
					visiveis == null ? p.getRespostas() : visiveis.getOrDefault(p.getId(), 0)))
			.toList();
	}

	PostResumo resumo(PostDaComunidade p, EntradaNaComunidade.Contexto c) {
		return resumos(List.of(p), c).getFirst();
	}

	/** A conversa aberta, com as respostas em dois níveis (cada nível das mais antigas para as mais novas). */
	Post post(PostDaComunidade p, List<RespostaDaComunidade> respostas, EntradaNaComunidade.Contexto c) {
		PostResumo resumo = resumo(p, c);
		return Post.de(resumo, arvore(respostas, c));
	}

	/** Respostas soltas (do perfil), cada uma sem as respostas a ela. */
	Map<Long, Resposta> soltas(List<RespostaDaComunidade> respostas, EntradaNaComunidade.Contexto c) {
		Map<Long, Membro> autores = mapaDeMembros(respostas.stream().map(RespostaDaComunidade::getAutorId).toList());
		Set<Long> reagidas = reagidas(respostas, c);
		Map<Long, Resposta> mapa = new LinkedHashMap<>();
		respostas.forEach(r -> mapa.put(r.getId(), resposta(r, autores.get(r.getAutorId()), reagidas.contains(r.getId()), c.contaId(), List.of())));
		return mapa;
	}

	/** Uma resposta que acabou de ser escrita (sem respostas a ela). */
	Resposta nova(RespostaDaComunidade r, EntradaNaComunidade.Contexto c) {
		Membro autor = mapaDeMembros(List.of(c.contaId())).get(c.contaId());
		if (autor == null) {
			autor = membro(c.membro().getCodigo(), c.nome(), c.membro().getLinha(), c.membro().getMomento(), c.foto());
		}
		return resposta(r, autor, false, c.contaId(), List.of());
	}

	/** As respostas do primeiro nível, cada uma com as suas (a resposta cujo fio saiu fica de fora). */
	List<Resposta> arvore(List<RespostaDaComunidade> respostas, EntradaNaComunidade.Contexto c) {
		Map<Long, Membro> autores = mapaDeMembros(respostas.stream().map(RespostaDaComunidade::getAutorId).toList());
		Set<Long> reagidas = reagidas(respostas, c);
		Map<Long, List<Resposta>> filhas = new HashMap<>();
		for (RespostaDaComunidade r : respostas) {
			if (r.getPaiId() != null) {
				filhas.computeIfAbsent(r.getPaiId(), x -> new ArrayList<>())
					.add(resposta(r, autores.get(r.getAutorId()), reagidas.contains(r.getId()), c.contaId(), List.of()));
			}
		}
		return respostas.stream()
			.filter(r -> r.getPaiId() == null)
			.map(r -> resposta(r, autores.get(r.getAutorId()), reagidas.contains(r.getId()), c.contaId(),
					List.copyOf(filhas.getOrDefault(r.getId(), List.of()))))
			.toList();
	}

	private Set<Long> reagidas(List<RespostaDaComunidade> respostas, EntradaNaComunidade.Contexto c) {
		return c.equipe() || respostas.isEmpty() ? Set.of()
				: consultas.reagidos(c.contaId(), RESPOSTA, respostas.stream().map(RespostaDaComunidade::getId).toList());
	}

	private static PostResumo resumo(PostDaComunidade p, Map<Long, Membro> autores, boolean reagiu, boolean seguindo, Long leitor,
			int respostas) {
		return new PostResumo(String.valueOf(p.getId()), p.getTipo().naApi(), p.getAutorId() == null ? null : autores.get(p.getAutorId()),
				p.getCriadoEm(), p.getTexto(), p.getConteudo(), p.getAjudou(), p.getApoio(), reagiu, respostas, seguindo,
				p.isFixado(), p.getAutorId() != null && p.getAutorId().equals(leitor));
	}

	private static Resposta resposta(RespostaDaComunidade r, Membro autor, boolean reagiu, Long leitor, List<Resposta> filhas) {
		return new Resposta(String.valueOf(r.getId()), autor, r.getCriadoEm(), r.getTexto(), r.getAjudou(), reagiu,
				r.getAutorId().equals(leitor), filhas);
	}

}
