package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.comunidade.DenunciaDaComunidade.Alvo;
import br.com.diagnosticolider.comunidade.DenunciaDaComunidade.Situacao;
import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.AutorDenunciado;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.ContestacaoDoAutor;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.ContestacaoNoPainel;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Contestar;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.DenunciaNoPainel;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Denunciar;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Moderacao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Plantao;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As denúncias e a moderação da comunidade. No portal: denunciar um post, uma resposta ou um perfil (some na hora para
 * quem denunciou; nos motivos graves, para todos, e o plantão recebe um e-mail), a página da decisão sobre uma
 * publicação sua e o pedido de revisão (até 24 horas depois da remoção). No painel: as denúncias (manter ou remover),
 * as contestações (restaurar ou manter) e o plantão.
 * <p>
 * As denúncias de mensagens entram na mesma fila ({@link FilaDeDenuncias}): remover pausa as mensagens da pessoa por um tempo, e
 * quem faz isso é a {@link ModeracaoDasMensagens}.
 */
@Service
class ModeracaoDaComunidade {

	/** Escondido na hora por uma denúncia grave, até a decisão. */
	static final String SISTEMA = "SISTEMA";

	/** Removido pela equipe. */
	static final String MODERACAO = "MODERACAO";

	private static final String NAO_ENTENDEMOS = "Não entendemos o que você quer denunciar. Atualize a página e tente de novo.";

	private final EntradaNaComunidade entrada;

	private final ConsultasDaComunidade consultas;

	private final ConsultasDaModeracao moderacao;

	private final DenunciaDaComunidadeRepository denuncias;

	private final ContestacaoDaComunidadeRepository contestacoes;

	private final PlantaoDaComunidadeRepository plantoes;

	private final PostDaComunidadeRepository posts;

	private final RespostaDaComunidadeRepository respostas;

	private final MembroDaComunidadeRepository membros;

	private final CatalogoService catalogo;

	private final AvisosDaComunidade avisos;

	private final PlantaoDaModeracao plantao;

	private final NomesDasComunidades comunidades;

	private final QuemDaEquipe equipe;

	private final UsuarioRepository usuarios;

	private final ModeracaoDasMensagens mensagens;

	ModeracaoDaComunidade(EntradaNaComunidade entrada, ConsultasDaComunidade consultas, ConsultasDaModeracao moderacao,
			DenunciaDaComunidadeRepository denuncias, ContestacaoDaComunidadeRepository contestacoes, PlantaoDaComunidadeRepository plantoes,
			PostDaComunidadeRepository posts, RespostaDaComunidadeRepository respostas, MembroDaComunidadeRepository membros,
			CatalogoService catalogo, AvisosDaComunidade avisos, PlantaoDaModeracao plantao, NomesDasComunidades comunidades,
			QuemDaEquipe equipe, UsuarioRepository usuarios, ModeracaoDasMensagens mensagens) {
		this.entrada = entrada;
		this.consultas = consultas;
		this.moderacao = moderacao;
		this.denuncias = denuncias;
		this.contestacoes = contestacoes;
		this.plantoes = plantoes;
		this.posts = posts;
		this.respostas = respostas;
		this.membros = membros;
		this.catalogo = catalogo;
		this.avisos = avisos;
		this.plantao = plantao;
		this.comunidades = comunidades;
		this.equipe = equipe;
		this.usuarios = usuarios;
		this.mensagens = mensagens;
	}

	/** O que foi denunciado, achado e conferido: quem escreveu, o trecho e se todos ainda o veem. */
	private record Denunciado(Alvo alvo, Long id, Long autor, String comunidade, String trecho, boolean visivelParaTodos) {
	}

	// ------------------------------------------------------------------ no portal

