package br.com.diagnosticolider.comunidade;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * As denúncias das Mensagens entram na mesma fila das do mural (a moderação do painel), com os mesmos motivos, prazos e plantão.
 * Uma denúncia aberta por pessoa denunciada: quem denuncia depois soma nela. O texto das mensagens não passa por aqui: a cópia do
 * que foi marcado fica com o pacote mensagens, cifrada.
 */
@Service
public class FilaDeDenuncias {

	/** O alvo das denúncias de mensagens (alvo_id é o número da conta denunciada). */
	private static final String MENSAGENS = DenunciaDaComunidade.Alvo.MENSAGENS.name();

	/** O que a fila mostra no lugar do texto. */
	private static final String TRECHO = "Mensagens enviadas em uma conversa";

	/** Quantas vezes procurar uma denúncia aberta quando a equipe decide a de antes no mesmo instante. */
	private static final int TENTAR_ABRIR = 3;

	/** grave: o motivo pede ação na hora. */
	public record Caso(long id, boolean grave) {
	}

	private final JdbcClient banco;

	private final EntradaNaComunidade entrada;

	private final ConsultasDaModeracao moderacao;

	private final DenunciaDaComunidadeRepository denuncias;

	private final PlantaoDaModeracao plantao;

	private final AvisosDaComunidade avisos;

	private final QuemDaEquipe equipe;

	FilaDeDenuncias(JdbcClient banco, EntradaNaComunidade entrada, ConsultasDaModeracao moderacao, DenunciaDaComunidadeRepository denuncias,
			PlantaoDaModeracao plantao, AvisosDaComunidade avisos, QuemDaEquipe equipe) {
		this.banco = banco;
		this.entrada = entrada;
		this.moderacao = moderacao;
		this.denuncias = denuncias;
		this.plantao = plantao;
		this.avisos = avisos;
		this.equipe = equipe;
	}

	/** Os motivos que pedem ação na hora, pelos ids do banco. */
	public static List<String> motivosGraves() {
		return Arrays.stream(MotivoDaDenuncia.values()).filter(MotivoDaDenuncia::ocultaNaHora).map(MotivoDaDenuncia::id).toList();
	}

	/**
	 * Abre a denúncia das mensagens de uma pessoa, ou soma na que já está aberta. contaAtiva: a conta denunciada ainda existe. A
	 * mesma pessoa de novo não conta duas vezes, mas um motivo mais grave vale. Nos motivos graves, o plantão recebe um e-mail.
	 */
	@Transactional
	public Caso denunciarMensagens(long quem, long denunciada, boolean contaAtiva, String motivo, String nota) {
		MotivoDaDenuncia m = MotivoDaDenuncia.doId(motivo)
			.orElseThrow(() -> ErrosDaComunidade.invalido("Escolha o que está errado.", "motivo"));
		if (m.soPerfil()) {
			throw ErrosDaComunidade.invalido("Este motivo é só para perfis. Escolha outro.", "motivo");
		}
		Instant agora = entrada.agora();
		DenunciaDaComunidade d = aberta(quem, denunciada, contaAtiva, m, agora);
		long id = d.getId();
		boolean eraGrave = d.getPessoas() > 0 && d.motivo().ocultaNaHora();
		moderacao.somarPessoa(id, quem, m, nota, agora);
		d.somar(m, moderacao.pessoas(id), agora);
		denuncias.flush();
		if (d.motivo().ocultaNaHora() && !eraGrave) {
			plantao.avisar(d, "Mensagens entre líderes");
		}
		return new Caso(id, d.motivo().ocultaNaHora());
	}

