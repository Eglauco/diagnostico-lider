package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Participacao;
import br.com.diagnosticolider.comunidade.DenunciaDaComunidade.Alvo;
import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.comunidade.PerguntasDtos.AulaDaFila;
import br.com.diagnosticolider.conteudos.CatalogoService;

/**
 * O que uma denúncia pode alcançar: um post, uma resposta, um perfil ou uma pergunta de uma aula. Aqui cada um é achado, sai do ar e
 * volta. As mensagens entre líderes ficam com a {@link ModeracaoDasMensagens}.
 */
@Component
class PublicacoesDaComunidade {

	/** Escondido na hora por uma denúncia grave, até a decisão. */
	static final String SISTEMA = "SISTEMA";

	/** Removido pela equipe. */
	static final String MODERACAO = "MODERACAO";

	/** De uma conta suspensa: volta se a suspensão for desfeita. */
	static final String SUSPENSAO = "SUSPENSAO";

	/** O que foi denunciado, achado e conferido: quem escreveu, o trecho e se todos ainda o veem. */
	record Denunciado(Alvo alvo, Long id, Long autor, String comunidade, String trecho, boolean visivelParaTodos) {
	}

	private final PostDaComunidadeRepository posts;

	private final RespostaDaComunidadeRepository respostas;

	private final MembroDaComunidadeRepository membros;

	private final PerguntaDaAulaRepository perguntas;

	private final ConsultasDaComunidade consultas;

	private final ConsultasDaModeracao moderacao;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	PublicacoesDaComunidade(PostDaComunidadeRepository posts, RespostaDaComunidadeRepository respostas, MembroDaComunidadeRepository membros,
			PerguntaDaAulaRepository perguntas, ConsultasDaComunidade consultas, ConsultasDaModeracao moderacao, CatalogoService catalogo,
			AvisosDaComunidade avisos) {
		this.posts = posts;
		this.respostas = respostas;
		this.membros = membros;
		this.perguntas = perguntas;
		this.consultas = consultas;
		this.moderacao = moderacao;
		this.catalogo = catalogo;
		this.avisos = avisos;
	}

	// ------------------------------------------------------------------ achar

	/** O que a pessoa quer denunciar. Apagado, ou fora da comunidade dela: 404. mentor: quem denuncia é um mentor. */
	Denunciado achar(Contexto c, boolean mentor, Alvo alvo, String id) {
		return switch (alvo) {
			case POST -> post(c, id);
			case RESPOSTA -> resposta(c, id);
			case PERFIL -> perfil(c, id);
			case PERGUNTA -> pergunta(c, mentor, id);
			case MENSAGENS -> throw semMensagens();
		};
	}

	private Denunciado post(Contexto c, String id) {
		PostDaComunidade p = posts.findById(PerguntasAoMentor.numero(id, ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA))
			.filter(x -> x.getApagadoEm() == null && x.getComunidade().equals(c.comunidade()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA));
		if (p.getAutorId() == null) {
			throw ErrosDaComunidade.invalido("Este post é da própria comunidade. Se algo nele está errado, fale com o Suporte.", "alvo");
		}
		return new Denunciado(Alvo.POST, p.getId(), p.getAutorId(), p.getComunidade(), trecho(p.getTexto()), p.visivel());
	}

	private Denunciado resposta(Contexto c, String id) {
		RespostaDaComunidade r = respostas.findById(PerguntasAoMentor.numero(id, ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA))
			.filter(x -> x.getApagadoEm() == null)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
		PostDaComunidade p = posts.findById(r.getPostId())
			.filter(x -> x.getComunidade().equals(c.comunidade()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
		boolean paiVisivel = r.getPaiId() == null || respostas.findById(r.getPaiId()).filter(RespostaDaComunidade::visivel).isPresent();
		return new Denunciado(Alvo.RESPOSTA, r.getId(), r.getAutorId(), p.getComunidade(), trecho(r.getTexto()),
				r.visivel() && paiVisivel && p.visivel());
	}

	private Denunciado perfil(Contexto c, String codigo) {
		MembroDaComunidade m = membros.findByCodigo(codigo == null ? "" : codigo.strip())
			.filter(x -> x.getComunidade().equals(c.comunidade()) && x.aceitouRegras())
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.LIDER_NAO_ENCONTRADO));
		ConsultasDaComunidade.Cartao cartao = consultas.cartoes(List.of(m.getContaId())).get(m.getContaId());
		List<String> partes = new ArrayList<>();
		if (cartao != null) {
			partes.add(cartao.nome());
		}
		partes.add(m.getLinha());
		partes.add(m.getSobre());
		String texto = partes.stream().filter(x -> x != null && !x.isBlank()).collect(Collectors.joining(" · "));
		return new Denunciado(Alvo.PERFIL, m.getContaId(), m.getContaId(), m.getComunidade(), trecho(texto.isEmpty() ? "Perfil sem texto" : texto),
				m.visivel());
	}

