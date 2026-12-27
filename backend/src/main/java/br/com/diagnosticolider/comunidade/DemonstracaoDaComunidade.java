package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Cargo;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Aulas;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Aviso;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.ComAulas;

/**
 * A comunidade das contas de demonstração (V64): os perfis, as conversas do mural, as perguntas das aulas e as respostas, com datas de
 * antes de agora. Tudo entra na comunidade das contas de teste, que os líderes de verdade não veem. Pode rodar de novo: o que já existe
 * fica como está, e entra só o que falta (a conta dos revisores que voltou de uma exclusão, por exemplo).
 */
@Component
@Transactional
public class DemonstracaoDaComunidade {

	/** Uma passagem da trajetória. fim: nulo se é o cargo de hoje. */
	public record Passagem(String cargo, Integer inicio, Integer fim, String detalhe) {
	}

	/** O perfil na comunidade. momento: primeira, lideres, gerencia ou transicao (nulo no mentor). */
	public record Perfil(String linha, String sobre, List<String> temas, String momento, List<Passagem> trajetoria) {
	}

	/** Uma resposta no mural. depois: quantos minutos depois da conversa. pai: a resposta (pela ordem, de 0) que ela responde. */
	public record Resposta(String de, int depois, Integer pai, String texto, List<String> ajudou) {
	}

	/** Uma conversa do mural, há tantos dias. conteudo: de qual conteúdo no ar ela fala (pela ordem, de 0). seguem: quem a segue. */
	public record Conversa(String de, int ha, String hora, Integer conteudo, String texto, List<String> ajudou, List<String> seguem,
			List<Resposta> respostas) {
	}

	/** A resposta de um mentor ou da equipe ("EQUIPE"). resolveu: quem marcou que ela resolveu a dúvida. */
	public record RespostaDaPergunta(String de, int depois, String texto, List<String> resolveu) {
	}

	/** Uma pergunta numa aula (pela ordem, de 1). nome: quem vê o nome (NINGUEM, MENTOR ou TODOS). resposta: nula se ainda espera. */
	public record Pergunta(String de, int ha, String hora, int conteudo, int aula, String nome, List<String> euTambem, String texto,
			RespostaDaPergunta resposta) {
	}

	/** Quem participa: a conta, o nome e o cadastro de mentor de demonstração (nulo: não é mentor). */
	public record Pessoa(long conta, String nome, Long mentor) {
	}

	/** Os participantes que existem agora, pela chave de cada um nos textos. */
	public record Elenco(Map<String, Pessoa> pessoas) {

		Long conta(String chave) {
			Pessoa p = pessoas.get(chave);
			return p == null ? null : p.conta();
		}

		/** As contas destas chaves (quem não existe agora fica de fora). */
		List<Long> contas(List<String> chaves) {
			return chaves == null ? List.of() : chaves.stream().map(this::conta).filter(Objects::nonNull).toList();
		}
	}

	private final MembroDaComunidadeRepository membros;

	private final PostDaComunidadeRepository posts;

	private final RespostaDaComunidadeRepository respostas;

	private final PerguntaDaAulaRepository perguntas;

	private final RespostaDoMentorRepository doMentor;

	private final ConsultasDaComunidade comunidade;

	private final ConsultasDasPerguntas marcas;

	private final RitualDaSemana ritual;

	private final DemonstracaoDoPortal portal;

	private final JdbcClient banco;

	DemonstracaoDaComunidade(MembroDaComunidadeRepository membros, PostDaComunidadeRepository posts,
			RespostaDaComunidadeRepository respostas, PerguntaDaAulaRepository perguntas, RespostaDoMentorRepository doMentor,
			ConsultasDaComunidade comunidade, ConsultasDasPerguntas marcas, RitualDaSemana ritual, DemonstracaoDoPortal portal,
			JdbcClient banco) {
		this.membros = membros;
		this.posts = posts;
		this.respostas = respostas;
		this.perguntas = perguntas;
		this.doMentor = doMentor;
		this.comunidade = comunidade;
		this.marcas = marcas;
		this.ritual = ritual;
		this.portal = portal;
		this.banco = banco;
	}

	// ------------------------------------------------------------------ os perfis

	/** A pessoa entrou na comunidade, aceitou as regras e preencheu o perfil. */
	public void entrar(Pessoa pessoa, Perfil perfil, Instant desde) {
		String busca = EntradaNaComunidade.buscaDoMembro(pessoa.nome(), perfil.linha(), perfil.temas());
		var membro = new MembroDaComunidade(pessoa.conta(), RegrasDaComunidade.novoCodigo(pessoa.nome()), RegrasDaComunidade.TESTE, busca, desde);
		membro.aceitarRegras(desde);
		membro.salvarPerfil(perfil.linha(), perfil.sobre(), JsonDoPerfil.temas(perfil.temas()), JsonDoPerfil.trajetoria(perfil.trajetoria()
			.stream()
			.map(p -> new Cargo(p.cargo(), p.inicio(), p.fim(), p.detalhe()))
			.toList()), perfil.momento(), perfil.momento() != null, busca, desde);
		membros.saveAndFlush(membro);
	}

