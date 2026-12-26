package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.portal.AvisosDoPortal;
import br.com.diagnosticolider.portal.MentoresDoPortal.ComAcesso;

/**
 * O que a comunidade põe no sino (tipo COMUNIDADE): a resposta nova numa conversa da pessoa ou numa que ela segue, a
 * conversa nova num conteúdo que ela segue, a resposta a uma pergunta de uma aula (de quem perguntou ou marcou "Eu
 * também") e as decisões da moderação sobre uma publicação da pessoa. No máximo um aviso por conversa e por dia (a chave): o sino não lota
 * numa conversa movimentada. Só recebe quem ainda está na comunidade da conversa; quem escreveu não recebe.
 * Os mentores têm os seus (tipo MENTOR, V56): a pergunta nova numa aula deles, o lembrete e o "Resolveu minha dúvida".
 */
@Component
class AvisosDaComunidade {

	/** O tamanho do trecho da conversa no aviso. */
	static final int TRECHO = 90;

	private final AvisosDoPortal avisos;

	private final ConsultasDaComunidade consultas;

	private final Clock clock;

	AvisosDaComunidade(AvisosDoPortal avisos, ConsultasDaComunidade consultas, Clock clock) {
		this.avisos = avisos;
		this.consultas = consultas;
		this.clock = clock;
	}

	/** Uma resposta nova: avisa o autor da conversa e quem a segue, menos quem respondeu. */
	void respostaNova(PostDaComunidade post, Long quemRespondeu) {
		Set<Long> para = new LinkedHashSet<>();
		if (post.getAutorId() != null) {
			para.add(post.getAutorId());
		}
		para.addAll(consultas.seguidores(post.getId()));
		para.remove(quemRespondeu);
		// Quem denunciou a conversa não a vê mais: nem os avisos dela.
		para.removeAll(consultas.quemOcultou(CartoesDaComunidade.POST, post.getId()));
		// Quem bloqueou quem respondeu (ou foi bloqueado por ele) não vê a resposta: nem o aviso dela.
		para.removeAll(consultas.bloqueiosDe(quemRespondeu));
		String texto = "“" + RegrasDaComunidade.comeco(post.getTexto(), TRECHO) + "”";
		for (Long conta : naComunidade(para, post.getComunidade())) {
			boolean autor = conta.equals(post.getAutorId());
			avisos.daComunidade(conta, chave(post), autor ? "Resposta nova na sua conversa" : "Resposta nova numa conversa que você segue", texto,
					RegrasDaComunidade.link(post.getId()), post.getConteudo());
		}
	}

	/** Uma conversa nova sobre um conteúdo: avisa quem segue o conteúdo nesta comunidade, menos quem escreveu. */
	void conversaNova(PostDaComunidade post, String nomeDoConteudo, String nomeDoAutor) {
		if (post.getConteudo() == null) {
			return;
		}
		Set<Long> para = new LinkedHashSet<>(consultas.seguidoresDoConteudo(post.getConteudo()));
		para.remove(post.getAutorId());
		if (post.getAutorId() != null) {
			para.removeAll(consultas.bloqueiosDe(post.getAutorId()));
		}
		String texto = RegrasDaComunidade.primeiroNome(nomeDoAutor) + " escreveu: “" + RegrasDaComunidade.comeco(post.getTexto(), TRECHO) + "”";
		for (Long conta : naComunidade(para, post.getComunidade())) {
			avisos.daComunidade(conta, chave(post), "Conversa nova sobre " + nomeDoConteudo, texto, RegrasDaComunidade.link(post.getId()),
					post.getConteudo());
		}
	}

	/**
	 * A pergunta tem resposta: avisa quem perguntou ("Alê Prates respondeu sua pergunta" ou "A equipe respondeu sua
	 * pergunta") e quem marcou "Eu também" ("... respondeu uma pergunta que você também tinha"). Um aviso por pessoa e
	 * resposta: quem perguntou e marcou outra pergunta da mesma resposta recebe só o da sua. marcaram: quem marcou cada
	 * pergunta.
	 */
	void respondida(RespostaDoMentor resposta, List<PerguntaDaAula> perguntas, Map<Long, List<Long>> marcaram) {
		String chave = "comunidade:mentor:" + resposta.getId();
		String quem = resposta.doMentor() ? resposta.getMentorNome() : "A equipe";
		Set<Long> avisados = new HashSet<>();
		for (PerguntaDaAula p : perguntas) {
			if (avisados.add(p.getContaId())) {
				avisos.daComunidade(p.getContaId(), chave, quem + " respondeu sua pergunta", entreAspas(p.getTexto()), linkDaResposta(p),
						resposta.getConteudo());
			}
		}
		for (PerguntaDaAula p : perguntas) {
			for (Long conta : marcaram.getOrDefault(p.getId(), List.of())) {
				if (avisados.add(conta)) {
					avisos.daComunidade(conta, chave, quem + " respondeu uma pergunta que você também tinha", entreAspas(p.getTexto()),
							linkDaResposta(p), resposta.getConteudo());
				}
			}
		}
	}

