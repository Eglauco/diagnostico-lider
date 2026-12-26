package br.com.diagnosticolider.suporte;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Imagem;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;

/**
 * Os atendimentos e as mensagens no banco. Quem vai mudar um atendimento trava a linha ({@link #travar}), dá os passos e grava tudo de
 * uma vez ({@link #salvar}), na mesma transação. As consultas do líder nunca passam pelas notas da equipe.
 */
@Repository
class BancoDoSuporte {

	/** A última palavra de um atendimento (sem as linhas de aviso), para a lista de quem atende. */
	record Ultima(long atendimentoId, long seq, Quem autor, Tipo tipo, byte[] texto) {
	}

	record Nota(long id, long atendimentoId, long usuarioId, String autorNome, byte[] texto, Instant criadaEm) {
	}

	/** A avaliação de um fim do atendimento. numero: 0 é a primeira; cada reabertura pede outra. */
	record Avaliacao(long atendimentoId, int numero, Long atendenteId, Integer nota, String resolveu, byte[] comentario, Instant criadaEm,
			Instant mudadaEm, Instant vistaEm, String vistaPor) {

		/** Nota baixa ou problema sem resolver: alguém da equipe precisa olhar. */
		boolean pedeAtencao() {
			return (nota != null && nota <= RegrasDoSuporte.NOTA_BAIXA) || "NAO".equals(resolveu);
		}

		/** A pessoa contou que o problema continua, no todo ou em parte. */
		boolean faltouResolver() {
			return "NAO".equals(resolveu) || "EM_PARTE".equals(resolveu);
		}

	}

	private final JdbcClient banco;

	BancoDoSuporte(JdbcClient banco) {
		this.banco = banco;
	}

	// ------------------------------------------------------------------ o atendimento

	/** Grava um atendimento novo e põe o id nele. */
	void abrir(Atendimento a) {
		a.id = banco.sql("""
				insert into suporte_atendimento (conta_id, nome, chave, situacao, recado, teste, assunto_id, assunto, origem, aparelho, versao_do_app, onde,
				       conteudo, aula, segundos, aberto_em, na_fila_desde, na_hora, sal)
				values (:conta, :nome, :chave, :situacao, :recado, :teste, :assuntoId, :assunto, :origem, :aparelho, :app, :onde, :conteudo, :aula, :segundos,
				       :aberto, :fila, :naHora, :sal)
				returning id
				""")
			.param("conta", a.contaId)
			.param("nome", a.nome)
			.param("chave", a.chave)
			.param("situacao", a.situacao.name())
			.param("recado", a.recado)
			.param("teste", a.teste)
			.param("assuntoId", a.assuntoId)
			.param("assunto", a.assunto)
			.param("origem", a.contexto.origem().name())
			.param("aparelho", a.contexto.aparelho())
			.param("app", a.contexto.versao())
			.param("onde", a.contexto.onde())
			.param("conteudo", a.contexto.conteudo())
			.param("aula", a.contexto.aula())
			.param("segundos", a.contexto.segundos())
			.param("aberto", data(a.abertoEm))
			.param("fila", data(a.naFilaDesde))
			.param("naHora", a.naHora)
			.param("sal", a.sal, Types.BINARY)
			.query(Long.class)
			.single();
	}

