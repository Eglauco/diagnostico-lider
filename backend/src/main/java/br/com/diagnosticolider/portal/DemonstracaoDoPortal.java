package br.com.diagnosticolider.portal;

import java.sql.Types;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.json.JsonMapper;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoDoCertificado;
import br.com.diagnosticolider.conteudos.CatalogoService.PerguntaDoGabarito;
import br.com.diagnosticolider.conteudos.Conteudo;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Aula;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Feito;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Parou;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Prova;
import br.com.diagnosticolider.portal.TentativasNoPortal.AlternativaVista;
import br.com.diagnosticolider.portal.TentativasNoPortal.Resposta;

/**
 * As contas de demonstração no portal (V64): cria e exclui a conta, e grava o estudo dela (o tempo, as aulas, as avaliações, os
 * certificados e os pontos) e os avisos do sino, com datas de antes de agora. Quem decide o que cada conta tem é o pacote revisores. Só
 * mexe em conta de teste.
 */
@Component
@Transactional
public class DemonstracaoDoPortal {

	/** Uma conta a criar. hash: a senha em BCrypt. termos: já aceitou os Termos de hoje. acessou: o último acesso (nulo: ainda não entrou). */
	public record Conta(String email, String nome, String hash, boolean mentor, boolean termos, Instant desde, Instant acessou) {
	}

	/** O horário de estudo da Minha jornada: os dias (0: segunda), a hora ("07:30") e quantos minutos. */
	public record Horario(List<Integer> dias, String hora, int minutos) {
	}

	/**
	 * Quanto a pessoa estudou: os conteúdos concluídos antes e nos últimos dias, quanto andou em outros (0,6: 60% das aulas), a hora em que
	 * costuma estudar e há quantas horas foi a última vez. lista: quantos conteúdos guardou na Minha lista. errou: não passou de primeira
	 * numa avaliação.
	 */
	public record Estudo(int concluidos, int recentes, List<Double> andamento, String hora, int ultimaHa, int lista, Horario horario,
			boolean errou) {
	}

	/** Um conteúdo no ar, com o id das aulas em ordem ("a12"), para as conversas e as perguntas da demonstração. */
	public record ComAulas(String slug, String nome, List<Aulas> aulas) {
	}

	/** Uma aula: o id que o portal usa e o nome. */
	public record Aulas(String id, String nome) {
	}

	/** Um aviso do sino, com a data dele. mentor: é um aviso do mentor (os outros são da comunidade). */
	public record Aviso(boolean mentor, String chave, String titulo, String texto, String link, String conteudo, Instant quando, boolean lido) {
	}

	private final ContaPortalRepository contas;

	private final AceitesDosTermos aceites;

	private final ExclusaoDaConta exclusao;

	private final CertificadosDoPortal emissor;

	private final CertificadoPortalRepository certificados;

	private final TentativaPortalRepository tentativas;

	private final PontosDoLider pontos;

	private final CatalogoService catalogo;

	private final JsonMapper json;

	private final JdbcClient banco;

	DemonstracaoDoPortal(ContaPortalRepository contas, AceitesDosTermos aceites, ExclusaoDaConta exclusao, CertificadosDoPortal emissor,
			CertificadoPortalRepository certificados, TentativaPortalRepository tentativas, PontosDoLider pontos, CatalogoService catalogo,
			JsonMapper json, JdbcClient banco) {
		this.contas = contas;
		this.aceites = aceites;
		this.exclusao = exclusao;
		this.emissor = emissor;
		this.certificados = certificados;
		this.tentativas = tentativas;
		this.pontos = pontos;
		this.catalogo = catalogo;
		this.json = json;
		this.banco = banco;
	}

	// ------------------------------------------------------------------ a conta

	/** Cria a conta de teste. 409 se o e-mail já é de outra conta. */
	public long criar(Conta nova) {
		if (contas.findByEmail(nova.email()).isPresent()) {
			throw RegraNegocioException.conflito("Já existe uma conta do portal com o e-mail " + nova.email() + ".");
		}
		ContaPortal conta = new ContaPortal(nova.email(), nova.nome(), nova.hash(), nova.desde());
		conta.deDemonstracao(nova.acessou());
		if (nova.mentor()) {
			conta.nasceuComoMentor();
		}
		else {
			conta.nasceuDireto();
		}
		if (nova.termos()) {
			conta.aceitarOsTermos(TermosDeUso.VERSAO, nova.desde());
		}
		long id = contas.saveAndFlush(conta).getId();
		if (nova.termos()) {
			aceites.anotar(id, TermosDeUso.VERSAO, true, nova.desde());
		}
		return id;
	}

