package br.com.diagnosticolider.suporte;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.OptionalLong;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.TextoEscrito;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.SuporteDtos.Historico;
import br.com.diagnosticolider.suporte.SuporteDtos.NoHistorico;

/** Todos os atendimentos, para a equipe procurar: pelo protocolo, pelo nome, pelo e-mail e pelos filtros da tela. */
@Component
class HistoricoDoSuporte {

	static final int POR_PAGINA = 30;

	/** Para comparar sem acento no banco, que não tem a extensão que faz isso. */
	private static final String COM = "áàâãäéèêëíìîïóòôõöúùûüçñ";

	private static final String SEM = "aaaaaeeeeiiiiooooouuuucn";

	/**
	 * busca: o protocolo, um pedaço do nome ou do e-mail. situacao: "abertos" ou "encerrados". por: o período conta quando cada um abriu ou, com
	 * "encerrado", quando encerrou (os Números contam assim). avaliacao: "atencao", "baixa", "com" ou "sem". testes: também os que a própria
	 * equipe abriu.
	 */
	record Filtro(String busca, String situacao, LocalDate de, LocalDate ate, String por, Long atendente, Long assunto, String fim, String avaliacao,
			boolean testes) {
	}

	private record Onde(String sql, Map<String, Object> valores) {
	}

	private final JdbcClient consultas;

	private final BancoDoSuporte banco;

	private final EquipeDoSuporte equipe;

	HistoricoDoSuporte(JdbcClient consultas, BancoDoSuporte banco, EquipeDoSuporte equipe) {
		this.consultas = consultas;
		this.banco = banco;
		this.equipe = equipe;
	}

	/** pagina: a partir de 1. */
	@Transactional(readOnly = true)
	public Historico buscar(Filtro f, int pagina) {
		Onde onde = onde(f);
		int total = consultas.sql("select count(*) " + onde.sql()).params(onde.valores()).query(Integer.class).single();
		int paginas = Math.max(1, (total + POR_PAGINA - 1) / POR_PAGINA);
		int qual = Math.clamp(pagina, 1, paginas);
		return new Historico(linhas(ler(onde, POR_PAGINA, (qual - 1) * POR_PAGINA)), total, qual, paginas);
	}

	/** Os atendimentos do filtro, do mais novo para o mais antigo, sem as páginas. */
	@Transactional(readOnly = true)
	public List<Atendimento> todos(Filtro f, int limite) {
		return ler(onde(f), limite, 0);
	}

	/** Os outros atendimentos desta conta. */
	List<NoHistorico> daConta(long conta, long menos, int limite) {
		return linhas(consultas.sql("select * from suporte_atendimento where conta_id = :conta and id <> :menos order by id desc limit :limite")
			.param("conta", conta)
			.param("menos", menos)
			.param("limite", limite)
			.query((rs, n) -> BancoDoSuporte.atendimento(rs))
			.list());
	}

	List<NoHistorico> linhas(List<Atendimento> lista) {
		Map<Long, Atendente> usuarios = CartoesDoSuporte.porId(equipe.usuarios());
		Map<Long, BancoDoSuporte.Avaliacao> notas = banco.avaliacoes(lista.stream().map(a -> a.id).toList())
			.stream()
			.collect(Collectors.toMap(BancoDoSuporte.Avaliacao::atendimentoId, Function.identity()));
		return lista.stream().map(a -> linha(a, usuarios, notas.get(a.id))).toList();
	}

	private static NoHistorico linha(Atendimento a, Map<Long, Atendente> usuarios, BancoDoSuporte.Avaliacao nota) {
		Atendente quem = a.quemAtendeu() == null ? null : usuarios.get(a.quemAtendeu());
		return new NoHistorico(a.id, a.protocolo(), RetratoDaMesa.nome(a), a.assunto, CartoesDoSuporte.situacao(a.situacao), CartoesDoSuporte.fim(a.fim),
				a.fim == null ? null : FrasesDoSuporte.fimParaAEquipe(a.fim), quem == null ? null : quem.nomeNoPainel(), a.abertoEm, a.encerradoEm,
				nota == null ? null : nota.nota(), nota == null ? null : CartoesDoSuporte.resolveu(nota.resolveu()), a.recado, a.teste,
				CartoesDoSuporte.nome(a.contexto.origem()), CartoesDoSuporte.tempo(a.espera), CartoesDoSuporte.tempo(a.resposta),
				a.conversa == 0 ? null : CartoesDoSuporte.tempo(a.conversa), a.reaberturas);
	}

