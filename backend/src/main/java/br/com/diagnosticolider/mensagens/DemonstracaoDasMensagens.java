package br.com.diagnosticolider.mensagens;

import java.sql.Types;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.ComAulas;

/**
 * As mensagens das contas de demonstração (V64): as conversas de quem revisa o app com os colegas fictícios, com datas de antes de agora.
 * O texto é cifrado como o de qualquer conversa, por isso só o servidor as escreve. Pode rodar de novo: a conversa que já existe fica como
 * está.
 */
@Component
@Transactional
public class DemonstracaoDasMensagens {

	private static final String EU = "eu";

	/**
	 * Uma fala. de: "eu" ou "ela". conteudo e aula (pela ordem, o conteúdo de 0 e a aula de 1): ela mandou uma aula. combinado: o dia da
	 * semana (MONDAY) do que ela promete fazer. reacao: a de quem recebeu.
	 */
	public record Fala(String de, int ha, String hora, String texto, String reacao, Integer conteudo, Integer aula, String combinado) {
	}

	/** Uma conversa com um colega. pedido: ainda espera a resposta. doMural: nasceu da última conversa dele no mural. */
	public record Conversa(String com, String iniciou, boolean pedido, int naoLidas, boolean doMural, List<Fala> falas) {
	}

	private final JdbcClient banco;

	private final CifraDasMensagens cifra;

	private final BancoDosCombinados combinados;

	DemonstracaoDasMensagens(JdbcClient banco, CifraDasMensagens cifra, BancoDosCombinados combinados) {
		this.banco = banco;
		this.cifra = cifra;
		this.combinados = combinados;
	}

	/** A pessoa ligou as mensagens e mostra quando leu. O que ela já escolheu fica. */
	public void ligar(long conta, Instant agora) {
		banco.sql("""
				insert into mensagem_ajuste (conta_id, ligadas, escolheu_em, mostrar_leitura, por_email, atualizado_em)
				values (:conta, true, :agora, true, false, :agora) on conflict (conta_id) do nothing
				""").param("conta", conta).param("agora", Colunas.data(agora), Types.TIMESTAMP_WITH_TIMEZONE).update();
	}

	/** Grava as conversas de uma conta com os colegas que existem agora. As que já existem ficam como estão. */
	public void conversar(long eu, List<Conversa> conversas, Map<String, Long> colegas, List<ComAulas> conteudos, Instant agora) {
		conversas.forEach(c -> {
			Long ela = colegas.get(c.com());
			if (ela != null && !jaConversam(eu, ela)) {
				gravar(eu, ela, c, conteudos, agora);
			}
		});
	}

	/** Tira as conversas que ficaram só com os colegas fictícios, depois que a outra conta saiu: ninguém as lê. */
	public void tirarAsQueSobraram(String dominio) {
		banco.sql("""
				delete from conversa c where c.saiu_conta is not null and exists (
				  select 1 from conversa_pessoa p join portal_conta x on x.id = p.conta_id
				   where p.conversa_id = c.id and x.teste and x.email like :dominio)
				""").param("dominio", "%" + dominio).update();
	}

	private boolean jaConversam(long uma, long outra) {
		return banco.sql("select count(*) from conversa where conta_a = :a and conta_b = :b")
			.param("a", Math.min(uma, outra))
			.param("b", Math.max(uma, outra))
			.query(Long.class)
			.single() > 0;
	}

