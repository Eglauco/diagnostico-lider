package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;
import br.com.diagnosticolider.suporte.SuporteDtos.AgoraNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.AvaliacaoNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Colega;
import br.com.diagnosticolider.suporte.SuporteDtos.DaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Detalhes;
import br.com.diagnosticolider.suporte.SuporteDtos.Hoje;
import br.com.diagnosticolider.suporte.SuporteDtos.Imagem;
import br.com.diagnosticolider.suporte.SuporteDtos.Mesa;
import br.com.diagnosticolider.suporte.SuporteDtos.NaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.NaMinhaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Nota;
import br.com.diagnosticolider.suporte.SuporteDtos.Prazos;

/** O que a equipe vê: a fila, as conversas de cada um e a conversa aberta. */
@Service
class RetratoDaMesa {

	/** Quem só olha uma conversa aparece no registro uma vez a cada meia hora, não a cada clique. */
	private static final Duration ENTRE_LEITURAS = Duration.ofMinutes(30);

	private static final int LIMPAR_ACIMA_DE = 5_000;

	private record Olhou(long usuario, long atendimento) {
	}

	/** O que as listas usam de todos os atendimentos de uma vez. Quem está na fila mostra a última do líder; os outros, a última de todas. */
	private record Junto(Map<Long, BancoDoSuporte.Ultima> ultimas, Map<Long, Integer> novas, Map<Long, String> fotos, Map<Long, Colega> equipe) {
	}

	private final Map<Olhou, Instant> olharam = new ConcurrentHashMap<>();

	private final BancoDoSuporte banco;

	private final JdbcClient consultas;

	private final FilaDoSuporte fila;

	private final EquipeDoSuporte equipe;

	private final AjustesDoSuporte ajustes;

	private final CartoesDoSuporte cartoes;

	private final RegistroDoSuporte registro;

	private final PresencaDoLider lideres;

	private final Clock clock;

