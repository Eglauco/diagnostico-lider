package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.suporte.Atendimento.Quem;

/** Quem atende: os usuários do painel com o nome e a foto que o líder vê, e se cada um está disponível agora. */
@Component
class EquipeDoSuporte {

	enum Presenca {

		DISPONIVEL,

		/** Continua com as conversas que tem, mas não conta para a fila nem é chamado. */
		PAUSA,

		FORA

	}

	/** nomeNoPainel: o do cadastro; nome: o que o líder vê. saudacao: a mensagem que sai quando a pessoa assume (nula: nenhuma). */
	record Atendente(long id, String nomeNoPainel, boolean ativo, boolean atende, String nome, String foto, String saudacao, Presenca presenca,
			Instant desde) {

		boolean disponivel() {
			return ativo && atende && presenca == Presenca.DISPONIVEL;
		}

	}

	/** A saudação de quem começa a atender (cada um muda a sua). */
	static final String SAUDACAO = "Oi, {nome}! Sou {atendente}, do suporte. Já estou lendo a sua mensagem.";

	private static final String TODOS = """
			select u.id, u.nome as no_painel, u.ativo, a.atende, a.nome, a.foto, a.saudacao, a.situacao, a.situacao_em
			  from usuario u left join suporte_atendente a on a.usuario_id = u.id
			""";

	private final JdbcClient banco;

	private final RegistroDoSuporte registro;

	private final Clock clock;

	EquipeDoSuporte(JdbcClient banco, RegistroDoSuporte registro, Clock clock) {
		this.banco = banco;
		this.registro = registro;
		this.clock = clock;
	}

	/** Todo usuário do painel, atenda ou não. */
	List<Atendente> usuarios() {
		return ler(TODOS + " order by u.nome, u.id", null);
	}

	/** Quem atende e pode entrar no painel. */
	List<Atendente> atendentes() {
		return ler(TODOS + " where u.ativo and a.atende order by a.nome, u.id", null);
	}

	Optional<Atendente> daId(long usuario) {
		return ler(TODOS + " where u.id = :id", usuario).stream().findFirst();
	}

	/** Os e-mails de quem atende, para o aviso de que há alguém esperando. */
	List<String> emails() {
		return banco.sql("select u.email from usuario u join suporte_atendente a on a.usuario_id = u.id where u.ativo and a.atende order by u.id")
			.query(String.class)
			.list();
	}

	private List<Atendente> ler(String sql, Long id) {
		var consulta = banco.sql(sql);
		return (id == null ? consulta : consulta.param("id", id)).query((rs, n) -> {
			boolean tem = rs.getString("nome") != null;
			return new Atendente(rs.getLong("id"), rs.getString("no_painel"), rs.getBoolean("ativo"), tem && rs.getBoolean("atende"),
					tem ? rs.getString("nome") : primeiroNome(rs.getString("no_painel")), rs.getString("foto"), rs.getString("saudacao"),
					tem ? Presenca.valueOf(rs.getString("situacao")) : Presenca.FORA, BancoDoSuporte.instante(rs, "situacao_em"));
		}).list();
	}

	/** O cadastro de quem atende. Quem ainda não tem ganha um, com o primeiro nome e a saudação de sempre. */
	Atendente garantir(long usuario) {
		Atendente a = daId(usuario).orElseThrow(() -> ErrosDoSuporte.naoEncontrado("Usuário não encontrado."));
		if (a.desde() != null) {
			return a;
		}
		Instant agora = RegrasDoSuporte.agora(clock);
		banco.sql("""
				insert into suporte_atendente (usuario_id, atende, nome, saudacao, situacao, situacao_em) values (:id, false, :nome, :saudacao, 'FORA', :agora)
				on conflict (usuario_id) do nothing
				""").param("id", usuario).param("nome", a.nome()).param("saudacao", SAUDACAO).param("agora", BancoDoSuporte.data(agora)).update();
		return daId(usuario).orElseThrow();
	}

	/** Liga ou desliga o atendimento de alguém e muda o que o líder vê. Nulo: fica como está. */
	void salvar(long usuario, Boolean atende, String nome, String saudacao) {
		garantir(usuario);
		banco.sql("""
				update suporte_atendente set atende = coalesce(cast(:atende as boolean), atende), nome = coalesce(cast(:nome as varchar), nome),
				       saudacao = case when cast(:saudacao as varchar) is null then saudacao else nullif(:saudacao, '') end
				 where usuario_id = :id
				""").param("atende", atende).param("nome", nome).param("saudacao", saudacao).param("id", usuario).update();
	}

	void trocarFoto(long usuario, String chave) {
		banco.sql("update suporte_atendente set foto = cast(:foto as varchar) where usuario_id = :id").param("foto", chave).param("id", usuario).update();
	}

	/** Quem ainda não atendia começa a atender (escolheu "disponível", ou assumiu uma conversa). Dentro de uma transação. */
	void passaAAtender(long usuario) {
		int mudou = banco.sql("update suporte_atendente set atende = true where usuario_id = :id and not atende").param("id", usuario).update();
		if (mudou > 0) {
			registro.anotarNoGeral("ATENDE", Quem.EQUIPE, usuario, "passou a atender");
		}
	}

	/**
	 * Muda a presença, se mudou mesmo. Dentro de uma transação. quem: a própria pessoa (EQUIPE) ou o sistema (caiu, parou de mexer);
	 * porque: para o registro.
	 */
	boolean mudar(long usuario, Presenca nova, Quem quem, String porque) {
		Instant agora = RegrasDoSuporte.agora(clock);
		int mudou = banco.sql("""
				update suporte_atendente set situacao = :nova, situacao_em = :agora
				 where usuario_id = :id and situacao <> :nova
				""").param("nova", nova.name()).param("agora", BancoDoSuporte.data(agora)).param("id", usuario).update();
		if (mudou == 0) {
			return false;
		}
		String agoraEsta = switch (nova) {
			case DISPONIVEL -> "disponível";
			case PAUSA -> "em pausa";
			case FORA -> "fora";
		};
		registro.anotarNoGeral("PRESENCA", quem, usuario, agoraEsta + (porque == null ? "" : ": " + porque));
		return true;
	}

	static String primeiroNome(String nome) {
		String limpo = nome == null ? "" : nome.strip();
		String primeiro = limpo.split("\\s+")[0];
		String curto = primeiro.length() < 2 ? limpo : primeiro;
		return curto.isEmpty() ? "Equipe" : curto.substring(0, Math.min(40, curto.length()));
	}

}
