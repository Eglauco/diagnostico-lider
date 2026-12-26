package br.com.diagnosticolider.comunidade;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.PerguntasDtos.Assinatura;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;

/**
 * Quem responde cada pergunta e quem assina cada resposta. A pergunta ao mentor de um conteúdo sem nenhum mentor com
 * acesso fica com a equipe, para ninguém esperar por quem não pode entrar.
 * <p>
 * Nas contas de teste (V64), quem responde é o mentor de demonstração, em qualquer conteúdo: a pergunta delas nunca chega a um
 * mentor de verdade, nem a de um líder ao de demonstração.
 */
@Component
class QuemResponde {

	static final String EQUIPE = "Equipe da plataforma";

	private final MentoresDoPortal acessos;

	private final MentoresDoCatalogo mentores;

	QuemResponde(MentoresDoPortal acessos, MentoresDoCatalogo mentores) {
		this.acessos = acessos;
		this.mentores = mentores;
	}

	/** Onde há um mentor que pode entrar e responder: os conteúdos e, nas contas de teste, se o de demonstração pode. */
	record ComMentor(Set<String> conteudos, boolean nasDeTeste) {

		static final ComMentor NENHUM = new ComMentor(Set.of(), false);

		private boolean tem(PerguntaDaAula p) {
			return RegrasDaComunidade.deTeste(p.getComunidade()) ? nasDeTeste : conteudos.contains(p.getConteudo());
		}

	}

	ComMentor comMentor() {
		List<ComAcesso> todos = acessos.comAcesso();
		Set<Long> comAcesso = todos.stream().filter(a -> !a.teste()).map(ComAcesso::mentorId).collect(Collectors.toSet());
		Set<String> slugs = new HashSet<>();
		if (!comAcesso.isEmpty()) {
			mentores.porConteudo().forEach((slug, ids) -> {
				if (ids.stream().anyMatch(comAcesso::contains)) {
					slugs.add(slug);
				}
			});
		}
		return new ComMentor(slugs, todos.stream().anyMatch(ComAcesso::teste));
	}

	/** Os mentores com acesso que respondem um conteúdo nesta comunidade. */
	List<ComAcesso> mentoresDe(String slug, String comunidade) {
		if (slug == null) {
			return List.of();
		}
		if (RegrasDaComunidade.deTeste(comunidade)) {
			return acessos.comAcesso().stream().filter(ComAcesso::teste).toList();
		}
		List<Long> doConteudo = mentores.porConteudo().getOrDefault(slug, List.of());
		return doConteudo.isEmpty() ? List.of() : acessos.comAcesso().stream().filter(a -> doConteudo.contains(a.mentorId())).toList();
	}

	Set<String> conteudosDe(long mentorId) {
		return mentores.conteudosDe(mentorId);
	}

	/** A pergunta espera a equipe: foi feita (ou passada) a ela, ou nenhum mentor do conteúdo tem acesso. */
	static boolean daEquipe(PerguntaDaAula p, ComMentor comMentor) {
		return p.getDestino() == DestinoDaPergunta.EQUIPE || !comMentor.tem(p);
	}

	/** A assinatura de cada resposta: o mentor com o nome e a foto do cadastro de hoje, ou a equipe. */
	Map<Long, Assinatura> assinaturas(Collection<RespostaDoMentor> respostas) {
		Map<Long, MentorPublico> publicos = mentores
			.porIds(respostas.stream().map(RespostaDoMentor::getMentorId).filter(Objects::nonNull).distinct().toList());
		Map<Long, Assinatura> mapa = new HashMap<>();
		respostas.forEach(r -> mapa.put(r.getId(), assinatura(r, r.getMentorId() == null ? null : publicos.get(r.getMentorId()))));
		return mapa;
	}

	private static Assinatura assinatura(RespostaDoMentor r, MentorPublico m) {
		if (!r.doMentor()) {
			return new Assinatura("EQUIPE", EQUIPE, null, null, null);
		}
		return m == null ? new Assinatura("MENTOR", r.getMentorNome(), null, null, null)
				: new Assinatura("MENTOR", m.nome(), m.foto(), m.foco(), String.valueOf(m.id()));
	}

}