	RetratoDaMesa(BancoDoSuporte banco, JdbcClient consultas, FilaDoSuporte fila, EquipeDoSuporte equipe, AjustesDoSuporte ajustes,
			CartoesDoSuporte cartoes, RegistroDoSuporte registro, PresencaDoLider lideres, Clock clock) {
		this.banco = banco;
		this.consultas = consultas;
		this.fila = fila;
		this.equipe = equipe;
		this.ajustes = ajustes;
		this.cartoes = cartoes;
		this.registro = registro;
		this.lideres = lideres;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ a mesa

	/** O contador do menu do painel, em qualquer página. */
	@Transactional(readOnly = true)
	public AgoraNaMesa agora(long eu) {
		Atendente quem = equipe.daId(eu).orElse(null);
		List<Long> minhas = banco.conversando().stream().filter(a -> a.com(eu)).map(a -> a.id).toList();
		return new AgoraNaMesa(quem != null && quem.atende(), quem == null ? "fora" : CartoesDoSuporte.nome(quem.presenca()), banco.naFila().size(),
				banco.novasDoLider(minhas).values().stream().mapToInt(Integer::intValue).sum());
	}

	@Transactional(readOnly = true)
	public Mesa mesa(long eu) {
		List<Atendimento> conversando = banco.conversando();
		Retrato r = fila.agora(conversando);
		Map<Long, Colega> colegas = colegas(conversando);
		Junto junto = juntar(conversando, r.fila(), colegas);
		List<NaMesa> naFila = new ArrayList<>();
		for (Atendimento a : r.fila()) {
			naFila.add(naMesa(a, naFila.size() + 1, junto));
		}
		AjustesDoSuporte.Geral g = ajustes.geral();
		Atendente quem = equipe.daId(eu).orElse(null);
		return new Mesa(colegas.get(eu), quem != null && quem.atende(), g.ligado(), FrasesDoSuporte.funcionamento(r.horario(), r.agora()), naFila,
				conversas(conversando.stream().filter(a -> a.com(eu)).toList(), junto), conversas(conversando.stream().filter(a -> !a.com(eu)).toList(), junto),
				equipe.atendentes().stream().map(a -> colegas.get(a.id())).filter(Objects::nonNull).toList(), hoje(r.agora()),
				new Prazos(g.lembrarEm(), g.podeEncerrarEm(), g.encerraSozinhoEm(), g.porPessoa()), banco.pedemAtencao(), g.alteradoEm());
	}

	/** Primeiro quem espera a equipe há mais tempo; depois, as que esperam o líder, da mais nova para a mais antiga. */
	private List<NaMesa> conversas(List<Atendimento> lista, Junto junto) {
		return lista.stream()
			.sorted(Comparator.comparing((Atendimento a) -> a.esperandoDesde == null)
				.thenComparing(a -> a.esperandoDesde == null ? Instant.MAX : a.esperandoDesde)
				.thenComparing(a -> a.ultimaDaEquipeEm == null ? a.comAtendenteDesde : a.ultimaDaEquipeEm, Comparator.reverseOrder()))
			.map(a -> naMesa(a, 0, junto))
			.toList();
	}

	/** Todo usuário do painel, com quantas conversas cada um tem agora. */
	private Map<Long, Colega> colegas(List<Atendimento> conversando) {
		Map<Long, Integer> quantas = new HashMap<>();
		conversando.forEach(a -> quantas.merge(a.atendenteId, 1, Integer::sum));
		Map<Long, Colega> todos = new HashMap<>();
		equipe.usuarios().forEach(u -> todos.put(u.id(), colega(u, quantas.getOrDefault(u.id(), 0))));
		return todos;
	}

	static Colega colega(Atendente u, int conversas) {
		return new Colega(u.id(), u.nome(), u.nomeNoPainel(), u.foto() == null ? null : "/api/admin/suporte/equipe/" + u.id() + "/" + u.foto() + ".jpg",
				CartoesDoSuporte.nome(u.presenca()), u.desde(), conversas);
	}

	private Junto juntar(List<Atendimento> conversando, List<Atendimento> naFila, Map<Long, Colega> colegas) {
		List<Atendimento> todos = new ArrayList<>(conversando);
		todos.addAll(naFila);
		Map<Long, BancoDoSuporte.Ultima> ultimas = new HashMap<>(banco.ultimas(conversando.stream().map(a -> a.id).toList()));
		ultimas.putAll(banco.ultimasDoLider(naFila.stream().map(a -> a.id).toList()));
		return new Junto(ultimas, banco.novasDoLider(todos.stream().map(a -> a.id).toList()),
				banco.fotos(todos.stream().map(a -> a.contaId).filter(Objects::nonNull).toList()), colegas);
	}

	private NaMesa naMesa(Atendimento a, int ordem, Junto j) {
		BancoDoSuporte.Ultima u = j.ultimas().get(a.id);
		return new NaMesa(a.id, a.protocolo(), nome(a), foto(a, j.fotos()), a.assunto, CartoesDoSuporte.situacao(a.situacao), ordem, a.recadoSemVolta(), a.voltou,
				a.teste, CartoesDoSuporte.nome(a.contexto.origem()), cartoes.pedaco(u), u == null ? null : u.autor() == Quem.LIDER ? "lider" : "equipe",
				a.esperandoDesde, a.esperaNaFilaDesde(), a.silencioDesde(), j.novas().getOrDefault(a.id, 0), a.atendenteId == null ? null : j.equipe().get(a.atendenteId),
				a.preferidoId == null || !a.naFila() ? null : j.equipe().get(a.preferidoId), !a.encerrado() && lideres.naTela(a.contaId), a.encerraEm,
				a.perguntouEm != null, a.versao);
	}

	static String nome(Atendimento a) {
		return a.nome == null ? "Conta excluída" : a.nome;
	}

	private static String foto(Atendimento a, Map<Long, String> fotos) {
		String chave = a.contaId == null ? null : fotos.get(a.contaId);
		return chave == null ? null : "/api/admin/suporte/lideres/" + a.contaId + "/foto/" + chave + ".jpg";
	}

	private Hoje hoje(Instant agora) {
		Instant desde = LocalDate.ofInstant(agora, Datas.FUSO).atStartOfDay(Datas.FUSO).toInstant();
		return consultas.sql("""
				select count(*) filter (where aberto_em >= :desde) as abertos, count(*) filter (where encerrado_em >= :desde) as encerrados,
				       cast(percentile_cont(0.5) within group (order by espera) filter (where assumido_em >= :desde) as int) as espera,
				       cast(percentile_cont(0.5) within group (order by resposta) filter (where primeira_resposta_em >= :desde) as int) as resposta
				  from suporte_atendimento
				 where not teste and (aberto_em >= :desde or encerrado_em >= :desde or assumido_em >= :desde or primeira_resposta_em >= :desde)
				""")
			.param("desde", BancoDoSuporte.data(desde))
			.query((rs, n) -> new Hoje(rs.getInt("abertos"), rs.getInt("encerrados"), CartoesDoSuporte.tempo(BancoDoSuporte.inteiro(rs, "espera")),
					CartoesDoSuporte.tempo(BancoDoSuporte.inteiro(rs, "resposta"))))
			.single();
	}

	// ------------------------------------------------------------------ uma conversa

	/** depois: a última mensagem que a tela já tem (0: a conversa inteira). Quem só está olhando fica no registro. */
	@Transactional
	public NaMinhaMesa um(long eu, long id, long depois) {
		Atendimento a = banco.daId(id).orElseThrow(MesaDoSuporte::naoExiste);
		if (!a.com(eu)) {
			olhou(eu, id);
		}
		return montar(eu, a, depois);
	}

	/** A conversa como ficou depois de um passo desta pessoa. O passo já está no registro: ela não "abriu a conversa para ler". */
	@Transactional(readOnly = true)
	public NaMinhaMesa depoisDeAgir(long eu, long id, long depois) {
		olharam.put(new Olhou(eu, id), RegrasDoSuporte.agora(clock));
		return montar(eu, banco.daId(id).orElseThrow(MesaDoSuporte::naoExiste), depois);
	}

	private NaMinhaMesa montar(long eu, Atendimento a, long depois) {
		List<Atendimento> conversando = banco.conversando();
		int ordem = a.naFila() ? fila.agora(conversando).posicao(a.id) : 0;
		Map<Long, Colega> colegas = colegas(conversando);
		List<Atendimento> so = List.of(a);
		NaMesa resumo = naMesa(a, ordem, a.naFila() ? juntar(List.of(), so, colegas) : juntar(so, List.of(), colegas));
		return new NaMinhaMesa(resumo, a.com(eu), detalhes(a, colegas), banco.mensagens(a.id, depois).stream().map(this::daMesa).toList(),
				notas(eu, a.id), banco.avaliacao(a.id).map(this::avaliacao).orElse(null));
	}

	private void olhou(long eu, long id) {
		Instant agora = RegrasDoSuporte.agora(clock);
		if (olharam.size() > LIMPAR_ACIMA_DE) {
			olharam.values().removeIf(v -> v.plus(ENTRE_LEITURAS).isBefore(agora));
		}
		Olhou chave = new Olhou(eu, id);
		Instant antes = olharam.get(chave);
		if (antes != null && antes.plus(ENTRE_LEITURAS).isAfter(agora)) {
			return;
		}
		banco.travar(id).ifPresent(a -> {
			registro.anotar(a, "LEU", Quem.EQUIPE, eu, null, agora);
			banco.salvar(a);
		});
		olharam.put(chave, agora);
	}

	Detalhes detalhes(Atendimento a, Map<Long, Colega> colegas) {
		String por = a.encerradoPor == null ? null : switch (a.encerradoPor) {
			case LIDER -> "líder";
			case EQUIPE -> a.encerradoPorId == null || colegas.get(a.encerradoPorId) == null ? "equipe" : colegas.get(a.encerradoPorId).nome();
			case SISTEMA -> "sistema";
		};
		return new Detalhes(a.abertoEm, a.assumidoEm, a.encerradoEm, por, CartoesDoSuporte.fim(a.fim),
				a.fim == null ? null : FrasesDoSuporte.fimParaAEquipe(a.fim), CartoesDoSuporte.tempo(a.espera), CartoesDoSuporte.tempo(a.resposta),
				a.conversa == 0 ? null : CartoesDoSuporte.tempo(a.conversa), a.reaberturas, CartoesDoSuporte.contexto(a), a.lidaPeloLider, a.lidaPelaEquipe, a.ultimaSeq,
				a.atendidoDestaVez(), a.textosApagadosEm);
	}

	DaMesa daMesa(MensagemDoSuporte m) {
		boolean aviso = m.tipo() == Tipo.AVISO;
		Imagem imagem = m.imagem() == null ? null
				: new Imagem(m.imagem().chave() == null ? null : "/api/admin/suporte/atendimentos/" + m.atendimentoId() + "/imagens/" + m.imagem().chave() + ".jpg",
						m.imagem().largura(), m.imagem().altura());
		return new DaMesa(m.seq(), m.chave().toString(), aviso ? "sistema" : CartoesDoSuporte.nome(m.autor()), m.usuarioId(), m.autorNome(),
				CartoesDoSuporte.nome(m.tipo()), aviso ? m.aviso().paraAEquipe(m.autorNome()) : cartoes.abrir(m), imagem,
				aviso ? CartoesDoSuporte.nome(m.aviso()) : null, m.criadaEm());
	}

	List<Nota> notas(long eu, long id) {
		return banco.notas(id)
			.stream()
			.map(n -> new Nota(n.id(), n.autorNome(), n.usuarioId() == eu, cartoes.abrir(n.texto(), MensagemDoSuporte.contextoDaNota(id, n.id())),
					n.criadaEm()))
			.toList();
	}

	AvaliacaoNaMesa avaliacao(BancoDoSuporte.Avaliacao v) {
		return new AvaliacaoNaMesa(v.nota(), CartoesDoSuporte.resolveu(v.resolveu()), cartoes.comentario(v), v.mudadaEm(), v.pedeAtencao(), v.vistaEm(),
				v.vistaPor());
	}

}