	/** A resposta fica na aula; a de uma pergunta à equipe, nas "Minhas perguntas" de quem perguntou. */
	private static String linkDaResposta(PerguntaDaAula p) {
		return p.isParticular() ? RegrasDaComunidade.linkDaMinhaPergunta(p.raiz())
				: RegrasDaComunidade.linkDaAula(p.getConteudo(), p.getAula(), p.raiz());
	}

	// ------------------------------------------------------------------ os mentores

	/**
	 * Uma pergunta chegou aos mentores do conteúdo (nova, "Perguntar de novo" ou passada pela equipe). onde: o conteúdo e
	 * a aula. Quem ainda não criou a conta fica sabendo pelo e-mail quando entrar; o mentor que perguntou não se avisa.
	 */
	void perguntaNova(PerguntaDaAula p, String onde, List<ComAcesso> mentores) {
		String chave = chaveDaPergunta(p.getId());
		String titulo = "Pergunta nova numa aula sua";
		if (p.getPassadaPor() != null) {
			// A mesma pergunta pode voltar ao mentor: cada volta é um aviso.
			chave += ":passada:" + p.getChegouEm().getEpochSecond();
			titulo = "A equipe passou uma pergunta para você";
		}
		else if (p.getContinuaDeId() != null) {
			titulo = "Uma dúvida continua depois da resposta";
		}
		for (ComAcesso m : mentores) {
			if (m.contaId() != null && !m.contaId().equals(p.getContaId())) {
				avisos.doMentor(m.contaId(), chave, titulo, onde + ": " + entreAspas(p.getTexto()), RegrasDaComunidade.linkDoMentor(p.getId()),
						p.getConteudo());
			}
		}
	}

	/** A pergunta já não espera o mentor (respondida, passada ou excluída): os avisos dela saem do sino. */
	void perguntaSaiuDaFila(Long pergunta) {
		avisos.resolvidoParaOMentor(chaveDaPergunta(pergunta));
	}

	/**
	 * O lembrete das perguntas paradas: um só para todas. A chave é a da mais antiga, para o lembrete sair do sino quando
	 * ela for respondida.
	 */
	void lembrete(Long conta, PerguntaDaAula maisAntiga, int quantas) {
		avisos.doMentor(conta, chaveDaPergunta(maisAntiga.getId()) + ":lembrete",
				quantas == 1 ? "Uma pergunta ainda espera a sua resposta" : Numeros.milhar(quantas) + " perguntas ainda esperam a sua resposta",
				(quantas == 1 ? "" : "A mais antiga: ") + entreAspas(maisAntiga.getTexto()), RegrasDaComunidade.linkDoMentor(maisAntiga.getId()),
				maisAntiga.getConteudo());
	}

	/** Alguém tocou em "Resolveu minha dúvida" (só na primeira vez de cada resposta, e sem dizer quem). */
	void resolveuADuvida(Long conta, RespostaDoMentor resposta, String pergunta) {
		avisos.doMentor(conta, "mentor:resolveu:" + resposta.getId(), "Sua resposta resolveu uma dúvida", entreAspas(pergunta),
				RegrasDaComunidade.linkDaRespostaDoMentor(resposta.getId()), resposta.getConteudo());
	}

	private static String chaveDaPergunta(Long id) {
		return "mentor:pergunta:" + id;
	}

	/** A equipe removeu uma publicação (ou o perfil): avisa o autor, com o motivo e até quando ele pode pedir revisão. */
	void publicacaoRemovida(DenunciaDaComunidade d) {
		if (d.getAutorId() == null) {
			return;
		}
		String titulo = switch (d.getAlvo()) {
			case PERFIL -> "Removemos o seu perfil da comunidade";
			case MENSAGENS -> "Pausamos as suas mensagens";
			case POST, RESPOSTA -> "Removemos uma publicação sua";
		};
		String texto = "Motivo: " + d.motivo().nome() + ". " + pausa(d) + "Se você discorda, peça para revermos até "
				+ Datas.porExtenso(d.getContestavelAte(), clock.instant()) + ".";
		avisos.daComunidade(d.getAutorId(), "comunidade:moderacao:" + d.getId() + ":removido", titulo, texto,
				RegrasDaComunidade.linkDaModeracao(d.getId()), null);
	}