	/**
	 * Denuncia um post, uma resposta ou um perfil desta comunidade (o que é seu, não). Some na hora para quem
	 * denunciou; várias pessoas no mesmo alvo somam numa denúncia só, com o motivo e o prazo do mais grave. Nos motivos
	 * graves, o alvo some para todos e o plantão recebe um e-mail. A mesma pessoa de novo no mesmo alvo não conta.
	 */
	@Transactional
	public void denunciar(PortalService.Pessoa pessoa, Denunciar pedido) {
		Contexto c = entrada.paraDenunciar(pessoa);
		MotivoDaDenuncia motivo = MotivoDaDenuncia.doId(pedido.motivo())
			.orElseThrow(() -> ErrosDaComunidade.invalido("Escolha o que está errado.", "motivo"));
		Alvo alvo = alvo(pedido.alvo());
		if (motivo.soPerfil() && alvo != Alvo.PERFIL) {
			throw ErrosDaComunidade.invalido("Este motivo é só para perfis. Escolha outro.", "motivo");
		}
		String nota = opcional(pedido.nota(), RegrasDaComunidade.NOTA_DA_DENUNCIA, "O que você quer contar pode ter até 500 caracteres.",
				"nota");
		Denunciado d = switch (alvo) {
			case POST -> post(c, pedido.id());
			case RESPOSTA -> resposta(c, pedido.id());
			case PERFIL -> perfil(c, pedido.id());
			// As mensagens são denunciadas dentro da conversa, com as que a pessoa marcou.
			case MENSAGENS -> throw ErrosDaComunidade.pedidoInvalido(NAO_ENTENDEMOS);
		};
		if (d.autor().equals(c.contaId())) {
			throw ErrosDaComunidade.proibido("Você não pode denunciar o que você mesmo escreveu.");
		}
		// Já denunciou (agora ou antes): não conta de novo.
		if (consultas.ocultoPara(c.contaId(), alvo.name(), d.id())) {
			return;
		}
		if (!d.visivelParaTodos()) {
			throw ErrosDaComunidade.naoEncontrado(naoEncontrado(alvo));
		}
		Instant agora = entrada.agora();
		if (!moderacao.ocultarPara(c.contaId(), alvo.name(), d.id(), agora)) {
			return;
		}
		Long id = moderacao.abrirDenuncia(alvo.name(), d.id(), d.comunidade(), d.autor(), motivo, d.trecho(), agora);
		DenunciaDaComunidade denuncia = denuncias.travar(id).orElseThrow();
		if (!moderacao.somarPessoa(id, c.contaId(), motivo, nota, agora)) {
			return;
		}
		denuncia.somar(motivo, moderacao.pessoas(id), agora);
		if (denuncia.motivo().ocultaNaHora()) {
			ocultar(alvo, d.id(), SISTEMA, agora);
			plantao.avisar(denuncia, comunidades.titulo(d.comunidade()));
		}
	}

