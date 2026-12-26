package br.com.diagnosticolider.comunidade;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.comunidade.PerguntasDtos.DuvidaRespondida;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PaginaDoMentor;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A página única do mentor no portal e no app (decisão do dono de 22/12/2026): o cadastro e os conteúdos dele vêm do
 * catálogo; daqui sai o que ele faz com os líderes: se ele responde perguntas, as dúvidas das aulas que ele respondeu e a
 * participação dele na comunidade.
 */
@Service
class PaginasDosMentores {

	private static final String MENTOR_NAO_ENCONTRADO = "Este mentor não está mais no catálogo.";

	private final EntradaNaComunidade entrada;

	private final MentoresDoPortal acessos;

	private final PerfisDaComunidade perfis;

	private final PerguntaDaAulaRepository perguntas;

	private final RespostaDoMentorRepository respostas;

	private final ConsultasDaComunidade consultas;

	private final CatalogoService catalogo;

	PaginasDosMentores(EntradaNaComunidade entrada, MentoresDoPortal acessos, PerfisDaComunidade perfis,
			PerguntaDaAulaRepository perguntas, RespostaDoMentorRepository respostas, ConsultasDaComunidade consultas,
			CatalogoService catalogo) {
		this.entrada = entrada;
		this.acessos = acessos;
		this.perfis = perfis;
		this.perguntas = perguntas;
		this.respostas = respostas;
		this.consultas = consultas;
		this.catalogo = catalogo;
	}

	/**
	 * A página de um mentor, para qualquer líder, mentor ou alguém da equipe. Quem não vê o mentor na comunidade (ele não
	 * entrou, um bloqueou o outro, quem lê o denunciou) recebe o perfil nulo, nunca um erro: os conteúdos dele continuam. O mentor
	 * de demonstração só existe para as contas de teste.
	 */
	@Transactional
	public PaginaDoMentor pagina(PortalService.Pessoa pessoa, String id) {
		Contexto c = entrada.paraLer(pessoa, null);
		long mentor = PerguntasAoMentor.numero(id, MENTOR_NAO_ENCONTRADO);
		Optional<ComAcesso> acesso = acessos.comAcesso()
			.stream()
			.filter(a -> a.mentorId() == mentor && (!a.teste() || RegrasDaComunidade.deTeste(c.comunidade())))
			.findFirst();
		return new PaginaDoMentor(acesso.isPresent(), pessoa.mentor() && pessoa.comoMentor().id() == mentor,
				duvidas(mentor, c),
				acesso.map(ComAcesso::contaId).flatMap(conta -> perfis.daConta(c, conta)).orElse(null));
	}

	/**
	 * As dúvidas que o mentor respondeu nas aulas que ainda estão no ar, as que mais resolveram primeiro. Uma resposta que
	 * cobre várias perguntas aparece uma vez, com a mais marcada. As particulares nunca aparecem, nem o nome de quem
	 * perguntou (a pessoa escolheu quem vê o nome na aula, não aqui); as de "Perguntar de novo" ficam na aula, com o começo
	 * da conversa. As que quem lê denunciou não aparecem para ele.
	 */
	private List<DuvidaRespondida> duvidas(long mentor, Contexto c) {
		List<RespostaDoMentor> dadas = respostas.findTop100ByMentorIdOrderByResolveuDescRespondidaEmDescIdDesc(mentor);
		if (dadas.isEmpty()) {
			return List.of();
		}
		Set<Long> denunciadas = c.equipe() ? Set.of() : consultas.ocultosPara(c.contaId(), CartoesDaComunidade.PERGUNTA);
		Map<Long, PerguntaDaAula> porResposta = perguntas
			.findByRespostaIdInOrderByCriadoEmAscIdAsc(dadas.stream().map(RespostaDoMentor::getId).toList())
			.stream()
			.filter(p -> p.visivel() && p.getComunidade().equals(c.comunidade()) && !p.isParticular() && p.getAula() != null
					&& p.raiz().equals(p.getId()) && !denunciadas.contains(p.getId()))
			.collect(Collectors.toMap(PerguntaDaAula::getRespostaId, p -> p,
					(a, b) -> Comparator.comparingInt(PerguntaDaAula::getEuTambem).compare(a, b) >= 0 ? a : b));
		Set<String> slugs = new HashSet<>();
		porResposta.values().forEach(p -> slugs.add(p.getConteudo()));
		Map<String, ConteudoNoMapa> noAr = slugs.isEmpty() ? Map.of() : catalogo.citaveis(slugs);
		return dadas.stream()
			.map(r -> duvida(r, porResposta.get(r.getId()), noAr))
			.flatMap(Optional::stream)
			.limit(RegrasDaComunidade.DUVIDAS_DO_MENTOR)
			.toList();
	}

	private static Optional<DuvidaRespondida> duvida(RespostaDoMentor r, PerguntaDaAula p, Map<String, ConteudoNoMapa> noAr) {
		ConteudoNoMapa conteudo = p == null ? null : noAr.get(p.getConteudo());
		if (conteudo == null) {
			return Optional.empty();
		}
		return conteudo.aulas()
			.stream()
			.filter(a -> a.id().equals(p.getAula()))
			.findFirst()
			.map(a -> new DuvidaRespondida(String.valueOf(p.getId()), p.getTexto(), r.getTexto(), r.getRespondidaEm(), r.getResolveu(),
					p.getConteudo(), conteudo.nome(), a.id(), a.nome()));
	}

}