	/** A Pergunta de segunda desta semana, se a comunidade de teste ainda não tem (ela nasceu depois da segunda). Fora da transação dos dados. */
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public void perguntaDaSemana() {
		ritual.aoSubir();
	}

	// ------------------------------------------------------------------ o mural

	/** Publica as conversas, com as respostas e as reações de quem existe agora. */
	public void conversar(List<Conversa> conversas, Elenco elenco, List<ComAulas> conteudos, Instant agora) {
		conversas.forEach(c -> conversa(c, elenco, conteudos, agora));
	}

	private void conversa(Conversa c, Elenco elenco, List<ComAulas> conteudos, Instant agora) {
		Long autor = elenco.conta(c.de());
		if (autor == null) {
			return;
		}
		PostDaComunidade post = jaPublicado(autor, c.texto()).orElseGet(() -> posts.saveAndFlush(PostDaComunidade.conversa(RegrasDaComunidade.TESTE,
				autor, c.texto(), c.conteudo() == null || conteudos.isEmpty() ? null : doLugar(conteudos, c.conteudo()).slug(),
				TermosDaBusca.normalizar(elenco.pessoas().get(c.de()).nome(), c.texto()), DemonstracaoDoPortal.ha(c.ha(), c.hora(), agora))));
		Instant comecou = post.getCriadoEm();
		reagir(elenco.contas(c.ajudou()), "POST", post.getId(), comecou.plus(Duration.ofMinutes(35)), agora);
		elenco.contas(c.seguem()).forEach(conta -> comunidade.seguir(conta, post.getId(), DemonstracaoDoPortal.antesDe(comecou.plusSeconds(5400), agora, 3)));

		List<Long> naOrdem = new ArrayList<>();
		Instant ultima = comecou;
		Instant deOutro = null;
		for (int i = 0; i < c.respostas().size(); i++) {
			Resposta r = c.respostas().get(i);
			Long quem = elenco.conta(r.de());
			Long pai = r.pai() == null ? null : naOrdem.get(r.pai());
			// Quem respondia a alguém que não está mais aqui também fica de fora: a frase não faria sentido sozinha.
			if (quem == null || r.pai() != null && pai == null) {
				naOrdem.add(null);
				continue;
			}
			Instant em = DemonstracaoDoPortal.antesDe(comecou.plus(Duration.ofMinutes(r.depois())), agora, 2 * (c.respostas().size() - i));
			RespostaDaComunidade resposta = jaRespondido(post.getId(), quem, r.texto()).orElseGet(() -> respostas.saveAndFlush(new RespostaDaComunidade(
					post.getId(), pai, quem, r.texto(), TermosDaBusca.normalizar(elenco.pessoas().get(r.de()).nome(), r.texto()), em)));
			naOrdem.add(resposta.getId());
			reagir(elenco.contas(r.ajudou()), "RESPOSTA", resposta.getId(), em.plus(Duration.ofMinutes(18)), agora);
			comunidade.recontarReacoesDaResposta(resposta.getId());
			ultima = resposta.getCriadoEm().isAfter(ultima) ? resposta.getCriadoEm() : ultima;
			if (!quem.equals(autor)) {
				deOutro = resposta.getCriadoEm();
			}
		}
		comunidade.recontarReacoesDoPost(post.getId());
		comunidade.recontarRespostas(post.getId());
		comunidade.marcarAtividade(post.getId(), ultima);
		if (deOutro != null) {
			portal.avisar(autor, new Aviso(false, "comunidade:post:" + post.getId() + ":" + LocalDate.ofInstant(deOutro, Datas.FUSO),
					"Resposta nova na sua conversa", entreAspas(c.texto()), RegrasDaComunidade.link(post.getId()), post.getConteudo(), deOutro,
					deOutro.isBefore(agora.minus(Duration.ofDays(1)))));
		}
	}

	private void reagir(List<Long> contas, String alvo, Long id, Instant em, Instant agora) {
		for (int i = 0; i < contas.size(); i++) {
			comunidade.reagir(contas.get(i), alvo, id, "AJUDOU", DemonstracaoDoPortal.antesDe(em.plus(Duration.ofMinutes(47L * i)), agora, 1));
		}
	}

	private Optional<PostDaComunidade> jaPublicado(Long autor, String texto) {
		return um("select id from comunidade_post where autor_id = :autor and texto = :texto order by id limit 1",
				Map.of("autor", autor, "texto", texto))
			.flatMap(posts::findById);
	}

	private Optional<RespostaDaComunidade> jaRespondido(Long post, Long autor, String texto) {
		return um("select id from comunidade_resposta where post_id = :post and autor_id = :autor and texto = :texto order by id limit 1",
				Map.of("post", post, "autor", autor, "texto", texto))
			.flatMap(respostas::findById);
	}

	// ------------------------------------------------------------------ as perguntas das aulas

