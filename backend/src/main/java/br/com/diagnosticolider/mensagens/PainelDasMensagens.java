package br.com.diagnosticolider.mensagens;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.MundoDoPainel;
import br.com.diagnosticolider.comunidade.FilaDeDenuncias;
import br.com.diagnosticolider.comunidade.ModeracaoDasMensagens;
import br.com.diagnosticolider.comunidade.QuemDaEquipe;

/**
 * O que a equipe vê das Mensagens no painel: as chaves gerais, os números (só contagens, nunca o que foi escrito) e, numa denúncia,
 * as mensagens que a pessoa marcou. Cada vez que alguém abre as mensagens de uma denúncia, fica registrado quem foi. Os números das
 * contas de teste (V64) nunca se somam aos dos líderes: o painel mostra um ou outro.
 */
@Service
class PainelDasMensagens {

	private static final Logger log = LoggerFactory.getLogger(PainelDasMensagens.class);

	/** A pausa que só acaba quando a equipe libera, como a denúncia a guarda. */
	private static final String SEM_PRAZO = "sem-prazo";

	/** O que o painel manda para mudar as chaves: só a que mudou (as outras vêm nulas e ficam como estão). */
	record Chaves(Boolean ligadas, Boolean pedidos, Boolean links, ChavesGerais.QuemComeca quemComeca) {

		boolean vazio() {
			return ligadas == null && pedidos == null && links == null && quemComeca == null;
		}

	}

	/** Os números de agora e dos últimos 30 dias. Nenhum diz quem fala com quem. */
	record Numeros(int ligadas, int desligadas, int pausadasPelaEquipe, int conversas, int conversasComMensagemEm30Dias, int pedidosEm30Dias,
			int aceitosEm30Dias, int pedidosEsperando, int mensagensEm7Dias, int mensagensEm30Dias, int aulasEm30Dias, int combinadosAbertos,
			int combinadosFeitos, int olharesAbertos, int denunciasEm30Dias) {
	}

	/** Uma mensagem denunciada. conversa: 1, 2…, na ordem (uma denúncia pode juntar as de várias pessoas). */
	record Denunciada(int conversa, boolean doDenunciado, String texto, Instant em) {
	}

	/**
	 * Quem está sem trocar mensagens por decisão da equipe. denuncia: a decisão; motivo: o id dela ("investida"); ate nulo: até a
	 * equipe liberar; desde e por: quando e quem decidiu.
	 */
	record Pausada(String denuncia, String nome, String codigo, String motivo, Instant desde, String por, Instant ate) {
	}

	private final JdbcClient banco;

	private final ChavesGerais chaves;

	private final BancoDasDenuncias copias;

	private final FilaDeDenuncias fila;

	private final CartoesDeMensagem cartoes;

	private final QuemDaEquipe equipe;

	private final EntradaNasMensagens entrada;

	private final ModeracaoDasMensagens moderacao;

	private final EventosDasMensagens eventos;

	PainelDasMensagens(JdbcClient banco, ChavesGerais chaves, BancoDasDenuncias copias, FilaDeDenuncias fila, CartoesDeMensagem cartoes,
			QuemDaEquipe equipe, EntradaNasMensagens entrada, ModeracaoDasMensagens moderacao, EventosDasMensagens eventos) {
		this.banco = banco;
		this.chaves = chaves;
		this.copias = copias;
		this.fila = fila;
		this.cartoes = cartoes;
		this.equipe = equipe;
		this.entrada = entrada;
		this.moderacao = moderacao;
		this.eventos = eventos;
	}

	ChavesGerais.Geral geral() {
		return chaves.agora();
	}

	@Transactional
	ChavesGerais.Geral trocar(Chaves novas) {
		if (novas.vazio()) {
			throw ErrosDasMensagens.invalido("Escolha o que mudar.", "ligadas");
		}
		String quem = equipe.agora().nome();
		ChavesGerais.Geral geral = chaves.trocar(novas.ligadas(), novas.pedidos(), novas.links(), novas.quemComeca(), quem);
		log.warn("As chaves gerais das Mensagens mudaram: ligadas {}, pedidos {}, links {}, quem começa {} (por {})", geral.ligadas(), geral.pedidos(),
				geral.links(), geral.quemComeca(), quem);
		if (novas.ligadas() != null) {
			eventos.chaveGeral(geral.ligadas());
		}
		return geral;
	}

