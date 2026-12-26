package br.com.diagnosticolider.comunidade;

import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cartao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.PessoaBloqueada;

/**
 * Quem foi bloqueado por outros líderes, para a equipe olhar o que essa pessoa anda escrevendo (V64): a Apple pede que o bloqueio também
 * avise quem cuida do app. A equipe vê quantas pessoas bloquearam, nunca quem.
 */
@Service
class BloqueiosDaComunidade {

	/** O que o banco conta de cada pessoa bloqueada. */
	private record Contagem(Long contaId, int pessoas, Instant ultimoEm, int novos, boolean suspensa, boolean teste) {
	}

	private final JdbcClient banco;

	private final ConsultasDaComunidade consultas;

	private final EntradaNaComunidade entrada;

	BloqueiosDaComunidade(JdbcClient banco, ConsultasDaComunidade consultas, EntradaNaComunidade entrada) {
		this.banco = banco;
		this.consultas = consultas;
		this.entrada = entrada;
	}

	/** Quem foi bloqueado nos últimos 90 dias: primeiro quem tem bloqueio que a equipe ainda não viu, depois o mais recente. */
	@Transactional(readOnly = true)
	public List<PessoaBloqueada> lista() {
		List<Contagem> contagens = banco.sql("""
				select c.id, not c.ativa as suspensa, c.teste, count(*) as pessoas, max(b.criado_em) as ultimo,
				       count(*) filter (where b.visto_em is null) as novos
				  from comunidade_bloqueio b join portal_conta c on c.id = b.bloqueado_id
				 where b.criado_em >= :desde
				 group by c.id
				 order by count(*) filter (where b.visto_em is null) = 0, max(b.criado_em) desc
				""")
			.param("desde", desde(), Types.TIMESTAMP_WITH_TIMEZONE)
			.query((rs, n) -> new Contagem(rs.getLong("id"), rs.getInt("pessoas"), rs.getObject("ultimo", OffsetDateTime.class).toInstant(),
					rs.getInt("novos"), rs.getBoolean("suspensa"), rs.getBoolean("teste")))
			.list();
		Map<Long, Cartao> cartoes = consultas.cartoes(contagens.stream().map(Contagem::contaId).toList());
		return contagens.stream().map(x -> {
			Cartao c = cartoes.get(x.contaId());
			return c == null ? null : new PessoaBloqueada(c.codigo(), c.nome(), x.pessoas(), x.ultimoEm(), x.novos(), x.suspensa(), x.teste());
		}).filter(Objects::nonNull).toList();
	}

	/** Quantas pessoas têm bloqueio que a equipe ainda não viu (o número da aba). */
	@Transactional(readOnly = true)
	public int porVer() {
		return banco.sql("select count(distinct bloqueado_id) from comunidade_bloqueio where visto_em is null and criado_em >= :desde")
			.param("desde", desde(), Types.TIMESTAMP_WITH_TIMEZONE)
			.query(Integer.class)
			.single();
	}

	/** A equipe viu os bloqueios desta pessoa (o código do perfil). */
	@Transactional
	public void visto(String codigo) {
		banco.sql("""
				update comunidade_bloqueio set visto_em = :agora
				 where visto_em is null and bloqueado_id = (select conta_id from comunidade_membro where codigo = :codigo)
				""")
			.param("agora", entrada.agora().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("codigo", codigo)
			.update();
	}

	private OffsetDateTime desde() {
		return entrada.agora().minus(RegrasDaComunidade.JANELA_DOS_BLOQUEIOS).atOffset(ZoneOffset.UTC);
	}

}