	/**
	 * A denúncia aberta das mensagens desta conta, travada (uma nova, se não há). Se a equipe decidiu a que estava aberta enquanto esta
	 * esperava a vez, abre outra: somar numa decidida seria não chegar a ninguém.
	 */
	private DenunciaDaComunidade aberta(long quem, long denunciada, boolean contaAtiva, MotivoDaDenuncia m, Instant agora) {
		for (int vez = 0; vez < TENTAR_ABRIR; vez++) {
			banco.sql("""
					insert into comunidade_denuncia (alvo, alvo_id, comunidade, autor_id, motivo, prazo_em, criada_em, pessoas, situacao, trecho)
					values (:alvo, :conta, coalesce((select m.comunidade from comunidade_membro m where m.conta_id = :quem), :comunidade),
					        cast(:autor as bigint), :motivo, :prazo, :agora, 0, 'ABERTA', :trecho)
					on conflict (alvo, alvo_id) where situacao = 'ABERTA' do nothing
					""")
				.param("alvo", MENSAGENS)
				.param("conta", denunciada)
				.param("quem", quem)
				.param("comunidade", RegrasDaComunidade.ABERTA)
				.param("autor", contaAtiva ? denunciada : null)
				.param("motivo", m.id())
				.param("prazo", Timestamp.from(agora.plus(m.prazo())))
				.param("agora", Timestamp.from(agora))
				.param("trecho", TRECHO)
				.update();
			Optional<DenunciaDaComunidade> d = banco
				.sql("select id from comunidade_denuncia where alvo = :alvo and alvo_id = :conta and situacao = 'ABERTA'")
				.param("alvo", MENSAGENS)
				.param("conta", denunciada)
				.query(Long.class)
				.optional()
				.flatMap(denuncias::travar)
				.filter(DenunciaDaComunidade::aberta);
			if (d.isPresent()) {
				return d.get();
			}
		}
		throw ErrosDaComunidade.conflito("Não deu para enviar a denúncia agora. Tente de novo.");
	}

	/** Quantas pessoas diferentes denunciaram as mensagens desta conta desde a data (sem as que a equipe disse que não eram nada). */
	@Transactional(readOnly = true)
	public int quemDenunciou(long conta, Instant desde) {
		return banco.sql("""
				select count(distinct p.conta_id) from comunidade_denuncia_pessoa p join comunidade_denuncia d on d.id = p.denuncia_id
				 where d.alvo = :alvo and d.alvo_id = :conta and d.situacao <> 'MANTIDO' and p.criada_em > :desde
				""")
			.param("alvo", MENSAGENS)
			.param("conta", conta)
			.param("desde", Timestamp.from(desde))
			.query(Integer.class)
			.single();
	}

	/** A decisão que pausou as mensagens desta conta (a que acaba por último): a página onde ela lê o motivo e pede a revisão. */
	@Transactional(readOnly = true)
	public Optional<Long> ultimaPausa(long conta) {
		return banco.sql("""
				select id from comunidade_denuncia
				 where alvo = :alvo and autor_id = :conta and situacao = 'REMOVIDO' and pausa is not null and liberada_em is null
				 order by case when pausa = 'sem-prazo' then timestamptz '9999-12-31' else decidida_em + (pausa || ' days')::interval end desc,
				          id desc
				 limit 1
				""").param("alvo", MENSAGENS).param("conta", conta).query(Long.class).optional();
	}

	/**
	 * A equipe acaba com a pausa antes do prazo (a sem prazo só acaba assim), a desta denúncia e qualquer outra da mesma pessoa. Fica
	 * no registro quem liberou e quando, e a pessoa recebe um aviso. Devolve a conta dela.
	 */
	@Transactional
	public long liberar(long denuncia) {
		DenunciaDaComunidade d = denuncias.travar(denuncia)
			.filter(x -> x.getAlvo() == DenunciaDaComunidade.Alvo.MENSAGENS)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.DENUNCIA_NAO_ENCONTRADA));
		Instant agora = entrada.agora();
		if (!d.pausada(agora)) {
			throw ErrosDaComunidade.conflito("Esta pausa já acabou. Atualize a lista.");
		}
		String quem = equipe.agora().nome();
		d.liberar(agora, quem);
		banco.sql("""
				update comunidade_denuncia set liberada_em = :agora, liberada_por = :quem
				 where alvo = :alvo and alvo_id = :conta and situacao = 'REMOVIDO' and pausa is not null and liberada_em is null and id <> :id
				""")
			.param("agora", Timestamp.from(agora))
			.param("quem", quem)
			.param("alvo", MENSAGENS)
			.param("conta", d.getAlvoId())
			.param("id", d.getId())
			.update();
		avisos.pausaEncerrada(d);
		return d.getAlvoId();
	}

	/** A denúncia de mensagens existe (para a equipe abrir a cópia dela). */
	@Transactional(readOnly = true)
	public boolean existe(long denuncia) {
		return banco.sql("select exists (select 1 from comunidade_denuncia where id = :id and alvo = :alvo)")
			.param("id", denuncia)
			.param("alvo", MENSAGENS)
			.query(Boolean.class)
			.single();
	}

}