	@Transactional(readOnly = true)
	Numeros numeros() {
		Instant agora = entrada.agora();
		return banco.sql("""
				with ajuste as (select a.* from mensagem_ajuste a join portal_conta p on p.id = a.conta_id and p.teste = :teste),
				     daqui as (select c.* from conversa c join portal_conta p on p.id = coalesce(c.conta_a, c.conta_b) and p.teste = :teste),
				     escrita as (select m.conversa_id, m.tipo, m.criada_em, c.situacao from mensagem m join daqui c on c.id = m.conversa_id)
				select (select count(*) from ajuste where ligadas) as ligadas,
				       (select count(*) from ajuste where not ligadas) as desligadas,
				       (select count(*) from ajuste where suspensa_ate > :agora) as pausadas,
				       (select count(*) from daqui where situacao = 'ACEITA') as conversas,
				       (select count(distinct conversa_id) from escrita where situacao = 'ACEITA' and criada_em > :mes) as ativas,
				       (select count(*) from daqui where ultima_seq > 0 and criada_em > :mes) as pedidos,
				       (select count(*) from daqui where situacao = 'ACEITA' and criada_em > :mes) as aceitos,
				       (select count(*) from daqui where situacao = 'PEDIDO' and pedido_apagado_em is null and saiu_conta is null and ultima_seq > 0
				           and criada_em > :mes) as esperando,
				       (select count(*) from escrita where criada_em > :semana) as na_semana,
				       (select count(*) from escrita where criada_em > :mes) as no_mes,
				       (select count(*) from escrita where tipo = 'TRECHO' and criada_em > :mes) as aulas,
				       (select count(*) from combinado where situacao = 'ABERTO' and conversa_id in (select id from daqui)) as abertos,
				       (select count(*) from combinado where situacao = 'FEITO' and conversa_id in (select id from daqui)) as feitos,
				       (select count(*) from dois_olhares where aberto_em is not null and conversa_id in (select id from daqui)) as olhares,
				       (select count(*) from comunidade_denuncia where alvo = 'MENSAGENS' and criada_em > :mes
				           and (comunidade = 'teste') = :teste) as denuncias
				""")
			.param("teste", MundoDoPainel.teste())
			.param("agora", Colunas.data(agora))
			.param("mes", Colunas.data(agora.minus(Duration.ofDays(30))))
			.param("semana", Colunas.data(agora.minus(Duration.ofDays(7))))
			.query((rs, n) -> new Numeros(rs.getInt("ligadas"), rs.getInt("desligadas"), rs.getInt("pausadas"), rs.getInt("conversas"),
					rs.getInt("ativas"), rs.getInt("pedidos"), rs.getInt("aceitos"), rs.getInt("esperando"), rs.getInt("na_semana"),
					rs.getInt("no_mes"), rs.getInt("aulas"), rs.getInt("abertos"), rs.getInt("feitos"), rs.getInt("olhares"),
					rs.getInt("denuncias")))
			.single();
	}

	/** Quem está pausado agora, da decisão mais recente para a mais antiga. */
	@Transactional(readOnly = true)
	List<Pausada> pausadas() {
		return banco.sql("""
				select d.id, c.nome, m.codigo, d.motivo, d.decidida_em, d.decidida_por, d.pausa, a.suspensa_ate
				  from mensagem_ajuste a
				  join portal_conta c on c.id = a.conta_id and c.teste = :teste
				  left join comunidade_membro m on m.conta_id = a.conta_id
				  join lateral (select * from comunidade_denuncia x
				                 where x.alvo = 'MENSAGENS' and x.autor_id = a.conta_id and x.situacao = 'REMOVIDO' and x.pausa is not null
				                   and x.liberada_em is null
				                 order by case when x.pausa = 'sem-prazo' then timestamptz '9999-12-31'
				                               else x.decidida_em + (x.pausa || ' days')::interval end desc, x.id desc
				                 limit 1) d on true
				 where a.suspensa_ate > :agora
				 order by d.decidida_em desc, d.id desc
				""")
			.param("teste", MundoDoPainel.teste())
			.param("agora", Colunas.data(entrada.agora()))
			.query((rs, n) -> new Pausada(String.valueOf(rs.getLong("id")), rs.getString("nome"), rs.getString("codigo"), rs.getString("motivo"),
					Colunas.instante(rs, "decidida_em"), rs.getString("decidida_por"),
					SEM_PRAZO.equals(rs.getString("pausa")) ? null : Colunas.instante(rs, "suspensa_ate")))
			.list();
	}

	/** Acaba com a pausa de alguém antes do prazo. A pessoa recebe um aviso e volta a conversar na hora. */
	@Transactional
	void liberar(long denuncia) {
		moderacao.liberar(fila.liberar(denuncia), null);
	}

	/** Abre as mensagens de uma denúncia. Fica registrado quem abriu e quando, sempre. */
	@Transactional
	List<Denunciada> daDenuncia(long denuncia) {
		if (!fila.existe(denuncia)) {
			throw ErrosDasMensagens.naoEncontrada("Esta denúncia não está mais aqui.");
		}
		QuemDaEquipe.Autor quem = equipe.agora();
		copias.leu(denuncia, quem.id(), quem.nome(), entrada.agora());
		List<Long> conversas = new ArrayList<>();
		return copias.copias(denuncia).stream().map(k -> {
			if (!conversas.contains(k.conversaId())) {
				conversas.add(k.conversaId());
			}
			return new Denunciada(conversas.indexOf(k.conversaId()) + 1, k.doDenunciado(),
					cartoes.abrir(k.texto(), CartoesDeMensagem.contextoDaDenuncia(denuncia, k.conversaId(), k.seq())), k.escritaEm());
		}).toList();
	}

}