	private List<Atendimento> ler(Onde onde, int limite, int pular) {
		return consultas.sql("select a.* " + onde.sql() + " order by a.id desc limit " + limite + " offset " + pular)
			.params(onde.valores())
			.query((rs, n) -> BancoDoSuporte.atendimento(rs))
			.list();
	}

	// ------------------------------------------------------------------ o filtro

	private static Onde onde(Filtro f) {
		List<String> regras = new ArrayList<>(List.of("true"));
		Map<String, Object> valores = new HashMap<>();
		busca(f.busca(), regras, valores);
		if ("abertos".equals(f.situacao())) {
			regras.add("a.situacao <> 'ENCERRADO'");
		}
		else if ("encerrados".equals(f.situacao())) {
			regras.add("a.situacao = 'ENCERRADO'");
		}
		String quando = "encerrado".equals(f.por()) ? "a.encerrado_em" : "a.aberto_em";
		if (f.de() != null) {
			regras.add(quando + " >= :de");
			valores.put("de", BancoDoSuporte.data(f.de().atStartOfDay(Datas.FUSO).toInstant()));
		}
		if (f.ate() != null) {
			regras.add(quando + " < :ate");
			valores.put("ate", BancoDoSuporte.data(f.ate().plusDays(1).atStartOfDay(Datas.FUSO).toInstant()));
		}
		if (f.atendente() != null) {
			regras.add("coalesce(a.atendente_id, a.preferido_id) = :atendente");
			valores.put("atendente", f.atendente());
		}
		if (f.assunto() != null) {
			regras.add("a.assunto_id = :assunto");
			valores.put("assunto", f.assunto());
		}
		if (f.fim() != null && !f.fim().isBlank()) {
			regras.add("a.fim = :fim");
			valores.put("fim", f.fim().strip().toUpperCase(Locale.ROOT).replace('-', '_'));
		}
		switch (f.avaliacao() == null ? "" : f.avaliacao()) {
			case "atencao" -> regras.add("(v.nota <= " + RegrasDoSuporte.NOTA_BAIXA + " or v.resolveu = 'NAO') and v.vista_em is null and not a.teste");
			case "baixa" -> regras.add("(v.nota <= " + RegrasDoSuporte.NOTA_BAIXA + " or v.resolveu = 'NAO')");
			case "com" -> regras.add("v.nota is not null");
			case "sem" -> regras.add("v.nota is null and a.situacao = 'ENCERRADO' and a.assumido_em is not null");
			default -> {
				// Todas.
			}
		}
		if (!f.testes()) {
			regras.add("not a.teste");
		}
		return new Onde("""
				from suporte_atendimento a left join portal_conta c on c.id = a.conta_id
				  left join lateral (select * from suporte_avaliacao x where x.atendimento_id = a.id order by x.numero desc limit 1) v on true
				 where\s""" + String.join(" and ", regras), valores);
	}

	private static void busca(String bruta, List<String> regras, Map<String, Object> valores) {
		String busca = TextoEscrito.numaLinha(bruta);
		if (busca.isEmpty()) {
			return;
		}
		OptionalLong protocolo = RegrasDoSuporte.doProtocolo(busca);
		if (protocolo.isPresent()) {
			regras.add("a.id = :protocolo");
			valores.put("protocolo", protocolo.getAsLong());
			return;
		}
		regras.add("(translate(lower(a.nome), '" + COM + "', '" + SEM + "') like :busca or c.email like :busca)");
		valores.put("busca", "%" + semAcento(busca).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
	}

	private static String semAcento(String texto) {
		return Normalizer.normalize(texto.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
	}

}