	/** Faz as perguntas e responde as que já têm resposta. As outras esperam os mentores de demonstração. */
	public void perguntar(List<Pergunta> feitas, Elenco elenco, List<ComAulas> conteudos, Instant agora) {
		if (!conteudos.isEmpty()) {
			feitas.forEach(p -> pergunta(p, elenco, conteudos, agora));
		}
	}

	private void pergunta(Pergunta p, Elenco elenco, List<ComAulas> conteudos, Instant agora) {
		Long autor = elenco.conta(p.de());
		if (autor == null) {
			return;
		}
		ComAulas conteudo = doLugar(conteudos, p.conteudo());
		Aulas aula = conteudo.aulas().get(Math.min(p.aula(), conteudo.aulas().size()) - 1);
		PerguntaDaAula pergunta = um("select id from comunidade_pergunta where conta_id = :autor and texto = :texto order by id limit 1",
				Map.of("autor", autor, "texto", p.texto()))
			.flatMap(perguntas::findById)
			.orElseGet(() -> {
				var nova = new PerguntaDaAula(autor, RegrasDaComunidade.TESTE, conteudo.slug(), aula.id(), p.texto(), null,
						TermosDaBusca.normalizar(p.texto()), DemonstracaoDoPortal.ha(p.ha(), p.hora(), agora));
				nova.mostrarNome(QuemVeONome.valueOf(p.nome()));
				return perguntas.saveAndFlush(nova);
			});
		List<Long> tambem = elenco.contas(p.euTambem());
		for (int i = 0; i < tambem.size(); i++) {
			marcas.marcar(tambem.get(i), pergunta.getId(),
					DemonstracaoDoPortal.antesDe(pergunta.getCriadoEm().plus(Duration.ofMinutes(90L + 61L * i)), agora, 1));
		}
		marcas.recontar(pergunta.getId());
		if (p.resposta() == null) {
			esperar(pergunta, conteudo, aula, elenco);
		}
		else {
			responder(pergunta, p.resposta(), elenco, agora);
		}
	}

	private void responder(PerguntaDaAula pergunta, RespostaDaPergunta r, Elenco elenco, Instant agora) {
		// Quem não está no elenco é a equipe.
		Pessoa mentor = elenco.pessoas().get(r.de());
		if (!pergunta.respondida()) {
			Instant em = DemonstracaoDoPortal.antesDe(pergunta.getCriadoEm().plus(Duration.ofMinutes(r.depois())), agora, 2);
			RespostaDoMentor nova = doMentor.saveAndFlush(
					mentor != null ? RespostaDoMentor.doMentor(pergunta.getConteudo(), pergunta.getAula(), r.texto(), em, mentor.mentor(), mentor.nome())
							: new RespostaDoMentor(pergunta.getConteudo(), pergunta.getAula(), r.texto(), em, null, "Demonstração"));
			pergunta.responder(nova.getId());
			perguntas.saveAndFlush(pergunta);
			portal.avisar(pergunta.getContaId(), new Aviso(false, "comunidade:mentor:" + nova.getId(),
					(mentor != null ? mentor.nome() : "A equipe") + " respondeu sua pergunta", entreAspas(pergunta.getTexto()),
					RegrasDaComunidade.linkDaAula(pergunta.getConteudo(), pergunta.getAula(), pergunta.raiz()), pergunta.getConteudo(), em,
					em.isBefore(agora.minus(Duration.ofDays(6)))));
		}
		RespostaDoMentor resposta = doMentor.findById(pergunta.getRespostaId()).orElseThrow();
		elenco.contas(r.resolveu())
			.forEach(conta -> marcas.marcarResolveu(conta, resposta.getId(),
					DemonstracaoDoPortal.antesDe(resposta.getRespondidaEm().plus(Duration.ofHours(3)), agora, 1)));
		marcas.recontarResolveu(resposta.getId());
	}

	/** A pergunta espera os mentores de demonstração, que veem o aviso no sino. */
	private void esperar(PerguntaDaAula pergunta, ComAulas conteudo, Aulas aula, Elenco elenco) {
		if (pergunta.respondida()) {
			return;
		}
		var aviso = new Aviso(true, "mentor:pergunta:" + pergunta.getId(), "Pergunta nova numa aula sua",
				conteudo.nome() + ", " + aula.nome() + ": " + entreAspas(pergunta.getTexto()), RegrasDaComunidade.linkDoMentor(pergunta.getId()),
				conteudo.slug(), pergunta.getCriadoEm(), false);
		elenco.pessoas().values().stream().filter(p -> p.mentor() != null).forEach(p -> portal.avisar(p.conta(), aviso));
	}

	// ------------------------------------------------------------------ apoio

	/** O conteúdo deste lugar da lista (com menos conteúdos no ar, o último). */
	private static ComAulas doLugar(List<ComAulas> conteudos, int lugar) {
		return conteudos.get(Math.min(lugar, conteudos.size() - 1));
	}

	private Optional<Long> um(String sql, Map<String, ?> parametros) {
		return banco.sql(sql).params(parametros).query(Long.class).optional();
	}

	private static String entreAspas(String texto) {
		return "“" + RegrasDaComunidade.comeco(texto, AvisosDaComunidade.TRECHO) + "”";
	}

}
