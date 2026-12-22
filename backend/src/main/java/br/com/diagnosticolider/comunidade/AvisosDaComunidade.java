package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.AvisosDoPortal;

/**
 * O que a comunidade põe no sino (tipo COMUNIDADE): a resposta nova numa conversa da pessoa ou numa que ela segue, a
 * conversa nova num conteúdo que ela segue, a resposta do mentor a uma pergunta (de quem perguntou ou marcou "Eu
 * também") e as decisões da moderação sobre uma publicação da pessoa. No máximo um aviso por conversa e por dia (a chave): o sino não lota
 * numa conversa movimentada. Só recebe quem ainda está na comunidade da conversa; quem escreveu não recebe.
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
	 * O mentor respondeu: avisa quem perguntou ("O mentor respondeu sua pergunta") e quem marcou "Eu também" ("O mentor
	 * respondeu uma pergunta que você também tinha"). Um aviso por pessoa e resposta: quem perguntou e marcou outra
	 * pergunta da mesma resposta recebe só o da sua. marcaram: quem marcou cada pergunta.
	 */
	void mentorRespondeu(RespostaDoMentor resposta, List<PerguntaDaAula> perguntas, Map<Long, List<Long>> marcaram) {
		String chave = "comunidade:mentor:" + resposta.getId();
		String link = RegrasDaComunidade.linkDaAula(resposta.getConteudo(), resposta.getAula());
		Set<Long> avisados = new HashSet<>();
		for (PerguntaDaAula p : perguntas) {
			if (avisados.add(p.getContaId())) {
				avisos.daComunidade(p.getContaId(), chave, "O mentor respondeu sua pergunta", entreAspas(p.getTexto()), link,
						resposta.getConteudo());
			}
		}
		for (PerguntaDaAula p : perguntas) {
			for (Long conta : marcaram.getOrDefault(p.getId(), List.of())) {
				if (avisados.add(conta)) {
					avisos.daComunidade(conta, chave, "O mentor respondeu uma pergunta que você também tinha", entreAspas(p.getTexto()),
							link, resposta.getConteudo());
				}
			}
		}
	}

	/** A equipe removeu uma publicação (ou o perfil): avisa o autor, com o motivo e até quando ele pode pedir revisão. */
	void publicacaoRemovida(DenunciaDaComunidade d) {
		boolean perfil = d.getAlvo() == DenunciaDaComunidade.Alvo.PERFIL;
		String titulo = perfil ? "Removemos o seu perfil da comunidade" : "Removemos uma publicação sua";
		String texto = "Motivo: " + d.motivo().nome() + ". Se você discorda, peça para revermos até "
				+ Datas.porExtenso(d.getContestavelAte(), clock.instant()) + ".";
		avisos.daComunidade(d.getAutorId(), "comunidade:moderacao:" + d.getId() + ":removido", titulo, texto,
				RegrasDaComunidade.linkDaModeracao(d.getId()), null);
	}

	/** A equipe decidiu a contestação: avisa o autor se a publicação voltou ou se a remoção continua. */
	void contestacaoDecidida(DenunciaDaComunidade d, boolean restaurada) {
		boolean perfil = d.getAlvo() == DenunciaDaComunidade.Alvo.PERFIL;
		String titulo = restaurada ? (perfil ? "Seu perfil voltou para a comunidade" : "Sua publicação voltou para a comunidade")
				: (perfil ? "Mantivemos a remoção do seu perfil" : "Mantivemos a remoção da sua publicação");
		String texto = restaurada ? "Revimos a decisão com o que você explicou e desfizemos a remoção."
				: "Revimos a decisão com o que você explicou, e ela continua valendo.";
		avisos.daComunidade(d.getAutorId(), "comunidade:moderacao:" + d.getId() + ":contestacao", titulo, texto,
				RegrasDaComunidade.linkDaModeracao(d.getId()), null);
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

}