	/** Uma pergunta que fica na aula, ou a particular (de antes do Suporte) que foi passada ao mentor que denuncia. */
	private Denunciado pergunta(Contexto c, boolean mentor, String id) {
		PerguntaDaAula p = perguntas.findById(PerguntasAoMentor.numero(id, ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA))
			.filter(x -> x.getApagadaEm() == null && x.getComunidade().equals(c.comunidade()))
			.filter(x -> !x.isParticular() || mentor && x.getDestino() == DestinoDaPergunta.MENTOR)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA));
		return new Denunciado(Alvo.PERGUNTA, p.getId(), p.getContaId(), p.getComunidade(), trecho(p.getTexto()), p.visivel());
	}

	/** A cópia curta do texto denunciado, numa linha só. */
	private static String trecho(String texto) {
		return RegrasDaComunidade.comeco(texto, RegrasDaComunidade.TRECHO_DA_DENUNCIA);
	}

	static String naoEncontrado(Alvo alvo) {
		return switch (alvo) {
			case POST -> ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA;
			case RESPOSTA -> ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA;
			case PERGUNTA -> ErrosDaComunidade.PERGUNTA_NAO_ENCONTRADA;
			case PERFIL, MENSAGENS -> ErrosDaComunidade.LIDER_NAO_ENCONTRADO;
		};
	}

	// ------------------------------------------------------------------ tirar do ar e devolver

	/** Esconde o alvo de todos, até de quem publicou. por: {@link #SISTEMA}, {@link #MODERACAO} ou {@link #SUSPENSAO}. */
	void ocultar(Alvo alvo, Long id, String por, Instant agora) {
		switch (alvo) {
			case POST -> posts.findById(id).ifPresent(p -> p.ocultar(por, agora));
			case RESPOSTA -> respostas.findById(id).ifPresent(r -> {
				r.ocultar(por, agora);
				// A recontagem é SQL: a resposta escondida já precisa estar no banco.
				respostas.flush();
				consultas.recontarRespostas(r.getPostId());
			});
			case PERFIL -> membros.findById(id).ifPresent(m -> m.ocultar(por, agora));
			case PERGUNTA -> perguntas.findById(id).ifPresent(p -> ocultar(p, por, agora));
			case MENSAGENS -> throw semMensagens();
		}
	}

	/**
	 * O alvo volta para todos. soDoSistema: só se estava escondido na hora (o removido pela equipe fica). suspensa: quem publicou está com a
	 * conta suspensa, e ele espera fora do ar com o resto do que ela publicou. Devolve se ele voltou mesmo.
	 */
	boolean mostrar(Alvo alvo, Long id, boolean soDoSistema, boolean suspensa, Instant agora) {
		String por = ocultoPor(alvo, id);
		if (por == null || soDoSistema && !SISTEMA.equals(por)) {
			return false;
		}
		if (suspensa) {
			ocultar(alvo, id, SUSPENSAO, agora);
			return false;
		}
		switch (alvo) {
			case POST -> posts.findById(id).ifPresent(PostDaComunidade::mostrar);
			case RESPOSTA -> respostas.findById(id).ifPresent(r -> {
				r.mostrar();
				respostas.flush();
				consultas.recontarRespostas(r.getPostId());
			});
			case PERFIL -> membros.findById(id).ifPresent(MembroDaComunidade::mostrar);
			case PERGUNTA -> perguntas.findById(id).ifPresent(this::mostrar);
			case MENSAGENS -> throw semMensagens();
		}
		return true;
	}

	private String ocultoPor(Alvo alvo, Long id) {
		return switch (alvo) {
			case POST -> posts.findById(id).map(PostDaComunidade::getOcultoPor).orElse(null);
			case RESPOSTA -> respostas.findById(id).map(RespostaDaComunidade::getOcultoPor).orElse(null);
			case PERFIL -> membros.findById(id).map(MembroDaComunidade::getOcultoPor).orElse(null);
			case PERGUNTA -> perguntas.findById(id).map(PerguntaDaAula::getOcultaPor).orElse(null);
			case MENSAGENS -> throw semMensagens();
		};
	}

	/** A primeira pergunta leva as que a continuam, com a mesma hora: é por ela que as duas voltam juntas. A que continua sai sozinha. */
	private void ocultar(PerguntaDaAula p, String por, Instant agora) {
		p.ocultar(por, agora);
		avisos.perguntaSaiuDaFila(p.getId());
		continuacoes(p).stream()
			.filter(x -> x.getOcultaEm() == null || x.getOcultaEm().equals(p.getOcultaEm()))
			.forEach(x -> {
				x.ocultar(por, p.getOcultaEm());
				avisos.perguntaSaiuDaFila(x.getId());
			});
	}

	private void mostrar(PerguntaDaAula p) {
		Instant desde = p.getOcultaEm();
		p.mostrar();
		continuacoes(p).stream().filter(x -> desde.equals(x.getOcultaEm())).forEach(PerguntaDaAula::mostrar);
	}

	private List<PerguntaDaAula> continuacoes(PerguntaDaAula p) {
		return p.getContinuaDeId() != null ? List.of()
				: perguntas.conversaInteira(p.getId()).stream().filter(x -> !x.getId().equals(p.getId())).toList();
	}

	/** A conta foi suspensa: sai do ar tudo o que ela publicou e ainda estava à vista. */
	void tirarAsDe(Long conta, Instant agora) {
		perguntas.daConta(conta).stream().filter(p -> !p.respondida()).forEach(p -> avisos.perguntaSaiuDaFila(p.getId()));
		moderacao.ocultarTudoDe(conta, SUSPENSAO, agora);
		consultas.apagarAvisosDasConversasDe(conta);
		recontarConversasDe(conta);
	}

	/** A suspensão foi desfeita: volta o que saiu com ela. O que a equipe removeu continua fora. */
	void devolverAsDe(Long conta) {
		moderacao.mostrarTudoDe(conta, SUSPENSAO);
		recontarConversasDe(conta);
	}

	private void recontarConversasDe(Long conta) {
		consultas.recontar(new Participacao(consultas.participacaoDe(conta).conversas(), Set.of(), Set.of()));
	}

	// ------------------------------------------------------------------ onde está

	/**
	 * Onde estava cada alvo: "no mural", "em Delegar sem medo" (o conteúdo da conversa), "na aula 2 de Delegar sem medo", "no perfil" ou
	 * "nas mensagens".
	 */
	Map<Long, String> onde(List<DenunciaDaComunidade> lista) {
		Map<Long, Long> postDaResposta = new HashMap<>();
		respostas.findAllById(alvos(lista, Alvo.RESPOSTA)).forEach(r -> postDaResposta.put(r.getId(), r.getPostId()));
		List<Long> idsDosPosts = new ArrayList<>(alvos(lista, Alvo.POST));
		idsDosPosts.addAll(postDaResposta.values());
		Map<Long, String> conteudoDoPost = new HashMap<>();
		posts.findAllById(idsDosPosts.stream().distinct().toList()).forEach(p -> {
			if (p.getConteudo() != null) {
				conteudoDoPost.put(p.getId(), p.getConteudo());
			}
		});
		Map<Long, PerguntaDaAula> porPergunta = new HashMap<>();
		perguntas.findAllById(alvos(lista, Alvo.PERGUNTA)).forEach(p -> porPergunta.put(p.getId(), p));
		Map<String, CatalogoService.ConteudoNoMapa> mapa = conteudoDoPost.isEmpty() && porPergunta.isEmpty() ? Map.of() : catalogo.mapa();
		Map<Long, String> onde = new HashMap<>();
		for (DenunciaDaComunidade d : lista) {
			onde.put(d.getId(), switch (d.getAlvo()) {
				case PERFIL -> "no perfil";
				case MENSAGENS -> "nas mensagens";
				case POST -> noMural(mapa, conteudoDoPost.get(d.getAlvoId()));
				case RESPOSTA -> noMural(mapa, conteudoDoPost.get(postDaResposta.get(d.getAlvoId())));
				case PERGUNTA -> naAula(mapa, porPergunta.get(d.getAlvoId()));
			});
		}
		return onde;
	}

	private static List<Long> alvos(List<DenunciaDaComunidade> lista, Alvo alvo) {
		return lista.stream().filter(d -> d.getAlvo() == alvo).map(DenunciaDaComunidade::getAlvoId).toList();
	}

	private static String noMural(Map<String, CatalogoService.ConteudoNoMapa> mapa, String conteudo) {
		CatalogoService.ConteudoNoMapa c = conteudo == null ? null : mapa.get(conteudo);
		return c == null ? "no mural" : "em " + c.nome();
	}

	private static String naAula(Map<String, CatalogoService.ConteudoNoMapa> mapa, PerguntaDaAula p) {
		AulaDaFila aula = p == null ? null : FilaDasPerguntas.aulaDoMapa(mapa, p.getConteudo(), p.getAula());
		if (aula == null) {
			return "nas perguntas das aulas";
		}
		return (aula.numero() == 0 ? "numa aula de " : "na aula " + aula.numero() + " de ") + aula.conteudoNome();
	}

	private static IllegalArgumentException semMensagens() {
		return new IllegalArgumentException("As mensagens são com a ModeracaoDasMensagens");
	}

}