	private void gravar(long eu, long ela, Conversa c, List<ComAulas> conteudos, Instant agora) {
		int total = c.falas().size();
		List<Instant> quando = IntStream.range(0, total)
			.mapToObj(i -> DemonstracaoDoPortal.antesDe(DemonstracaoDoPortal.ha(c.falas().get(i).ha(), c.falas().get(i).hora(), agora), agora, 3 * (total - i)))
			.toList();
		Instant respondida = c.pedido() ? null : quando.get(primeiraResposta(c));
		long id = banco.sql("""
				insert into conversa (conta_a, conta_b, iniciada_por, situacao, post_id, ultima_seq, versao, criada_em, respondida_em, ultima_em)
				values (:a, :b, :iniciou, :situacao, cast(:post as bigint), :total, :total, :criada, cast(:respondida as timestamptz), :ultima)
				returning id
				""")
			.param("a", Math.min(eu, ela))
			.param("b", Math.max(eu, ela))
			.param("iniciou", conta(c.iniciou(), eu, ela))
			.param("situacao", c.pedido() ? "PEDIDO" : "ACEITA")
			.param("post", c.doMural() ? ultimoPostDe(ela) : null)
			.param("total", total)
			.param("criada", Colunas.data(quando.getFirst()), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("respondida", respondida == null ? null : Colunas.data(respondida), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("ultima", Colunas.data(quando.getLast()), Types.TIMESTAMP_WITH_TIMEZONE)
			.query(Long.class)
			.single();
		boolean pediuParaMim = c.pedido() && !EU.equals(c.iniciou());
		lado(id, eu, ela, pediuParaMim ? 0 : total - c.naoLidas());
		lado(id, ela, eu, c.pedido() && EU.equals(c.iniciou()) ? 0 : total);
		for (int i = 0; i < total; i++) {
			falar(id, i + 1, c.falas().get(i), eu, ela, conteudos, quando.get(i), agora);
		}
	}

	private static int primeiraResposta(Conversa c) {
		for (int i = 0; i < c.falas().size(); i++) {
			if (!c.falas().get(i).de().equals(c.iniciou())) {
				return i;
			}
		}
		throw new IllegalStateException("A conversa com " + c.com() + " foi aceita, mas ninguém respondeu nela");
	}

	/** O lado de cada pessoa: até onde ela leu e o endereço da conversa, que é o código da outra na comunidade. */
	private void lado(long conversa, long conta, long outra, int lidaAte) {
		banco.sql("""
				insert into conversa_pessoa (conversa_id, conta_id, outro_codigo, lida_ate)
				values (:conversa, :conta, (select codigo from comunidade_membro where conta_id = :outra), :lida)
				""").param("conversa", conversa).param("conta", conta).param("outra", outra).param("lida", lidaAte).update();
	}

	private void falar(long conversa, long seq, Fala f, long eu, long ela, List<ComAulas> conteudos, Instant em, Instant agora) {
		long autor = conta(f.de(), eu, ela);
		ComAulas conteudo = f.conteudo() == null || conteudos.isEmpty() ? null : conteudos.get(Math.min(f.conteudo(), conteudos.size() - 1));
		String aula = conteudo == null ? null : conteudo.aulas().get(Math.min(f.aula(), conteudo.aulas().size()) - 1).id();
		banco.sql("""
				insert into mensagem (conversa_id, seq, chave, autor_id, tipo, texto, conteudo, aula, criada_em, versao)
				values (:conversa, :seq, :chave, :autor, :tipo, :texto, :conteudo, :aula, :em, :seq)
				""")
			.param("conversa", conversa)
			.param("seq", seq)
			.param("chave", UUID.randomUUID())
			.param("autor", autor)
			.param("tipo", f.combinado() != null ? "COMBINADO" : conteudo == null ? "TEXTO" : "TRECHO")
			.param("texto", cifra.fechar(f.texto(), CartoesDeMensagem.contexto(conversa, seq)))
			.param("conteudo", conteudo == null ? null : conteudo.slug())
			.param("aula", aula)
			.param("em", Colunas.data(em), Types.TIMESTAMP_WITH_TIMEZONE)
			.update();
		if (f.combinado() != null) {
			LocalDate dia = agora.atZone(Datas.FUSO).toLocalDate().with(TemporalAdjusters.next(DayOfWeek.valueOf(f.combinado())));
			combinados.criar(conversa, seq, autor, dia, Datas.FUSO.getId(), RegrasDasMensagens.perguntarEm(dia, Datas.FUSO, agora), em);
		}
		if (f.reacao() != null) {
			banco.sql("insert into mensagem_reacao (conversa_id, seq, conta_id, reacao, criada_em) values (:conversa, :seq, :conta, :reacao, :em)")
				.param("conversa", conversa)
				.param("seq", seq)
				.param("conta", autor == eu ? ela : eu)
				.param("reacao", f.reacao())
				.param("em", Colunas.data(DemonstracaoDoPortal.antesDe(em.plusSeconds(80), agora, 1)), Types.TIMESTAMP_WITH_TIMEZONE)
				.update();
		}
	}

	private Long ultimoPostDe(long conta) {
		return banco.sql("select id from comunidade_post where autor_id = :conta and apagado_em is null and oculto_em is null order by criado_em desc limit 1")
			.param("conta", conta)
			.query(Long.class)
			.optional()
			.orElse(null);
	}

	private static long conta(String quem, long eu, long ela) {
		return EU.equals(quem) ? eu : ela;
	}

}
