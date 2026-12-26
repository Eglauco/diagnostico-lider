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

	/** Os conteúdos com pelo menos um mentor que pode entrar e responder. */
	Set<String> conteudosComMentor() {
		Set<Long> comAcesso = acessos.comAcesso().stream().map(ComAcesso::mentorId).collect(Collectors.toSet());
		Set<String> slugs = new HashSet<>();
		if (!comAcesso.isEmpty()) {
			mentores.porConteudo().forEach((slug, ids) -> {
				if (ids.stream().anyMatch(comAcesso::contains)) {
					slugs.add(slug);
				}
			});
		}
		return slugs;
	}

	/** Os mentores com acesso que ensinam num conteúdo. */
	List<ComAcesso> mentoresDe(String slug) {
		List<Long> doConteudo = slug == null ? List.of() : mentores.porConteudo().getOrDefault(slug, List.of());
		return doConteudo.isEmpty() ? List.of() : acessos.comAcesso().stream().filter(a -> doConteudo.contains(a.mentorId())).toList();
	}

	Set<String> conteudosDe(long mentorId) {
		return mentores.conteudosDe(mentorId);
	}

	/** A pergunta espera a equipe: foi feita (ou passada) a ela, ou nenhum mentor do conteúdo tem acesso. */
	static boolean daEquipe(PerguntaDaAula p, Set<String> conteudosComMentor) {
		return p.getDestino() == DestinoDaPergunta.EQUIPE || !conteudosComMentor.contains(p.getConteudo());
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