	/** Exclui uma conta de teste com tudo o que é dela, pelo mesmo caminho da exclusão de verdade. */
	public void excluir(long conta) {
		exclusao.excluirDeTeste(conta);
	}

	/** Quem estava conectado com a senha antiga entra de novo. */
	public void trocarSenha(long conta, String hash, Instant agora) {
		contas.findById(conta).filter(ContaPortal::isTeste).ifPresent(c -> c.trocarSenha(hash, agora));
	}

	/** As contas de teste deste domínio ("@demonstracao.example"): o e-mail e o id de cada uma. */
	@Transactional(readOnly = true)
	public Map<String, Long> doDominio(String dominio) {
		return banco.sql("select id, email from portal_conta where teste and email like :dominio order by id")
			.param("dominio", "%" + dominio)
			.query((rs, n) -> Map.entry(rs.getString("email"), rs.getLong("id")))
			.list()
			.stream()
			.collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));
	}

	/**
	 * O cadastro de um mentor de demonstração, com o acesso ativo neste e-mail: faz, ou põe em dia o que já existe. Ele não aparece na página
	 * Mentores e responde só as contas de teste. Nenhum e-mail sai para ele. Sem especialidade: na comunidade fica a linha do perfil dele.
	 */
	public long mentor(String nome, String email, Instant agora) {
		OffsetDateTime quando = agora.atOffset(ZoneOffset.UTC);
		long id = banco.sql("""
				select m.id from conteudo_mentor m join mentor_acesso a on a.mentor_id = m.id where m.teste and a.email = :email
				""").param("email", email).query(Long.class).optional().orElseGet(() -> banco.sql("""
				insert into conteudo_mentor (nome, teste, criado_em, atualizado_em) values (:nome, true, :agora, :agora) returning id
				""")
			.param("nome", nome)
			.param("agora", quando, Types.TIMESTAMP_WITH_TIMEZONE)
			.query(Long.class)
			.single());
		banco.sql("update conteudo_mentor set nome = :nome, atualizado_em = :agora where id = :id")
			.param("nome", nome)
			.param("agora", quando, Types.TIMESTAMP_WITH_TIMEZONE)
			.param("id", id)
			.update();
		banco.sql("""
				insert into mentor_acesso (mentor_id, email, ativo, criado_em, aviso_por_email, email_ate)
				values (:mentor, :email, true, :agora, 'DESLIGADO', :agora)
				on conflict (mentor_id) do update set ativo = true, aviso_por_email = excluded.aviso_por_email, email_ate = excluded.email_ate
				""")
			.param("mentor", id)
			.param("email", email)
			.param("agora", quando, Types.TIMESTAMP_WITH_TIMEZONE)
			.update();
		return id;
	}

	// ------------------------------------------------------------------ o estudo

	/**
	 * Os conteúdos no ar, na ordem da demonstração: um com avaliação e um sem, os mais curtos primeiro. As conversas e as perguntas preferem os
	 * que os textos dela escolheram; os outros vêm depois, nesta ordem.
	 */
	@Transactional(readOnly = true)
	public List<ComAulas> conteudos() {
		return noAr().stream()
			.map(c -> new ComAulas(c.id(), c.nome(), c.aulas().stream().map(a -> new Aulas(a.id(), a.nome())).toList()))
			.toList();
	}

	private List<CatalogoService.ConteudoDoAviso> noAr() {
		Map<String, ConteudoDoCertificado> avaliados = catalogo.doCertificado();
		List<CatalogoService.ConteudoDoAviso> todos = catalogo.paraAvisos()
			.stream()
			.filter(c -> c.estado() == Conteudo.Estado.PUBLICADO && !c.aulas().isEmpty() && avaliados.containsKey(c.id()))
			.sorted(Comparator.comparingInt((CatalogoService.ConteudoDoAviso c) -> avaliados.get(c.id()).segundos())
				.thenComparing(CatalogoService.ConteudoDoAviso::nome))
			.toList();
		List<CatalogoService.ConteudoDoAviso> com = todos.stream().filter(c -> !avaliados.get(c.id()).avaliados().isEmpty()).toList();
		List<CatalogoService.ConteudoDoAviso> sem = todos.stream().filter(c -> avaliados.get(c.id()).avaliados().isEmpty()).toList();
		List<CatalogoService.ConteudoDoAviso> ordem = new ArrayList<>();
		for (int i = 0; i < Math.max(com.size(), sem.size()); i++) {
			if (i < com.size()) {
				ordem.add(com.get(i));
			}
			if (i < sem.size()) {
				ordem.add(sem.get(i));
			}
		}
		return ordem;
	}

	/** Grava o estudo da conta e confere os pontos dela. vez: o lugar da pessoa no elenco (cada uma começa num conteúdo). */
	public void estudar(long conta, String nome, Estudo plano, int vez, Instant agora) {
		Map<String, ConteudoDoCertificado> doCertificado = catalogo.doCertificado();
		List<CatalogoService.ConteudoDoAviso> noAr = noAr();
		Feito feito = EstudoDeDemonstracao.montar(noAr.stream()
			.map(c -> new EstudoDeDemonstracao.Conteudo(c.id(),
					c.aulas().stream().map(a -> new Aula(a.id(), a.segundos(), a.modulo())).toList(),
					doCertificado.get(c.id()).avaliados().stream().map(CatalogoService.ModuloAvaliado::numero).collect(Collectors.toSet())))
			.toList(), plano, vez, plano.errou(), agora);
		tempo(conta, feito);
		List<Corrigida> provas = feito.provas().stream().map(p -> provar(conta, p)).toList();
		certificar(conta, nome, feito, provas, doCertificado);
		guardarEstado(conta, plano, feito, provas, noAr.stream().map(CatalogoService.ConteudoDoAviso::id).toList(), agora);
		tentativas.flush();
		certificados.flush();
		pontos.conferir(conta);
	}

	private void tempo(long conta, Feito feito) {
		feito.usos().forEach(u -> banco.sql("""
				insert into portal_uso (conta_id, hora, conteudo, aula, aparelho, segundos)
				values (:conta, :hora, :conteudo, :aula, :aparelho, :segundos)
				""")
			.param("conta", conta)
			.param("hora", u.hora().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("conteudo", u.conteudo())
			.param("aula", u.aula())
			.param("aparelho", u.aparelho().name())
			.param("segundos", u.segundos())
			.update());
		feito.visitas().forEach(v -> banco.sql("""
				insert into portal_visita (conta_id, inicio, fim, aparelho, segundos) values (:conta, :inicio, :fim, :aparelho, :segundos)
				""")
			.param("conta", conta)
			.param("inicio", v.inicio().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("fim", v.fim().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("aparelho", v.aparelho().name())
			.param("segundos", v.segundos())
			.update());
	}

	/** Uma avaliação feita, com a nota. */
	private record Corrigida(Prova prova, int acertos, int total) {
	}

	/** Responde a avaliação com as perguntas de verdade: tudo certo, ou com erros suficientes para não passar. */
	private Corrigida provar(long conta, Prova p) {
		List<PerguntaDoGabarito> gabarito = catalogo.gabarito(p.conteudo(), p.modulo());
		int erros = p.passou() ? 0 : Math.max(1, (int) Math.ceil(gabarito.size() * 0.31));
		List<Resposta> respostas = new ArrayList<>();
		for (int i = 0; i < gabarito.size(); i++) {
			PerguntaDoGabarito q = gabarito.get(i);
			String marcada = i < erros ? q.alternativas().stream().filter(a -> !a.certa()).map(a -> a.id()).findFirst().orElse(null) : q.certa();
			respostas.add(new Resposta(q.id(), marcada, marcada != null && marcada.equals(q.certa()), 24 + i * 7 % 30, q.enunciado(),
					q.alternativas().stream().map(a -> new AlternativaVista(a.id(), a.texto(), a.certa())).toList(), q.explicacao()));
		}
		int acertos = (int) respostas.stream().filter(Resposta::certa).count();
		tentativas.save(new TentativaPortal(conta, UUID.randomUUID(), p.conteudo(), p.modulo(), p.inicio(), p.fim(), acertos, gabarito.size(),
				p.aparelho(), json.writeValueAsString(respostas)));
		return new Corrigida(p, acertos, gabarito.size());
	}

	/** O certificado de cada conteúdo concluído, se a conta cumpriu a mesma regra de todos. */
	private void certificar(long conta, String nome, Feito feito, List<Corrigida> provas, Map<String, ConteudoDoCertificado> conteudos) {
		feito.progresso().forEach((slug, parou) -> {
			ConteudoDoCertificado c = conteudos.get(slug);
			Instant cumpriu = RegraDoCertificado.avaliar(parou.concluidoEm(), c.avaliados(),
					provas.stream()
						.filter(p -> p.prova().conteudo().equals(slug))
						.map(p -> new RegraDoCertificado.Nota(p.prova().modulo(), p.prova().fim(), p.acertos(), p.total()))
						.toList())
				.cumpriuEm();
			if (cumpriu != null) {
				certificados.save(new CertificadoPortal(emissor.novoCodigo(), conta, slug, nome, c.nome(), c.categoria(), c.mentores(), c.segundos(),
						!c.avaliados().isEmpty(), cumpriu, cumpriu.plusSeconds(45)));
			}
		});
	}

	/** O que o portal guarda da pessoa: onde parou, a Minha lista, o que gostou, as provas e o horário de estudo. */
	private void guardarEstado(long conta, Estudo plano, Feito feito, List<Corrigida> provas, List<String> noAr, Instant agora) {
		Map<String, Object> progresso = new LinkedHashMap<>();
		Map<String, String> gostou = new LinkedHashMap<>();
		feito.progresso().forEach((slug, p) -> {
			progresso.put(slug, doProgresso(p));
			if (p.concluidoEm() != null) {
				gostou.put(slug, gostou.size() % 2 == 0 ? "amei" : "gostei");
			}
		});
		Map<String, Object> notas = new LinkedHashMap<>();
		// A última de cada módulo é a que passou.
		provas.forEach(p -> notas.put(p.prova().conteudo() + ":" + p.prova().modulo(),
				Map.of("acertos", p.acertos(), "total", p.total(), "quando", p.prova().fim().toEpochMilli())));
		Map<String, Object> estado = new LinkedHashMap<>();
		estado.put("lista", noAr.stream().filter(s -> !feito.progresso().containsKey(s)).limit(plano.lista()).toList());
		estado.put("avaliacoes", gostou);
		estado.put("progresso", progresso);
		estado.put("lembretes", List.of());
		estado.put("provas", notas);
		estado.put("avisos", List.of());
		if (plano.horario() != null) {
			estado.put("jornada", Map.of("horario", plano.horario()));
		}
		Instant mudou = feito.visitas().stream().map(EstudoDeDemonstracao.Visita::fim).max(Comparator.naturalOrder()).orElse(agora);
		banco.sql("insert into portal_estado (conta_id, dados, atualizado_em) values (:conta, :dados, :quando)")
			.param("conta", conta)
			.param("dados", json.writeValueAsString(estado))
			.param("quando", mudou.atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.update();
	}

	private static Map<String, Object> doProgresso(Parou p) {
		Map<String, Object> campos = new LinkedHashMap<>();
		campos.put("aula", p.aula());
		campos.put("segundos", p.segundos());
		campos.put("duracao", p.duracao());
		campos.put("quando", p.quando().toEpochMilli());
		campos.put("vistas", p.vistas());
		if (p.concluidoEm() != null) {
			campos.put("concluido", true);
			campos.put("concluidoEm", p.concluidoEm().toEpochMilli());
		}
		return campos;
	}

	// ------------------------------------------------------------------ o sino

	/** Põe um aviso no sino, com a data de quando ele teria chegado. O mesmo assunto não entra duas vezes. */
	public void avisar(long conta, Aviso a) {
		TipoDeAviso tipo = a.mentor() ? TipoDeAviso.MENTOR : TipoDeAviso.COMUNIDADE;
		banco.sql("""
				insert into portal_aviso (conta_id, tipo, chave, titulo, texto, link, conteudo, quando, criado_em, lido_em, expira_em)
				values (:conta, :tipo, :chave, :titulo, :texto, :link, :conteudo, :quando, :quando, cast(:lido as timestamptz), :expira)
				on conflict (conta_id, chave) do nothing
				""")
			.param("conta", conta)
			.param("tipo", tipo.name())
			.param("chave", a.chave())
			.param("titulo", a.titulo())
			.param("texto", a.texto())
			.param("link", a.link())
			.param("conteudo", a.conteudo())
			.param("quando", a.quando().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("lido", a.lido() ? a.quando().plus(Duration.ofMinutes(9)).atOffset(ZoneOffset.UTC) : null, Types.TIMESTAMP_WITH_TIMEZONE)
			.param("expira", a.quando().plus(tipo.validade()).atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
			.update();
	}

	// ------------------------------------------------------------------ as datas

	/** Há tantos dias, na hora dada (em Brasília). Nunca no futuro: a de hoje que ainda não chegou fica para uns minutos atrás. */
	public static Instant ha(int dias, String hora, Instant agora) {
		LocalDate dia = agora.atZone(Datas.FUSO).toLocalDate().minusDays(dias);
		return antesDe(dia.atTime(LocalTime.parse(hora)).atZone(Datas.FUSO).toInstant(), agora, 4);
	}

	/** O instante, ou tantos minutos antes de agora se ele ainda não chegou. */
	public static Instant antesDe(Instant quando, Instant agora, int minutos) {
		Instant teto = agora.minus(Duration.ofMinutes(minutos));
		return quando.isAfter(teto) ? teto : quando;
	}

}