	/** Grava tudo o que os passos mudaram. A linha precisa estar travada por esta transação. */
	void salvar(Atendimento a) {
		banco.sql("""
				update suporte_atendimento set situacao = :situacao, recado = :recado, voltou = :voltou, assunto_id = :assuntoId, assunto = :assunto,
				       na_fila_desde = :fila, prometido_ate = :prometido, atendente_id = :atendente, preferido_id = :preferido, assumido_em = :assumido,
				       com_atendente_desde = :desde, primeira_resposta_em = :primeira, ultima_do_lider_em = :doLider, ultima_da_equipe_em = :daEquipe,
				       esperando_desde = :esperando, ultima_seq = :seq, versao = :versao, lida_pelo_lider = :lidaLider, lida_pela_equipe = :lidaEquipe,
				       lembrado_em = :lembrado, encerra_em = :encerra, perguntou_em = :perguntou, encerrado_em = :encerrado, encerrado_por = :por,
				       encerrado_por_id = :porId, fim = :fim, reaberturas = :reaberturas, reaberto_em = :reaberto, espera = :espera, resposta = :resposta,
				       conversa = :conversa, conta_certa = :certa, voltou_em = :voltouEm, email_em = :email, registro_seq = :registroSeq, registro_marca = :registroMarca
				 where id = :id
				""")
			.param("situacao", a.situacao.name())
			.param("recado", a.recado)
			.param("voltou", a.voltou)
			.param("assuntoId", a.assuntoId)
			.param("assunto", a.assunto)
			.param("fila", data(a.naFilaDesde))
			.param("prometido", data(a.prometidoAte), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("atendente", a.atendenteId)
			.param("preferido", a.preferidoId)
			.param("assumido", data(a.assumidoEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("desde", data(a.comAtendenteDesde), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("primeira", data(a.primeiraRespostaEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("doLider", data(a.ultimaDoLiderEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("daEquipe", data(a.ultimaDaEquipeEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("esperando", data(a.esperandoDesde), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("seq", a.ultimaSeq)
			.param("versao", a.versao)
			.param("lidaLider", a.lidaPeloLider)
			.param("lidaEquipe", a.lidaPelaEquipe)
			.param("lembrado", data(a.lembradoEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("encerra", data(a.encerraEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("perguntou", data(a.perguntouEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("encerrado", data(a.encerradoEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("por", a.encerradoPor == null ? null : a.encerradoPor.name())
			.param("porId", a.encerradoPorId)
			.param("fim", a.fim == null ? null : a.fim.name())
			.param("reaberturas", a.reaberturas)
			.param("reaberto", data(a.reabertoEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("espera", a.espera)
			.param("resposta", a.resposta)
			.param("conversa", a.conversa)
			.param("certa", a.contaCerta, Types.BOOLEAN)
			.param("voltouEm", data(a.voltouEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("email", data(a.emailEm), Types.TIMESTAMP_WITH_TIMEZONE)
			.param("registroSeq", a.registroSeq)
			.param("registroMarca", a.registroMarca, Types.BINARY)
			.param("id", a.id)
			.update();
	}

	Optional<Atendimento> daId(long id) {
		return banco.sql("select * from suporte_atendimento where id = :id").param("id", id).query((rs, n) -> atendimento(rs)).optional();
	}

	/** Um atendimento desta conta (vazio também para o que é de outra: a resposta é a mesma). */
	Optional<Atendimento> daConta(long conta, long id) {
		return banco.sql("select * from suporte_atendimento where id = :id and conta_id = :conta")
			.param("id", id)
			.param("conta", conta)
			.query((rs, n) -> atendimento(rs))
			.optional();
	}

	/**
	 * Trava a linha até o fim da transação, já com o que valia no instante em que a trava saiu. "no key": quem grava um aviso do celular ou uma
	 * mensagem só confere que o atendimento existe, e não precisa esperar.
	 */
	Optional<Atendimento> travar(long id) {
		return banco.sql("select * from suporte_atendimento where id = :id for no key update").param("id", id).query((rs, n) -> atendimento(rs)).optional();
	}

	/** Trava a linha se ninguém mais estiver mexendo nela (vazio: alguém está). */
	Optional<Atendimento> travarSeLivre(long id) {
		return banco.sql("select * from suporte_atendimento where id = :id for no key update skip locked")
			.param("id", id)
			.query((rs, n) -> atendimento(rs))
			.optional();
	}

	/** O atendimento aberto desta conta. */
	Optional<Atendimento> aberto(long conta) {
		return banco.sql("select * from suporte_atendimento where conta_id = :conta and situacao <> 'ENCERRADO'")
			.param("conta", conta)
			.query((rs, n) -> atendimento(rs))
			.optional();
	}

	/**
	 * O atendimento que a barra do portal e o ícone do app acompanham: o aberto, ou o que encerrou com algo que o líder ainda não viu (e ainda
	 * dá para continuar).
	 */
	Optional<Atendimento> atual(long conta, Instant agora) {
		return aberto(conta).or(() -> encerrados(conta, null, 1).stream()
			.filter(a -> a.podeReabrir(agora) && a.lidaPeloLider < a.ultimaSeq && novasParaOLider(a.id, a.lidaPeloLider) > 0)
			.findFirst());
	}

	/** Um por vez: duas aberturas da mesma conta no mesmo instante esperam uma pela outra. */
	void umaAberturaPorVez(long conta) {
		banco.sql("select id from portal_conta where id = :conta for no key update").param("conta", conta).query(Long.class).optional();
	}

	/** As conversas em que a equipe espera o líder, com a última palavra dela até esta hora. sql: o que mais precisa valer. */
	private List<Long> parados(String sql, Instant ate) {
		return banco.sql("""
				select id from suporte_atendimento where situacao = 'EM_ATENDIMENTO' and esperando_desde is null and encerra_em is null
				   and ultima_da_equipe_em <= :ate and\s""" + sql + " order by ultima_da_equipe_em limit 100").param("ate", data(ate)).query(Long.class).list();
	}

	/**
	 * Hora de tocar o celular de novo: o líder não respondeu, e isto ainda não foi feito desde a última resposta dele. Quem deixou recado e
	 * ainda não voltou a escrever (Atendimento.recadoSemVolta) já recebeu um toque com a resposta.
	 */
	List<Long> paraLembrar(Instant ate) {
		return parados("""
				lembrado_em is null and perguntou_em is null and ultima_da_equipe_em > now() - interval '1 day'
				and (not recado or ultima_do_lider_em > case when reaberto_em is null then assumido_em else com_atendente_desde end)""", ate);
	}

	/** Parados há dias, sem ninguém ter encerrado. */
	List<Long> esquecidos(Instant ate) {
		return parados("true", ate);
	}

	/** A hora de encerrar que o líder leu já passou. */
	List<Long> vencidos(Instant agora) {
		return banco.sql("select id from suporte_atendimento where situacao = 'EM_ATENDIMENTO' and encerra_em <= :agora order by encerra_em limit 100")
			.param("agora", data(agora))
			.query(Long.class)
			.list();
	}

	/** O líder espera desde antes desta hora, e quem está com a conversa não escreveu nada desde que ficou com ela. */
	List<Long> semNinguemEscrever(Instant ate) {
		return banco.sql("""
				select id from suporte_atendimento where situacao = 'EM_ATENDIMENTO' and esperando_desde <= :ate and com_atendente_desde <= :ate
				   and (ultima_da_equipe_em is null or ultima_da_equipe_em <= com_atendente_desde) order by esperando_desde limit 100
				""").param("ate", data(ate)).query(Long.class).list();
	}

	/** Quem não viu a resposta da equipe até esta hora e ainda não recebeu o e-mail dela. */
	List<Long> paraEmail(Instant desde, Instant ate) {
		return banco.sql("""
				select a.id from suporte_atendimento a join portal_conta c on c.id = a.conta_id and c.ativa
				 where a.email_em is null and a.situacao <> 'NA_FILA' and a.lida_pelo_lider < a.ultima_seq
				   and a.ultima_da_equipe_em between :desde and :ate
				   and exists (select 1 from suporte_mensagem m
				                where m.atendimento_id = a.id and m.seq > a.lida_pelo_lider and m.autor = 'EQUIPE' and m.tipo <> 'AVISO')
				 order by a.ultima_da_equipe_em limit 50
				""").param("desde", data(desde)).param("ate", data(ate)).query(Long.class).list();
	}

	Optional<String> email(long conta) {
		return banco.sql("select email from portal_conta where id = :id and ativa").param("id", conta).query(String.class).optional();
	}

	/** O atendimento é de alguém da própria equipe, experimentando. O de uma conta de teste também é de teste, mas espera resposta. */
	boolean daEquipe(long conta) {
		return banco.sql("select exists (select 1 from portal_conta c join usuario u on lower(u.email) = c.email and u.ativo where c.id = :id)")
			.param("id", conta)
			.query(Boolean.class)
			.single();
	}

	/** O aviso à equipe sai no máximo de tempos em tempos. Falso: já saiu há pouco. */
	boolean avisarAEquipe(Instant agora, Instant seAntesDe) {
		return banco.sql("update suporte_geral set equipe_avisada_em = :agora where id = 1 and (equipe_avisada_em is null or equipe_avisada_em < :antes)")
			.param("agora", data(agora))
			.param("antes", data(seAntesDe))
			.update() > 0;
	}

	/** O e-mail não saiu: o próximo aviso à equipe pode ir antes. */
	void avisarDeNovoDepoisDe(Instant comoSeAvisadaEm) {
		banco.sql("update suporte_geral set equipe_avisada_em = :em where id = 1").param("em", data(comoSeAvisadaEm)).update();
	}

	// ------------------------------------------------------------------ o prazo de guarda e a conta que sai

	/** Os atendimentos com imagens de antes desta hora. */
	List<Long> comImagensVencidas(Instant antesDe) {
		return banco.sql("""
				select a.id from suporte_atendimento a where a.encerrado_em < :antes and a.imagens_apagadas_em is null
				   and exists (select 1 from suporte_mensagem m where m.atendimento_id = a.id and m.imagem is not null) order by a.id limit 200
				""").param("antes", data(antesDe)).query(Long.class).list();
	}

	List<Long> vencidosDeVez(Instant antesDe) {
		return banco.sql("select id from suporte_atendimento where encerrado_em < :antes order by id limit 200")
			.param("antes", data(antesDe))
			.query(Long.class)
			.list();
	}

	List<String> imagens(long atendimento) {
		return banco.sql("select distinct imagem from suporte_mensagem where atendimento_id = :id and imagem is not null")
			.param("id", atendimento)
			.query(String.class)
			.list();
	}

	void semImagens(long atendimento, Instant agora) {
		banco.sql("update suporte_mensagem set imagem = null where atendimento_id = :id and imagem is not null").param("id", atendimento).update();
		banco.sql("update suporte_atendimento set imagens_apagadas_em = :agora where id = :id").param("agora", data(agora)).param("id", atendimento).update();
	}

	/** O atendimento inteiro, com o registro dele: só aqui o banco deixa apagar uma linha do registro. */
	void apagarDeVez(long atendimento) {
		banco.sql("select set_config('suporte.limpeza', 'sim', true)").query(String.class).single();
		banco.sql("delete from suporte_registro where corrente = :id").param("id", atendimento).update();
		banco.sql("delete from suporte_atendimento where id = :id").param("id", atendimento).update();
		banco.sql("select set_config('suporte.limpeza', '', true)").query(String.class).single();
	}

	List<Long> daConta(long conta) {
		return banco.sql("select id from suporte_atendimento where conta_id = :conta order by id").param("conta", conta).query(Long.class).list();
	}

	/** A conta saiu: sobra o esqueleto (as horas, o assunto e a nota), sem a pessoa e sem nada do que foi escrito. */
	void semAPessoa(long atendimento, Instant agora) {
		banco.sql("update suporte_mensagem set texto = null, imagem = null where atendimento_id = :id").param("id", atendimento).update();
		banco.sql("update suporte_nota set texto = null where atendimento_id = :id").param("id", atendimento).update();
		banco.sql("update suporte_avaliacao set comentario = null where atendimento_id = :id").param("id", atendimento).update();
		banco.sql("""
				update suporte_atendimento set nome = null, sal = null, aparelho = null, versao_do_app = null, onde = null, conteudo = null, aula = null,
				       segundos = null, textos_apagados_em = :agora, imagens_apagadas_em = :agora where id = :id
				""").param("agora", data(agora)).param("id", atendimento).update();
	}

	// ------------------------------------------------------------------ as conversas de alguém

	/** As conversas desta pessoa da equipe com o líder esperando uma resposta. */
	List<Long> esperandoPor(long usuario) {
		return banco.sql("""
				select id from suporte_atendimento where situacao = 'EM_ATENDIMENTO' and atendente_id = :usuario and esperando_desde is not null order by id
				""").param("usuario", usuario).query(Long.class).list();
	}

	/** O atendimento que este pedido já abriu, ou aquele em que a mensagem dele já entrou: a resposta pode ter se perdido no caminho. */
	Optional<Atendimento> daChave(long conta, UUID chave) {
		return banco.sql("""
				select a.* from suporte_atendimento a where a.conta_id = :conta and (a.chave = :chave
					or exists (select 1 from suporte_mensagem m where m.atendimento_id = a.id and m.chave = :chave)) order by a.id desc limit 1
				""")
			.param("conta", conta)
			.param("chave", chave)
			.query((rs, n) -> atendimento(rs))
			.optional();
	}

	int abertosDesde(long conta, Instant desde) {
		return banco.sql("select count(*) from suporte_atendimento where conta_id = :conta and aberto_em > :desde")
			.param("conta", conta)
			.param("desde", data(desde))
			.query(Integer.class)
			.single();
	}

	List<Atendimento> naFila() {
		return banco.sql("select * from suporte_atendimento where situacao = 'NA_FILA' order by na_fila_desde, id").query((rs, n) -> atendimento(rs)).list();
	}

	List<Atendimento> conversando() {
		return banco.sql("select * from suporte_atendimento where situacao = 'EM_ATENDIMENTO' order by com_atendente_desde, id")
			.query((rs, n) -> atendimento(rs))
			.list();
	}

	/** Os encerrados da conta, do mais novo para o mais antigo. antes: a partir de qual (nulo: do começo). */
	List<Atendimento> encerrados(long conta, Long antes, int limite) {
		return banco.sql("""
				select * from suporte_atendimento where conta_id = :conta and situacao = 'ENCERRADO' and (cast(:antes as bigint) is null or id < :antes)
				 order by id desc limit :limite
				""").param("conta", conta).param("antes", antes).param("limite", limite).query((rs, n) -> atendimento(rs)).list();
	}

	/** A chave da foto de cada conta que tem uma (portal_conta). */
	Map<Long, String> fotos(Collection<Long> contas) {
		if (contas.isEmpty()) {
			return Map.of();
		}
		Map<Long, String> todas = new HashMap<>();
		banco.sql("select id, foto from portal_conta where id in (:ids) and foto is not null")
			.param("ids", contas)
			.query((rs, n) -> Map.entry(rs.getLong("id"), rs.getString("foto")))
			.list()
			.forEach(e -> todas.put(e.getKey(), e.getValue()));
		return todas;
	}

	int quantos(long conta) {
		return banco.sql("select count(*) from suporte_atendimento where conta_id = :conta").param("conta", conta).query(Integer.class).single();
	}

	// ------------------------------------------------------------------ as mensagens

	void inserir(MensagemDoSuporte m) {
		banco.sql("""
				insert into suporte_mensagem (atendimento_id, seq, chave, autor, usuario_id, autor_nome, tipo, texto, imagem, largura, altura, aviso, criada_em)
				values (:id, :seq, :chave, :autor, :usuario, :nome, :tipo, :texto, :imagem, :largura, :altura, :aviso, :em)
				""")
			.param("id", m.atendimentoId())
			.param("seq", m.seq())
			.param("chave", m.chave())
			.param("autor", m.autor().name())
			.param("usuario", m.usuarioId())
			.param("nome", m.autorNome())
			.param("tipo", m.tipo().name())
			.param("texto", m.texto(), Types.BINARY)
			.param("imagem", m.imagem() == null ? null : m.imagem().chave())
			.param("largura", m.imagem() == null ? null : m.imagem().largura())
			.param("altura", m.imagem() == null ? null : m.imagem().altura())
			.param("aviso", m.aviso() == null ? null : m.aviso().name())
			.param("em", data(m.criadaEm()))
			.update();
	}

	/** As mensagens depois desta, em ordem (0: todas). */
	List<MensagemDoSuporte> mensagens(long atendimento, long depois) {
		return banco.sql("select * from suporte_mensagem where atendimento_id = :id and seq > :depois order by seq")
			.param("id", atendimento)
			.param("depois", depois)
			.query((rs, n) -> mensagem(rs))
			.list();
	}

	Optional<MensagemDoSuporte> daChaveDaMensagem(long atendimento, UUID chave) {
		return banco.sql("select * from suporte_mensagem where atendimento_id = :id and chave = :chave")
			.param("id", atendimento)
			.param("chave", chave)
			.query((rs, n) -> mensagem(rs))
			.optional();
	}

	/** De qual atendimento é esta imagem, se ela ainda existe. */
	boolean temImagem(long atendimento, String chave) {
		return banco.sql("select exists (select 1 from suporte_mensagem where atendimento_id = :id and imagem = :chave)")
			.param("id", atendimento)
			.param("chave", chave)
			.query(Boolean.class)
			.single();
	}

	/** A última mensagem de verdade de cada um. */
	Map<Long, Ultima> ultimas(Collection<Long> ids) {
		return porAtendimento(ids, "order by m.seq desc");
	}

	/** A última coisa que o líder escreveu em cada um: na fila, é o que diz a quem vai atender do que se trata. */
	Map<Long, Ultima> ultimasDoLider(Collection<Long> ids) {
		return porAtendimento(ids, "and m.autor = 'LIDER' order by m.seq desc");
	}

	/** A primeira coisa que o líder escreveu em cada um: é como a pessoa reconhece um atendimento antigo. */
	Map<Long, Ultima> primeiras(Collection<Long> ids) {
		return porAtendimento(ids, "and m.autor = 'LIDER' order by m.seq");
	}

	private Map<Long, Ultima> porAtendimento(Collection<Long> ids, String qual) {
		if (ids.isEmpty()) {
			return Map.of();
		}
		Map<Long, Ultima> todas = new HashMap<>();
		banco.sql("""
				select a.id, u.seq, u.autor, u.tipo, u.texto from suporte_atendimento a
				  join lateral (select * from suporte_mensagem m where m.atendimento_id = a.id and m.tipo <> 'AVISO'\s""" + qual + """
				\s limit 1) u on true
				 where a.id in (:ids)
				""")
			.param("ids", ids)
			.query((rs, n) -> new Ultima(rs.getLong("id"), rs.getLong("seq"), Quem.valueOf(rs.getString("autor")), Tipo.valueOf(rs.getString("tipo")),
					rs.getBytes("texto")))
			.list()
			.forEach(u -> todas.put(u.atendimentoId(), u));
		return todas;
	}

	/** Quantas mensagens do líder a equipe ainda não leu, em cada um. */
	Map<Long, Integer> novasDoLider(Collection<Long> ids) {
		if (ids.isEmpty()) {
			return Map.of();
		}
		Map<Long, Integer> todas = new HashMap<>();
		banco.sql("""
				select a.id, count(*) as novas from suporte_atendimento a
				  join suporte_mensagem m on m.atendimento_id = a.id and m.autor = 'LIDER' and m.seq > a.lida_pela_equipe
				 where a.id in (:ids) group by a.id
				""").param("ids", ids).query((rs, n) -> Map.entry(rs.getLong("id"), rs.getInt("novas"))).list().forEach(e -> todas.put(e.getKey(), e.getValue()));
		return todas;
	}

	/**
	 * O que o líder ainda não viu: o que a equipe escreveu e o que pede uma ação dele ({@link MensagemDoSuporte#chamaOLider}). Quem entrou na
	 * conversa só conta se ainda não escreveu nada: "Ana entrou" seguido de um "Oi!" é uma novidade, e não duas.
	 */
	int novasParaOLider(long atendimento, long lidaAte) {
		return banco.sql("""
				select greatest(count(*) filter (where aviso is null or aviso not in ('ENTROU', 'TROCOU', 'CONTINUOU')), least(count(*), 1))
				  from suporte_mensagem where atendimento_id = :id and seq > :lida
				   and (autor = 'EQUIPE' and aviso is distinct from 'VOLTOU' or autor = 'SISTEMA' and aviso in ('VAI_ENCERRAR', 'INATIVIDADE'))
				""").param("id", atendimento).param("lida", lidaAte).query(Integer.class).single();
	}

	// ------------------------------------------------------------------ as notas da equipe e a avaliação

	/** A mesma nota mandada de novo (a resposta se perdeu no caminho). */
	boolean temNota(long atendimento, UUID chave) {
		return banco.sql("select exists (select 1 from suporte_nota where atendimento_id = :id and chave = :chave)")
			.param("id", atendimento)
			.param("chave", chave)
			.query(Boolean.class)
			.single();
	}

	long abrirNota(long atendimento, long usuario, String nome, UUID chave, Instant agora) {
		return banco.sql("""
				insert into suporte_nota (atendimento_id, usuario_id, autor_nome, chave, criada_em) values (:id, :usuario, :nome, :chave, :em) returning id
				""").param("id", atendimento).param("usuario", usuario).param("nome", nome).param("chave", chave).param("em", data(agora)).query(Long.class).single();
	}

	void escreverNota(long nota, byte[] texto) {
		banco.sql("update suporte_nota set texto = :texto where id = :id").param("texto", texto, Types.BINARY).param("id", nota).update();
	}

	List<Nota> notas(long atendimento) {
		return banco.sql("select * from suporte_nota where atendimento_id = :id order by id")
			.param("id", atendimento)
			.query((rs, n) -> new Nota(rs.getLong("id"), rs.getLong("atendimento_id"), rs.getLong("usuario_id"), rs.getString("autor_nome"),
					rs.getBytes("texto"), instante(rs, "criada_em")))
			.list();
	}

	/** Grava a avaliação deste fim. O que vier nulo fica como estava. O que mudou volta para "Pede atenção", se for o caso. */
	void avaliar(long atendimento, int numero, Long atendente, Integer nota, String resolveu, byte[] comentario, Instant agora) {
		// Quem chama travou o atendimento: ninguém grava a mesma avaliação no meio destes dois passos.
		int mudou = avaliacao("""
				update suporte_avaliacao set nota = coalesce(cast(:nota as int), nota), resolveu = coalesce(cast(:resolveu as varchar), resolveu),
				       comentario = coalesce(cast(:comentario as bytea), comentario), mudada_em = :agora, vista_em = null, vista_por = null
				 where atendimento_id = :id and numero = :numero
				""", atendimento, numero, nota, resolveu, comentario, agora).update();
		if (mudou == 0) {
			avaliacao("""
					insert into suporte_avaliacao (atendimento_id, numero, atendente_id, nota, resolveu, comentario, criada_em, mudada_em)
					values (:id, :numero, :atendente, :nota, :resolveu, :comentario, :agora, :agora)
					""", atendimento, numero, nota, resolveu, comentario, agora).param("atendente", atendente).update();
		}
	}

	private JdbcClient.StatementSpec avaliacao(String sql, long atendimento, int numero, Integer nota, String resolveu, byte[] comentario, Instant agora) {
		return banco.sql(sql)
			.param("id", atendimento)
			.param("numero", numero)
			.param("nota", nota)
			.param("resolveu", resolveu)
			.param("comentario", comentario, Types.BINARY)
			.param("agora", data(agora));
	}

	/** A avaliação que conta: a última. */
	Optional<Avaliacao> avaliacao(long atendimento) {
		return banco.sql("select * from suporte_avaliacao where atendimento_id = :id order by numero desc limit 1")
			.param("id", atendimento)
			.query((rs, n) -> avaliacao(rs))
			.optional();
	}

	Optional<Avaliacao> avaliacaoDoFim(long atendimento, int numero) {
		return banco.sql("select * from suporte_avaliacao where atendimento_id = :id and numero = :numero")
			.param("id", atendimento)
			.param("numero", numero)
			.query((rs, n) -> avaliacao(rs))
			.optional();
	}

	/** Alguém da equipe olhou a avaliação que pedia atenção. Falso: outra pessoa já tinha olhado. */
	boolean vista(long atendimento, String quem, Instant agora) {
		return banco.sql("update suporte_avaliacao set vista_em = :agora, vista_por = :quem where atendimento_id = :id and vista_em is null")
			.param("agora", data(agora))
			.param("quem", quem)
			.param("id", atendimento)
			.update() > 0;
	}

	/** Quantas avaliações baixas, ou de problema sem resolver, ninguém olhou ainda. */
	int pedemAtencao() {
		return banco.sql("""
				select count(*) from (select distinct on (v.atendimento_id) v.* from suporte_avaliacao v
				    join suporte_atendimento a on a.id = v.atendimento_id and not a.teste order by v.atendimento_id, v.numero desc) u
				 where u.vista_em is null and (u.nota <= :baixa or u.resolveu = 'NAO')
				""").param("baixa", RegrasDoSuporte.NOTA_BAIXA).query(Integer.class).single();
	}

	List<Avaliacao> avaliacoes(Collection<Long> ids) {
		return ids.isEmpty() ? List.of()
				: banco.sql("select distinct on (atendimento_id) * from suporte_avaliacao where atendimento_id in (:ids) order by atendimento_id, numero desc")
					.param("ids", ids)
					.query((rs, n) -> avaliacao(rs))
					.list();
	}

	// ------------------------------------------------------------------ das linhas para os registros

	static Atendimento atendimento(ResultSet rs) throws SQLException {
		Atendimento a = new Atendimento();
		a.id = rs.getLong("id");
		a.contaId = longo(rs, "conta_id");
		a.nome = rs.getString("nome");
		a.chave = rs.getObject("chave", UUID.class);
		a.teste = rs.getBoolean("teste");
		a.contexto = new Atendimento.Contexto(Atendimento.Origem.valueOf(rs.getString("origem")), rs.getString("aparelho"), rs.getString("versao_do_app"),
				rs.getString("onde"), rs.getString("conteudo"), rs.getString("aula"), inteiro(rs, "segundos"));
		a.abertoEm = instante(rs, "aberto_em");
		a.naHora = rs.getBoolean("na_hora");
		a.sal = rs.getBytes("sal");
		a.situacao = Atendimento.Situacao.valueOf(rs.getString("situacao"));
		a.recado = rs.getBoolean("recado");
		a.voltou = rs.getBoolean("voltou");
		a.assuntoId = longo(rs, "assunto_id");
		a.assunto = rs.getString("assunto");
		a.naFilaDesde = instante(rs, "na_fila_desde");
		a.voltouEm = instante(rs, "voltou_em");
		a.prometidoAte = instante(rs, "prometido_ate");
		a.contaCerta = rs.getObject("conta_certa", Boolean.class);
		a.atendenteId = longo(rs, "atendente_id");
		a.preferidoId = longo(rs, "preferido_id");
		a.assumidoEm = instante(rs, "assumido_em");
		a.comAtendenteDesde = instante(rs, "com_atendente_desde");
		a.primeiraRespostaEm = instante(rs, "primeira_resposta_em");
		a.ultimaDoLiderEm = instante(rs, "ultima_do_lider_em");
		a.ultimaDaEquipeEm = instante(rs, "ultima_da_equipe_em");
		a.esperandoDesde = instante(rs, "esperando_desde");
		a.ultimaSeq = rs.getLong("ultima_seq");
		a.versao = rs.getLong("versao");
		a.lidaPeloLider = rs.getLong("lida_pelo_lider");
		a.lidaPelaEquipe = rs.getLong("lida_pela_equipe");
		a.lembradoEm = instante(rs, "lembrado_em");
		a.encerraEm = instante(rs, "encerra_em");
		a.perguntouEm = instante(rs, "perguntou_em");
		a.encerradoEm = instante(rs, "encerrado_em");
		String por = rs.getString("encerrado_por");
		a.encerradoPor = por == null ? null : Quem.valueOf(por);
		a.encerradoPorId = longo(rs, "encerrado_por_id");
		String fim = rs.getString("fim");
		a.fim = fim == null ? null : Atendimento.Fim.valueOf(fim);
		a.reaberturas = rs.getInt("reaberturas");
		a.reabertoEm = instante(rs, "reaberto_em");
		a.espera = inteiro(rs, "espera");
		a.resposta = inteiro(rs, "resposta");
		a.conversa = rs.getInt("conversa");
		a.emailEm = instante(rs, "email_em");
		a.registroSeq = rs.getInt("registro_seq");
		a.registroMarca = rs.getBytes("registro_marca");
		a.textosApagadosEm = instante(rs, "textos_apagados_em");
		a.imagensApagadasEm = instante(rs, "imagens_apagadas_em");
		return a;
	}

	private static MensagemDoSuporte mensagem(ResultSet rs) throws SQLException {
		String aviso = rs.getString("aviso");
		Tipo tipo = Tipo.valueOf(rs.getString("tipo"));
		Imagem imagem = tipo == Tipo.IMAGEM ? new Imagem(rs.getString("imagem"), rs.getInt("largura"), rs.getInt("altura")) : null;
		return new MensagemDoSuporte(rs.getLong("atendimento_id"), rs.getLong("seq"), rs.getObject("chave", UUID.class), Quem.valueOf(rs.getString("autor")),
				longo(rs, "usuario_id"), rs.getString("autor_nome"), tipo, rs.getBytes("texto"), imagem, aviso == null ? null : Aviso.valueOf(aviso),
				instante(rs, "criada_em"));
	}

	private static Avaliacao avaliacao(ResultSet rs) throws SQLException {
		return new Avaliacao(rs.getLong("atendimento_id"), rs.getInt("numero"), longo(rs, "atendente_id"), inteiro(rs, "nota"), rs.getString("resolveu"),
				rs.getBytes("comentario"), instante(rs, "criada_em"), instante(rs, "mudada_em"), instante(rs, "vista_em"), rs.getString("vista_por"));
	}

	static OffsetDateTime data(Instant quando) {
		return quando == null ? null : quando.atOffset(ZoneOffset.UTC);
	}

	static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

	static Long longo(ResultSet rs, String coluna) throws SQLException {
		long valor = rs.getLong(coluna);
		return rs.wasNull() ? null : valor;
	}

	static Integer inteiro(ResultSet rs, String coluna) throws SQLException {
		int valor = rs.getInt(coluna);
		return rs.wasNull() ? null : valor;
	}

}