	/**
	 * A equipe decidiu a contestação: avisa o autor se a publicação voltou ou se a remoção continua. outraPausa: até quando outra
	 * decisão ainda deixa as mensagens dele pausadas (nulo: nenhuma), para o aviso não dizer que ele já pode conversar.
	 */
	void contestacaoDecidida(DenunciaDaComunidade d, boolean restaurada, Instant outraPausa) {
		if (d.getAutorId() == null) {
			return;
		}
		boolean mensagens = d.getAlvo() == DenunciaDaComunidade.Alvo.MENSAGENS;
		// A pausa pode ter acabado (no prazo, ou porque a equipe liberou) antes de a contestação ser vista.
		boolean jaVoltou = mensagens && !restaurada && outraPausa == null && !d.pausada(clock.instant());
		String titulo = switch (d.getAlvo()) {
			case PERFIL -> restaurada ? "Seu perfil voltou para a comunidade" : "Mantivemos a remoção do seu perfil";
			case MENSAGENS -> restaurada ? outraPausa == null ? "As suas mensagens voltaram" : "Desfizemos uma decisão sobre as suas mensagens"
					: jaVoltou ? "Mantivemos a decisão sobre as suas mensagens" : "Mantivemos a pausa das suas mensagens";
			case POST, RESPOSTA -> restaurada ? "Sua publicação voltou para a comunidade" : "Mantivemos a remoção da sua publicação";
		};
		String texto = depoisDaRevisao(restaurada, mensagens, jaVoltou, outraPausa);
		avisos.daComunidade(d.getAutorId(), "comunidade:moderacao:" + d.getId() + ":contestacao", titulo, texto,
				RegrasDaComunidade.linkDaModeracao(d.getId()), null);
	}

	private String depoisDaRevisao(boolean restaurada, boolean mensagens, boolean jaVoltou, Instant outraPausa) {
		String revimos = "Revimos a decisão com o que você explicou";
		if (restaurada && outraPausa != null) {
			return revimos + " e a desfizemos. Outra decisão ainda vale: as suas mensagens ficam pausadas " + ate(outraPausa) + ".";
		}
		if (restaurada) {
			return revimos + " e desfizemos " + (mensagens ? "a pausa." : "a remoção.");
		}
		return jaVoltou ? revimos + ", e ela continua no registro. A pausa já acabou: você pode conversar."
				: revimos + ", e ela continua valendo.";
	}

	/** A equipe acabou com a pausa das mensagens antes do prazo: avisa a pessoa. */
	void pausaEncerrada(DenunciaDaComunidade d) {
		if (d.getAutorId() != null) {
			avisos.daComunidade(d.getAutorId(), "comunidade:moderacao:" + d.getId() + ":liberada", "As suas mensagens voltaram",
					"A equipe encerrou a pausa. Você já pode conversar de novo.", RegrasDaComunidade.linkDaModeracao(d.getId()), null);
		}
	}

	private static String entreAspas(String texto) {
		return "“" + RegrasDaComunidade.comeco(texto, TRECHO) + "”";
	}

	/** A chave do aviso: a conversa e o dia (em Brasília). */
	private String chave(PostDaComunidade post) {
		return "comunidade:post:" + post.getId() + ":" + LocalDate.ofInstant(clock.instant(), Datas.FUSO);
	}

	/** Das contas, as que estão hoje na comunidade (na ordem dada). */
	private Collection<Long> naComunidade(Set<Long> contas, String comunidade) {
		if (contas.isEmpty()) {
			return Set.of();
		}
		Set<Long> dentro = consultas.naComunidade(contas, comunidade);
		return contas.stream().filter(dentro::contains).toList();
	}

	/** Até quando vale a pausa das mensagens (vazio nas outras decisões). */
	private String pausa(DenunciaDaComunidade d) {
		if (d.pausadaAte() == null) {
			return "";
		}
		return "A pausa vale " + ate(d.pausadaAte()) + ". ";
	}

	private String ate(Instant fim) {
		return PausaDasMensagens.semPrazo(fim) ? "até a equipe liberar" : "até " + Datas.porExtenso(fim, clock.instant());
	}

}