	/**
	 * A página da remoção de uma publicação sua: o motivo, a decisão e o pedido de revisão. Só depois que a equipe
	 * removeu (ou com um pedido de revisão): uma denúncia aberta ou mantida nunca chega ao autor, que não fica sabendo
	 * que alguém denunciou. Para qualquer outra pessoa (a equipe inclusive), 404.
	 */
	@Transactional(readOnly = true)
	public Moderacao decisao(PortalService.Pessoa pessoa, String id) {
		DenunciaDaComunidade d = doAutor(pessoa, id, false);
		ContestacaoDaComunidade ct = contestacoes.findByDenunciaId(d.getId()).orElse(null);
		if (d.getSituacao() != Situacao.REMOVIDO && ct == null) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.DECISAO_NAO_ENCONTRADA);
		}
		boolean removida = d.getSituacao() == Situacao.REMOVIDO;
		return new Moderacao(String.valueOf(d.getId()), d.getAlvo().naApi(), d.getTrecho(), d.motivo().id(), d.motivo().nome(),
				d.getSituacao().name(), d.aberta() ? null : d.getSituacao().name().toLowerCase(Locale.ROOT), d.getDecididaEm(),
				d.getContestavelAte(), removida && ct == null && d.getLiberadaEm() == null && d.contestavel(entrada.agora()),
				ct == null ? null : new ContestacaoDoAutor(ct.getArgumento(), ct.getCriadaEm(), ct.getSituacao().name(), ct.getDecididaEm()),
				d.pausadaAte(), d.getLiberadaEm(), outraPausa(d));
	}

	/** Até quando outra decisão deixa as mensagens da pessoa pausadas depois desta (nulo: nenhuma). */
	private Instant outraPausa(DenunciaDaComunidade d) {
		if (d.getAlvo() != Alvo.MENSAGENS) {
			return null;
		}
		Instant agora = entrada.agora();
		Instant vale = moderacao.pausaQueVale(d.getAlvoId(), agora);
		return vale != null && (!d.pausada(agora) || vale.isAfter(d.pausadaAte())) ? vale : null;
	}

	/** Pede para rever a remoção de uma publicação sua (uma vez, até 24 horas depois da decisão). */
	@Transactional
	public void contestar(PortalService.Pessoa pessoa, Contestar pedido) {
		// Travada: dois pedidos ao mesmo tempo viram um só.
		DenunciaDaComunidade d = doAutor(pessoa, pedido.denuncia(), true);
		// Uma denúncia aberta ou mantida nunca chega ao autor: para ele, ela não existe.
		if (d.getSituacao() != Situacao.REMOVIDO) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.DECISAO_NAO_ENCONTRADA);
		}
		if (contestacoes.findByDenunciaId(d.getId()).isPresent()) {
			throw ErrosDaComunidade.conflito("Você já pediu para revermos esta decisão.");
		}
		Instant agora = entrada.agora();
		if (!d.contestavel(agora)) {
			throw ErrosDaComunidade.conflito("O prazo para pedir a revisão acabou: eram 24 horas depois da decisão.");
		}
		String argumento = obrigatorio(pedido.argumento(), RegrasDaComunidade.ARGUMENTO_DA_CONTESTACAO,
				"Conte por que a decisão deveria mudar.", "A explicação pode ter até 1.000 caracteres.", "argumento");
		contestacoes.save(new ContestacaoDaComunidade(d.getId(), argumento, agora));
	}

	// ------------------------------------------------------------------ no painel: as denúncias

	/** abertas: a de prazo mais curto primeiro. decididas: as dos últimos 90 dias, a mais recente primeiro. */
	@Transactional(readOnly = true)
	public List<DenunciaNoPainel> denuncias(String situacao) {
		List<DenunciaDaComunidade> lista = switch (situacao == null || situacao.isBlank() ? "abertas" : situacao.strip()) {
			case "abertas" -> denuncias.findBySituacaoOrderByPrazoEmAscIdAsc(Situacao.ABERTA);
			case "decididas" -> denuncias.findBySituacaoNotAndDecididaEmGreaterThanEqualOrderByDecididaEmDescIdDesc(Situacao.ABERTA,
					entrada.agora().minus(RegrasDaComunidade.JANELA_DAS_DECIDIDAS));
			default -> throw ErrosDaComunidade.pedidoInvalido("Escolha as denúncias abertas ou as decididas.");
		};
		if (lista.isEmpty()) {
			return List.of();
		}
		List<Long> ids = lista.stream().map(DenunciaDaComunidade::getId).toList();
		Map<Long, AutorDenunciado> autores = autores(lista.stream().map(DenunciaDaComunidade::getAutorId).toList());
		Map<String, String> titulos = comunidades.titulos(lista.stream().map(DenunciaDaComunidade::getComunidade).distinct().toList());
		Map<Long, List<String>> notas = moderacao.notas(ids);
		List<DenunciaDaComunidade> deMensagens = lista.stream().filter(d -> d.getAlvo() == Alvo.MENSAGENS).toList();
		Map<Long, Integer> marcadas = moderacao.quantasMensagens(deMensagens.stream().map(DenunciaDaComunidade::getId).toList());
		Set<Long> contidas = deMensagens.isEmpty() ? Set.of()
				: mensagens.contidas(deMensagens.stream().map(DenunciaDaComunidade::getAlvoId).distinct().toList());
		Map<Long, ContestacaoDaComunidade> contestadas = contestacoes.findByDenunciaIdIn(ids)
			.stream()
			.collect(Collectors.toMap(ContestacaoDaComunidade::getDenunciaId, Function.identity()));
		Map<Long, String> onde = onde(lista);
		return lista.stream()
			.map(d -> new DenunciaNoPainel(String.valueOf(d.getId()), d.motivo().id(), d.motivo().nome(), titulos.get(d.getComunidade()),
					autores.get(d.getAutorId()), tipo(d.getAlvo()), onde.get(d.getId()), d.getTrecho(), notas.getOrDefault(d.getId(), List.of()),
					d.getPessoas(), d.getCriadaEm(), d.getPrazoEm(),
					d.getAlvo() == Alvo.MENSAGENS ? contidas.contains(d.getAlvoId()) : d.motivo().ocultaNaHora(),
					situacao(d, contestadas.get(d.getId())), d.getDecididaEm(), d.getDecididaPor(), d.getNotaDaDecisao(),
					marcadas.getOrDefault(d.getId(), 0), d.getPausa(), d.getLiberadaEm(), d.getLiberadaPor()))
			.toList();
	}

	/**
	 * Decide uma denúncia aberta. manter: o alvo volta, se estava escondido na hora. remover: o alvo sai do ar para
	 * todos e o autor recebe o aviso, com o motivo e o pedido de revisão (até 24 horas). nota: só para a equipe.
	 * <p>
	 * Nas mensagens, remover apaga as que foram denunciadas e pausa as da pessoa pelo prazo escolhido.
	 */
	@Transactional
	public void decidir(String id, ModeracaoDtos.Decisao pedido) {
		DenunciaDaComunidade d = denuncias.travar(numero(id, ErrosDaComunidade.DENUNCIA_NAO_ENCONTRADA))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.DENUNCIA_NAO_ENCONTRADA));
		if (!d.aberta()) {
			throw ErrosDaComunidade.conflito("Esta denúncia já foi decidida. Atualize a lista.");
		}
		String decisao = pedido.decisao() == null ? "" : pedido.decisao().strip();
		String nota = opcional(pedido.nota(), RegrasDaComunidade.NOTA_DA_DECISAO, "A nota pode ter até 500 caracteres.", "nota");
		boolean dasMensagens = d.getAlvo() == Alvo.MENSAGENS;
		QuemDaEquipe.Autor autor = equipe.agora();
		Instant agora = entrada.agora();
		switch (decisao) {
			case "manter" -> {
				d.manter(agora, autor.id(), autor.nome(), nota);
				if (dasMensagens) {
					mensagens.manter(d.getAlvoId());
				}
				else {
					mostrar(d.getAlvo(), d.getAlvoId(), true);
				}
			}
			case "remover" -> {
				PausaDasMensagens pausa = dasMensagens ? PausaDasMensagens.doId(pedido.prazo())
					.orElseThrow(() -> ErrosDaComunidade.invalido("Escolha por quanto tempo a pessoa fica sem trocar mensagens.", "prazo")) : null;
				d.remover(agora, autor.id(), autor.nome(), nota);
				if (dasMensagens) {
					// Uma pausa mais longa que já valia continua valendo.
					Instant outra = moderacao.pausaQueVale(d.getAlvoId(), agora);
					Instant ate = d.pausar(pausa);
					mensagens.remover(d.getId(), d.getAlvoId(), outra != null && outra.isAfter(ate) ? outra : ate);
				}
				else {
					ocultar(d.getAlvo(), d.getAlvoId(), MODERACAO, agora);
				}
				avisos.publicacaoRemovida(d);
			}
			default -> throw ErrosDaComunidade.pedidoInvalido("Escolha manter ou remover.");
		}
	}

	/** Quantas denúncias esperam decisão. */
	@Transactional(readOnly = true)
	public int denunciasAbertas() {
		return Math.toIntExact(denuncias.countBySituacao(Situacao.ABERTA));
	}

	// ------------------------------------------------------------------ no painel: as contestações

	/** abertas: a mais antiga primeiro. decididas: as dos últimos 90 dias, a mais recente primeiro. */
	@Transactional(readOnly = true)
	public List<ContestacaoNoPainel> contestacoes(String situacao) {
		List<ContestacaoDaComunidade> lista = switch (situacao == null || situacao.isBlank() ? "abertas" : situacao.strip()) {
			case "abertas" -> contestacoes.findBySituacaoOrderByCriadaEmAscIdAsc(ContestacaoDaComunidade.Situacao.ABERTA);
			case "decididas" -> contestacoes.findBySituacaoNotAndDecididaEmGreaterThanEqualOrderByDecididaEmDescIdDesc(
					ContestacaoDaComunidade.Situacao.ABERTA, entrada.agora().minus(RegrasDaComunidade.JANELA_DAS_DECIDIDAS));
			default -> throw ErrosDaComunidade.pedidoInvalido("Escolha as contestações abertas ou as decididas.");
		};
		if (lista.isEmpty()) {
			return List.of();
		}
		Map<Long, DenunciaDaComunidade> porId = denuncias.findAllById(lista.stream().map(ContestacaoDaComunidade::getDenunciaId).toList())
			.stream()
			.collect(Collectors.toMap(DenunciaDaComunidade::getId, Function.identity()));
		Map<Long, AutorDenunciado> autores = autores(porId.values().stream().map(DenunciaDaComunidade::getAutorId).toList());
		Map<String, String> titulos = comunidades.titulos(porId.values().stream().map(DenunciaDaComunidade::getComunidade).distinct().toList());
		Map<Long, Integer> marcadas = moderacao.quantasMensagens(
				porId.values().stream().filter(d -> d.getAlvo() == Alvo.MENSAGENS).map(DenunciaDaComunidade::getId).toList());
		return lista.stream().filter(ct -> porId.containsKey(ct.getDenunciaId())).map(ct -> {
			DenunciaDaComunidade d = porId.get(ct.getDenunciaId());
			return new ContestacaoNoPainel(String.valueOf(ct.getId()), String.valueOf(d.getId()), titulos.get(d.getComunidade()),
					autores.get(d.getAutorId()), tipo(d.getAlvo()), "removido", d.motivo().nome(), d.getTrecho(), ct.getArgumento(),
					ct.getCriadaEm(), ct.prazo(), ct.getSituacao().naApi(), marcadas.getOrDefault(d.getId(), 0), d.getPausa());
		}).toList();
	}

	/** Decide uma contestação aberta. restaurar: a publicação volta. manter: continua removida. O autor recebe o aviso. */
	@Transactional
	public void decidirContestacao(String id, ModeracaoDtos.DecisaoDaContestacao pedido) {
		ContestacaoDaComunidade ct = contestacoes.travar(numero(id, ErrosDaComunidade.CONTESTACAO_NAO_ENCONTRADA))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONTESTACAO_NAO_ENCONTRADA));
		if (!ct.aberta()) {
			throw ErrosDaComunidade.conflito("Esta contestação já foi decidida. Atualize a lista.");
		}
		String decisao = pedido.decisao() == null ? "" : pedido.decisao().strip();
		if (!decisao.equals("restaurar") && !decisao.equals("manter")) {
			throw ErrosDaComunidade.pedidoInvalido("Escolha restaurar ou manter a decisão.");
		}
		boolean restaurar = decisao.equals("restaurar");
		DenunciaDaComunidade d = denuncias.findById(ct.getDenunciaId())
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.DENUNCIA_NAO_ENCONTRADA));
		QuemDaEquipe.Autor autor = equipe.agora();
		ct.decidir(restaurar, entrada.agora(), autor.id(), autor.nome());
		if (restaurar && d.getAlvo() == Alvo.MENSAGENS) {
			Instant agora = entrada.agora();
			d.liberar(agora, autor.nome());
			mensagens.liberar(d.getAlvoId(), moderacao.pausaQueVale(d.getAlvoId(), agora));
		}
		else if (restaurar) {
			mostrar(d.getAlvo(), d.getAlvoId(), false);
		}
		avisos.contestacaoDecidida(d, restaurar, outraPausa(d));
	}

	/** Quantas contestações esperam decisão. */
	@Transactional(readOnly = true)
	public int contestacoesAbertas() {
		return Math.toIntExact(contestacoes.countBySituacao(ContestacaoDaComunidade.Situacao.ABERTA));
	}

	// ------------------------------------------------------------------ no painel: o plantão

	@Transactional(readOnly = true)
	public Plantao plantao() {
		PlantaoDaComunidade p = plantoes.findById(PlantaoDaComunidade.UNICO).orElseThrow();
		return new Plantao(p.getTitularEmail(), p.getSubstitutaEmail());
	}

	/** Troca o plantão: a titular (obrigatória) e a substituta (opcional), as duas usuárias ativas do painel. */
	@Transactional
	public Plantao salvarPlantao(Plantao pedido) {
		String titular = daEquipe(pedido.titular(), "titular");
		if (titular == null) {
			throw ErrosDaComunidade.invalido("Escolha quem fica de titular no plantão.", "titular");
		}
		String substituta = daEquipe(pedido.substituta(), "substituta");
		if (substituta != null && substituta.equalsIgnoreCase(titular)) {
			throw ErrosDaComunidade.invalido("A substituta precisa ser outra pessoa da equipe.", "substituta");
		}
		PlantaoDaComunidade p = plantoes.findById(PlantaoDaComunidade.UNICO).orElseThrow();
		p.trocar(titular, substituta, entrada.agora(), equipe.agora().nome());
		return new Plantao(titular, substituta);
	}

	// ------------------------------------------------------------------ o que foi denunciado

	private Denunciado post(Contexto c, String id) {
		PostDaComunidade p = posts.findById(numero(id, ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA))
			.filter(x -> x.getApagadoEm() == null && x.getComunidade().equals(c.comunidade()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA));
		if (p.getAutorId() == null) {
			throw ErrosDaComunidade.invalido("Este post é da própria comunidade. Se algo nele está errado, fale com o Suporte.", "alvo");
		}
		return new Denunciado(Alvo.POST, p.getId(), p.getAutorId(), p.getComunidade(), trecho(p.getTexto()), p.visivel());
	}

	private Denunciado resposta(Contexto c, String id) {
		RespostaDaComunidade r = respostas.findById(numero(id, ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA))
			.filter(x -> x.getApagadoEm() == null)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
		PostDaComunidade p = posts.findById(r.getPostId())
			.filter(x -> x.getComunidade().equals(c.comunidade()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA));
		boolean paiVisivel = r.getPaiId() == null || respostas.findById(r.getPaiId()).filter(RespostaDaComunidade::visivel).isPresent();
		return new Denunciado(Alvo.RESPOSTA, r.getId(), r.getAutorId(), p.getComunidade(), trecho(r.getTexto()),
				r.visivel() && paiVisivel && p.visivel());
	}

	private Denunciado perfil(Contexto c, String codigo) {
		MembroDaComunidade m = membros.findByCodigo(codigo == null ? "" : codigo.strip())
			.filter(x -> x.getComunidade().equals(c.comunidade()) && x.aceitouRegras())
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.LIDER_NAO_ENCONTRADO));
		ConsultasDaComunidade.Cartao cartao = consultas.cartoes(List.of(m.getContaId())).get(m.getContaId());
		List<String> partes = new ArrayList<>();
		if (cartao != null) {
			partes.add(cartao.nome());
		}
		partes.add(m.getLinha());
		partes.add(m.getSobre());
		String texto = partes.stream().filter(x -> x != null && !x.isBlank()).collect(Collectors.joining(" · "));
		return new Denunciado(Alvo.PERFIL, m.getContaId(), m.getContaId(), m.getComunidade(), trecho(texto.isEmpty() ? "Perfil sem texto" : texto),
				m.visivel());
	}

	/** Esconde o alvo de todos. por: SISTEMA (na hora) ou MODERACAO (removido). */
	private void ocultar(Alvo alvo, Long id, String por, Instant agora) {
		switch (alvo) {
			case POST -> posts.findById(id).ifPresent(p -> p.ocultar(por, agora));
			case RESPOSTA -> respostas.findById(id).ifPresent(r -> {
				r.ocultar(por, agora);
				// A recontagem é SQL: a resposta escondida já precisa estar no banco.
				respostas.flush();
				consultas.recontarRespostas(r.getPostId());
			});
			case PERFIL -> membros.findById(id).ifPresent(m -> m.ocultar(por, agora));
			case MENSAGENS -> throw new IllegalArgumentException("As mensagens são com a ModeracaoDasMensagens");
		}
	}

	/** O alvo volta para todos. soDoSistema: só se estava escondido na hora (o removido pela equipe fica). */
	private void mostrar(Alvo alvo, Long id, boolean soDoSistema) {
		switch (alvo) {
			case POST -> posts.findById(id).filter(p -> !soDoSistema || SISTEMA.equals(p.getOcultoPor())).ifPresent(PostDaComunidade::mostrar);
			case RESPOSTA -> respostas.findById(id).filter(r -> !soDoSistema || SISTEMA.equals(r.getOcultoPor())).ifPresent(r -> {
				r.mostrar();
				respostas.flush();
				consultas.recontarRespostas(r.getPostId());
			});
			case PERFIL -> membros.findById(id).filter(m -> !soDoSistema || SISTEMA.equals(m.getOcultoPor())).ifPresent(MembroDaComunidade::mostrar);
			case MENSAGENS -> throw new IllegalArgumentException("As mensagens são com a ModeracaoDasMensagens");
		}
	}

	// ------------------------------------------------------------------ apoio

	/** A denúncia de uma publicação da pessoa. De outra pessoa (ou para a equipe): 404. */
	private DenunciaDaComunidade doAutor(PortalService.Pessoa pessoa, String id, boolean travar) {
		long n = numero(id, ErrosDaComunidade.DECISAO_NAO_ENCONTRADA);
		return (travar ? denuncias.travar(n) : denuncias.findById(n))
			.filter(d -> (!pessoa.equipe() || pessoa.mentor()) && Long.valueOf(pessoa.contaId()).equals(d.getAutorId()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.DECISAO_NAO_ENCONTRADA));
	}

	/** Quem escreveu o que foi denunciado: o nome da conta e o código do perfil (a conta nula foi excluída). */
	private Map<Long, AutorDenunciado> autores(List<Long> contas) {
		Map<Long, ConsultasDaComunidade.Cartao> cartoes = consultas.cartoes(contas.stream().filter(Objects::nonNull).distinct().toList());
		Map<Long, AutorDenunciado> mapa = new HashMap<>();
		for (Long conta : contas) {
			ConsultasDaComunidade.Cartao c = cartoes.get(conta);
			mapa.put(conta, c == null ? new AutorDenunciado(conta == null ? "Conta excluída" : "Líder que saiu da comunidade", null) : new AutorDenunciado(c.nome(), c.codigo()));
		}
		return mapa;
	}

	/** Onde estava cada alvo: "no mural", "em Delegar sem medo" (o conteúdo da conversa), "no perfil" ou "nas mensagens". */
	private Map<Long, String> onde(List<DenunciaDaComunidade> lista) {
		List<Long> idsDasRespostas = lista.stream().filter(d -> d.getAlvo() == Alvo.RESPOSTA).map(DenunciaDaComunidade::getAlvoId).toList();
		Map<Long, Long> postDaResposta = new HashMap<>();
		respostas.findAllById(idsDasRespostas).forEach(r -> postDaResposta.put(r.getId(), r.getPostId()));
		List<Long> idsDosPosts = new ArrayList<>(lista.stream().filter(d -> d.getAlvo() == Alvo.POST).map(DenunciaDaComunidade::getAlvoId).toList());
		idsDosPosts.addAll(postDaResposta.values());
		Map<Long, String> conteudoDoPost = new HashMap<>();
		posts.findAllById(idsDosPosts.stream().distinct().toList()).forEach(p -> {
			if (p.getConteudo() != null) {
				conteudoDoPost.put(p.getId(), p.getConteudo());
			}
		});
		Map<String, CatalogoService.ConteudoNoMapa> mapa = conteudoDoPost.isEmpty() ? Map.of() : catalogo.mapa();
		Map<Long, String> onde = new HashMap<>();
		for (DenunciaDaComunidade d : lista) {
			Long post = switch (d.getAlvo()) {
				case POST -> d.getAlvoId();
				case RESPOSTA -> postDaResposta.get(d.getAlvoId());
				case PERFIL, MENSAGENS -> null;
			};
			String conteudo = post == null ? null : conteudoDoPost.get(post);
			CatalogoService.ConteudoNoMapa c = conteudo == null ? null : mapa.get(conteudo);
			onde.put(d.getId(), switch (d.getAlvo()) {
				case PERFIL -> "no perfil";
				case MENSAGENS -> "nas mensagens";
				case POST, RESPOSTA -> c == null ? "no mural" : "em " + c.nome();
			});
		}
		return onde;
	}

	/** "aberta", "mantido", "removido" ou "restaurado" (removido e desfeito pela contestação). */
	static String situacao(DenunciaDaComunidade d, ContestacaoDaComunidade ct) {
		return switch (d.getSituacao()) {
			case ABERTA -> "aberta";
			case MANTIDO -> "mantido";
			case REMOVIDO -> ct != null && ct.getSituacao() == ContestacaoDaComunidade.Situacao.RESTAURADO ? "restaurado" : "removido";
		};
	}

	/** Como o painel chama o alvo: "post", "comentario" (uma resposta), "perfil" ou "mensagens". */
	static String tipo(Alvo alvo) {
		return switch (alvo) {
			case POST -> "post";
			case RESPOSTA -> "comentario";
			case PERFIL -> "perfil";
			case MENSAGENS -> "mensagens";
		};
	}

	private static Alvo alvo(String bruto) {
		return switch (bruto == null ? "" : bruto.strip()) {
			case "post" -> Alvo.POST;
			case "resposta" -> Alvo.RESPOSTA;
			case "perfil" -> Alvo.PERFIL;
			default -> throw ErrosDaComunidade.pedidoInvalido(NAO_ENTENDEMOS);
		};
	}

	private static String naoEncontrado(Alvo alvo) {
		return switch (alvo) {
			case POST -> ErrosDaComunidade.CONVERSA_NAO_ENCONTRADA;
			case RESPOSTA -> ErrosDaComunidade.RESPOSTA_NAO_ENCONTRADA;
			case PERFIL, MENSAGENS -> ErrosDaComunidade.LIDER_NAO_ENCONTRADO;
		};
	}

	/** A cópia curta do texto denunciado, numa linha só. */
	private static String trecho(String texto) {
		return RegrasDaComunidade.comeco(texto, RegrasDaComunidade.TRECHO_DA_DENUNCIA);
	}

	/** O e-mail de uma usuária ativa do painel (vazio: nulo). */
	private String daEquipe(String email, String campo) {
		if (email == null || email.isBlank()) {
			return null;
		}
		return usuarios.findByEmailIgnoreCase(Usuario.normalizarEmail(email))
			.filter(Usuario::isAtivo)
			.map(Usuario::getEmail)
			.orElseThrow(() -> ErrosDaComunidade.invalido("Este e-mail não é de ninguém ativo no painel.", campo));
	}

	/** Um texto opcional (vazio: nulo), com as quebras de linha de sempre. */
	private static String opcional(String bruto, int maximo, String longo, String campo) {
		String t = bruto == null ? "" : bruto.replace("\r\n", "\n").replace('\r', '\n').strip();
		if (t.length() > maximo) {
			throw ErrosDaComunidade.invalido(longo, campo);
		}
		return t.isEmpty() ? null : t;
	}

	private static String obrigatorio(String bruto, int maximo, String vazio, String longo, String campo) {
		String t = opcional(bruto, maximo, longo, campo);
		if (t == null) {
			throw ErrosDaComunidade.invalido(vazio, campo);
		}
		return t;
	}

	private static long numero(String id, String mensagem) {
		try {
			return Long.parseLong(id == null ? "" : id.strip());
		}
		catch (NumberFormatException e) {
			throw ErrosDaComunidade.naoEncontrado(mensagem);
		}
	}

}
