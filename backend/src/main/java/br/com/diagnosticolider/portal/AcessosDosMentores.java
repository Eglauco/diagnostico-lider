package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;

import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Emails;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.AcessoNoCadastro;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo;
import br.com.diagnosticolider.conteudos.MentoresDoCatalogo.MentorPublico;

/**
 * O acesso dos mentores (V56): o e-mail e a senha que a equipe define no cadastro do mentor, em Conteúdos, Mentores. Cada
 * mentor tem no máximo um acesso, e cada e-mail é de um mentor só. A senha só vale para a conta que nasceu aqui: a de um
 * líder e a da equipe continuam as que a pessoa já usa ({@link PortalService#guardarContaDoMentor}).
 */
@Service
@Transactional
class AcessosDosMentores implements AcessoNoCadastro {

	private final AcessoDoMentorRepository acessos;

	private final MentoresDoCatalogo mentores;

	private final PortalService portal;

	private final JdbcClient banco;

	private final Clock clock;

	AcessosDosMentores(AcessoDoMentorRepository acessos, MentoresDoCatalogo mentores, PortalService portal, JdbcClient banco, Clock clock) {
		this.acessos = acessos;
		this.mentores = mentores;
		this.portal = portal;
		this.banco = banco;
		this.clock = clock;
	}

	@Override
	@Transactional(readOnly = true)
	public Map<Long, Acesso> todos() {
		Map<Long, Integer> esperando = esperando();
		Map<Long, Acesso> mapa = new HashMap<>();
		esperando.forEach((mentor, quantas) -> mapa.put(mentor, semAcesso(quantas)));
		banco.sql("""
				select a.mentor_id, a.email, a.ativo, c.cadastro_de_mentor, c.ultimo_acesso,
				       exists (select 1 from usuario u where lower(u.email) = a.email and u.ativo) as equipe
				  from mentor_acesso a
				  left join portal_conta c on c.email = a.email and c.ativa
				""").query((RowCallbackHandler) rs -> {
			long mentor = rs.getLong("mentor_id");
			Boolean doCadastro = rs.getObject("cadastro_de_mentor", Boolean.class);
			String conta = rs.getBoolean("equipe") ? "EQUIPE" : doCadastro == null ? null : doCadastro ? "MENTOR" : "LIDER";
			OffsetDateTime ultimo = rs.getObject("ultimo_acesso", OffsetDateTime.class);
			mapa.put(mentor, new Acesso(!rs.getBoolean("ativo") ? "DESATIVADO" : conta == null ? "SEM_CONTA" : "ATIVO", rs.getString("email"), conta,
					ultimo == null ? null : ultimo.toInstant(), esperando.getOrDefault(mentor, 0)));
		});
		return mapa;
	}

	@Override
	@Transactional(readOnly = true)
	public Acesso de(long mentorId) {
		// A leitura é SQL: o que mudou agora já precisa estar no banco.
		acessos.flush();
		return todos().getOrDefault(mentorId, semAcesso(0));
	}

	@Override
	public void guardar(long mentorId, String nome, Pedido pedido) {
		String email = PortalService.normalizar(pedido.email());
		String senha = pedido.senha() == null || pedido.senha().isEmpty() ? null : pedido.senha();
		AcessoDoMentor a = acessos.findByMentorId(mentorId).orElse(null);
		if (email.isEmpty()) {
			if (a == null) {
				return;
			}
			throw new RegraNegocioException("Escreva o e-mail. Para o mentor não entrar mais, desative o acesso.").noCampo("email");
		}
		if (a != null && senha == null && email.equals(a.getEmail())) {
			return;
		}
		Emails.problema(email).ifPresent(p -> {
			throw new RegraNegocioException(p).noCampo("email");
		});
		acessos.findByEmail(email).filter(outro -> outro.getMentorId() != mentorId).ifPresent(outro -> {
			String quem = mentores.porId(outro.getMentorId()).map(MentorPublico::nome).orElse("outro mentor");
			throw RegraNegocioException.conflito("Este e-mail já é o acesso de " + quem + ".").noCampo("email");
		});
		Instant agora = clock.instant();
		String antes = a == null ? null : a.getEmail();
		portal.guardarContaDoMentor(antes, email, nome, senha);
		if (a == null) {
			acessos.save(new AcessoDoMentor(mentorId, email, agora));
		}
		else if (!email.equals(antes)) {
			a.mudarEmail(email, agora);
		}
	}

	@Override
	public void mudarSituacao(long mentorId, boolean ativo) {
		AcessoDoMentor a = acessos.findByMentorId(mentorId)
			.orElseThrow(() -> new NaoEncontradoException("Este mentor ainda não tem acesso."));
		if (ativo && !a.isAtivo()) {
			a.ativar(clock.instant());
		}
		else if (!ativo) {
			a.desativar();
		}
	}

	private static Acesso semAcesso(int esperando) {
		return new Acesso("SEM_ACESSO", null, null, null, esperando);
	}

	/** Quantas perguntas sem resposta esperam cada mentor (as de um conteúdo com dois mentores contam para os dois). */
	private Map<Long, Integer> esperando() {
		Map<Long, Integer> mapa = new HashMap<>();
		banco.sql("""
				select cm.mentor_id, count(*) as quantas
				  from comunidade_pergunta p
				  join conteudo c on c.slug = p.conteudo
				  join conteudo_do_mentor cm on cm.conteudo_id = c.id
				 where p.resposta_id is null and p.apagada_em is null and p.oculta_em is null and p.destino = 'MENTOR' and p.comunidade <> 'teste'
				 group by cm.mentor_id
				""").query((RowCallbackHandler) rs -> mapa.put(rs.getLong("mentor_id"), rs.getInt("quantas")));
		return mapa;
	}

}
