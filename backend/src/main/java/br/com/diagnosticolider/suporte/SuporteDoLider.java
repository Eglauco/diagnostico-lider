package br.com.diagnosticolider.suporte;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.mensagens.CifraDasMensagens;
import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.PortalService.Pessoa;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Presenca;
import br.com.diagnosticolider.suporte.EscritaDoSuporte.Autor;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Imagem;
import br.com.diagnosticolider.suporte.SuporteDtos.Abrir;
import br.com.diagnosticolider.suporte.SuporteDtos.Agora;
import br.com.diagnosticolider.suporte.SuporteDtos.Avaliar;
import br.com.diagnosticolider.suporte.SuporteDtos.ContextoDoPedido;
import br.com.diagnosticolider.suporte.SuporteDtos.Conversa;
import br.com.diagnosticolider.suporte.SuporteDtos.Escrever;
import br.com.diagnosticolider.suporte.SuporteDtos.Estado;
import br.com.diagnosticolider.suporte.SuporteDtos.Inicio;
import br.com.diagnosticolider.suporte.SuporteDtos.Lista;

/** O Suporte de quem pede ajuda, no site e no app: abrir, escrever, ler, encerrar, continuar e avaliar. Tudo só do que é da própria conta. */
@Service
class SuporteDoLider {

	private static final int ULTIMOS = 3;

	private static final int POR_PAGINA = 20;

	private static final int ROSTOS = 4;

	private static final int ONDE = 120;

	private static final int SEGUNDOS = 86_400;

	private static final SecureRandom ACASO = new SecureRandom();

	private final BancoDoSuporte banco;

	private final EscritaDoSuporte escrita;

	private final RegistroDoSuporte registro;

	private final CartoesDoSuporte cartoes;

	private final FilaDoSuporte fila;

	private final EquipeDoSuporte equipe;

	private final AjustesDoSuporte ajustes;

	private final AssuntosDoSuporte assuntos;

	private final RitmoDoSuporte ritmo;

	private final CatalogoService catalogo;

	private final AcessoAosExclusivos acesso;

	private final CifraDasMensagens cifra;

	private final Clock clock;

	SuporteDoLider(BancoDoSuporte banco, EscritaDoSuporte escrita, RegistroDoSuporte registro, CartoesDoSuporte cartoes, FilaDoSuporte fila,
			EquipeDoSuporte equipe, AjustesDoSuporte ajustes, AssuntosDoSuporte assuntos, RitmoDoSuporte ritmo, CatalogoService catalogo,
			AcessoAosExclusivos acesso, CifraDasMensagens cifra, Clock clock) {
		this.banco = banco;
		this.escrita = escrita;
		this.registro = registro;
		this.cartoes = cartoes;
		this.fila = fila;
		this.equipe = equipe;
		this.ajustes = ajustes;
		this.assuntos = assuntos;
		this.ritmo = ritmo;
		this.catalogo = catalogo;
		this.acesso = acesso;
		this.cifra = cifra;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ ler

	@Transactional(readOnly = true)
	public Inicio inicio(Pessoa p) {
		long conta = p.contaId();
		AjustesDoSuporte.DeAgora a = ajustes.agora();
		Retrato r = fila.agora();
		Atendimento atual = banco.atual(conta, r.agora()).orElse(null);
		return new Inicio(a.geral().ligado(), a.geral().aviso(), FrasesDoSuporte.funcionamento(a.horario(), r.agora()), cartoes.rostos(ROSTOS),
				r.aberto() ? FrasesDoSuporte.atendendo(r.atendendo().size()) : null, r.aberto() ? FrasesDoSuporte.media(r.medias()) : null,
				assuntos.doLider(acesso.falaDePlano(p)),
				atual == null ? null : cartoes.estado(atual, () -> r), cartoes.resumos(banco.encerrados(conta, null, ULTIMOS), r.agora()), banco.quantos(conta),
				FrasesDoSuporte.registro(a.geral()));
	}

	/** O que a barra que acompanha o líder pelo portal mostra. */
	@Transactional(readOnly = true)
	public Agora agora(Pessoa p) {
		return new Agora(banco.atual(p.contaId(), clock.instant()).map(cartoes::estado).orElse(null));
	}

	@Transactional(readOnly = true)
	public Conversa conversa(Pessoa p, long id, long depois) {
		return cartoes.conversa(banco.daConta(p.contaId(), id).orElseThrow(ErrosDoSuporte::naoEncontrado), depois);
	}

	/** Do mais novo para o mais antigo, com o aberto no alto. antes: o id do último que a tela já tem. */
	@Transactional(readOnly = true)
	public Lista lista(Pessoa p, Long antes) {
		List<Atendimento> todos = new ArrayList<>();
		if (antes == null) {
			banco.aberto(p.contaId()).ifPresent(todos::add);
		}
		List<Atendimento> encerrados = banco.encerrados(p.contaId(), antes, POR_PAGINA + 1);
		boolean temMais = encerrados.size() > POR_PAGINA;
		todos.addAll(temMais ? encerrados.subList(0, POR_PAGINA) : encerrados);
		return new Lista(cartoes.resumos(todos, clock.instant()), temMais);
	}

	// ------------------------------------------------------------------ abrir

	/** Abre um atendimento com a primeira mensagem. Com um já aberto (em outro aparelho, por exemplo), a mensagem entra nele. */
	@Transactional
	public Conversa abrir(Pessoa p, boolean peloApp, Abrir pedido) {
		long conta = p.contaId();
		UUID chave = Conferir.chave(pedido.chave());
		String texto = Conferir.opcional(pedido.texto(), "texto", RegrasDoSuporte.TEXTO);
		if (texto == null && !Boolean.TRUE.equals(pedido.imagem())) {
			throw ErrosDoSuporte.invalido("Conte como podemos ajudar.", "texto");
		}
		ritmo.escrever(conta);
		banco.umaAberturaPorVez(conta);
		Atendimento repetido = banco.daChave(conta, chave).orElse(null);
		if (repetido != null) {
			return cartoes.conversa(repetido, 0);
		}
		// Se ele encerrou neste instante, o pedido abre outro: a mensagem não se perde.
		Atendimento aberto = banco.aberto(conta).map(visto -> meu(conta, visto.id)).filter(a -> !a.encerrado()).orElse(null);
		if (aberto != null) {
			if (texto != null) {
				gravou(aberto, texto(aberto, chave, texto));
			}
			return cartoes.conversa(aberto, 0);
		}
		ligado();
		Instant agora = RegrasDoSuporte.agora(clock);
		if (banco.abertosDesde(conta, agora.minus(Duration.ofDays(1))) >= RegrasDoSuporte.ABERTOS_POR_DIA) {
			throw ErrosDoSuporte.conflito("Você já abriu muitos atendimentos hoje. Continue em um dos que já abriu.");
		}
		return cartoes.conversa(novo(p, peloApp, chave, texto, pedido, agora), 0);
	}

	private Atendimento novo(Pessoa p, boolean peloApp, UUID chave, String texto, Abrir pedido, Instant agora) {
		Atendimento a = new Atendimento();
		a.contaId = p.contaId();
		a.nome = Conferir.curto(p.nome(), ONDE);
		a.chave = chave;
		a.teste = p.equipe() || p.teste();
		a.contexto = contexto(peloApp, pedido.contexto());
		a.abertoEm = agora;
		a.naFilaDesde = agora;
		a.situacao = Atendimento.Situacao.NA_FILA;
		a.recado = !ajustes.horario().aberto(agora);
		a.naHora = !a.recado;
		assuntos.escolhido(pedido.assunto()).ifPresent(s -> {
			a.assuntoId = s.id();
			a.assunto = s.nome();
		});
		a.sal = new byte[32];
		ACASO.nextBytes(a.sal);
		banco.abrir(a);
		registro.anotar(a, "ABRIU", Quem.LIDER, null, (peloApp ? "app" : "site") + "; " + prometer(a), agora);
		List<MensagemDoSuporte> novas = texto == null ? List.of() : List.of(escrita.texto(a, Autor.LIDER, chave, texto, agora));
		a.escreveuOLider(agora);
		a.lidaPeloLider = a.ultimaSeq;
		escrita.concluir(a, novas);
		return a;
	}

	/** Guarda o que a tela vai dizer da espera, para depois saber se a conta acertou (a já gravado: a fila sai do banco). Devolve o mesmo, para o registro. */
	private String prometer(Atendimento a) {
		Retrato r = fila.agora();
		if (!r.aberto()) {
			return "recado, com o Suporte fechado";
		}
		int posicao = Math.max(1, r.posicao(a.id));
		a.prometidoAte = r.promessa(posicao).orElse(null);
		String dito = r.faixa(posicao)
			.map(f -> "a tela disse " + f.frase())
			.orElse(r.atendendo().isEmpty() ? "ninguém disponível" : "a tela não disse quanto levaria");
		return "posição " + posicao + "; " + dito;
	}

	/** O que o aparelho contou de onde a pessoa estava. O que não confere fica de fora: nunca impede o pedido de ajuda. */
	private Atendimento.Contexto contexto(boolean peloApp, ContextoDoPedido c) {
		Atendimento.Origem origem = peloApp ? Atendimento.Origem.APP : Atendimento.Origem.SITE;
		if (c == null) {
			return new Atendimento.Contexto(origem, null, null, null, null, null, null);
		}
		String aparelho = Conferir.curto(c.aparelho(), ONDE);
		String versao = Conferir.curto(c.versao(), 20);
		String slug = c.conteudo() == null ? "" : c.conteudo().strip();
		CatalogoService.ConteudoNoMapa conteudo = slug.isEmpty() ? null : catalogo.citaveis(List.of(slug)).get(slug);
		if (conteudo == null) {
			return new Atendimento.Contexto(origem, aparelho, versao, Conferir.curto(c.onde(), ONDE), null, null, null);
		}
		List<CatalogoService.AulaNoMapa> aulas = conteudo.aulas();
		for (int i = 0; i < aulas.size(); i++) {
			if (aulas.get(i).id().equals(c.aula())) {
				String onde = aulas.size() == 1 ? conteudo.nome() : conteudo.nome() + ", aula " + (i + 1) + ": " + aulas.get(i).nome();
				Integer segundos = c.segundos() == null || c.segundos() < 0 || c.segundos() > SEGUNDOS ? null : c.segundos();
				return new Atendimento.Contexto(origem, aparelho, versao, Conferir.curto(onde, ONDE), slug, c.aula(), segundos);
			}
		}
		return new Atendimento.Contexto(origem, aparelho, versao, Conferir.curto(conteudo.nome(), ONDE), slug, null, null);
	}

	// ------------------------------------------------------------------ conversar

	@Transactional
	public Conversa escrever(Pessoa p, long id, Escrever pedido, long depois) {
		UUID chave = Conferir.chave(pedido.chave());
		String texto = Conferir.texto(pedido.texto(), "texto", RegrasDoSuporte.TEXTO, "Escreva a mensagem.");
		ritmo.escrever(p.contaId());
		Atendimento a = meu(p.contaId(), id);
		if (banco.daChaveDaMensagem(id, chave).isEmpty()) {
			exigirAberto(a);
			gravou(a, texto(a, chave, texto));
		}
		return cartoes.conversa(a, depois);
	}

	/** Antes de receber o arquivo: a pessoa pode mandar uma imagem aqui, agora. */
	@Transactional(readOnly = true)
	public void antesDaImagem(Pessoa p, long id) {
		ritmo.imagem(p.contaId());
		exigirAberto(banco.daConta(p.contaId(), id).orElseThrow(ErrosDoSuporte::naoEncontrado));
	}

	/** A imagem já está na S3. */
	@Transactional
	public Conversa imagem(Pessoa p, long id, String chaveDoAparelho, Imagem imagem, long depois) {
		UUID chave = Conferir.chave(chaveDoAparelho);
		Atendimento a = meu(p.contaId(), id);
		if (banco.daChaveDaMensagem(id, chave).isEmpty()) {
			exigirAberto(a);
			gravou(a, escrita.imagem(a, Autor.LIDER, chave, imagem, RegrasDoSuporte.agora(clock)));
		}
		return cartoes.conversa(a, depois);
	}

	private MensagemDoSuporte texto(Atendimento a, UUID chave, String texto) {
		return escrita.texto(a, Autor.LIDER, chave, texto, RegrasDoSuporte.agora(clock));
	}

	/** O líder escreveu. Se quem atendia já foi embora, a conversa volta para o começo da fila em vez de esperar por alguém que não está. */
	private void gravou(Atendimento a, MensagemDoSuporte m) {
		List<MensagemDoSuporte> novas = new ArrayList<>(List.of(m));
		a.escreveuOLider(m.criadaEm());
		if (a.emAtendimento() && !equipe.daId(a.atendenteId).map(SuporteDoLider::presente).orElse(false)) {
			novas.add(escrita.paraAFila(a, Autor.SISTEMA, "o líder escreveu e quem atendia não estava", m.criadaEm()));
		}
		a.lidaPeloLider = a.ultimaSeq;
		escrita.concluir(a, novas);
	}

	private static boolean presente(EquipeDoSuporte.Atendente a) {
		return a.ativo() && a.atende() && a.presenca() != Presenca.FORA;
	}

	@Transactional
	public Estado ler(Pessoa p, long id, Long ate) {
		Atendimento visto = banco.daConta(p.contaId(), id).orElseThrow(ErrosDoSuporte::naoEncontrado);
		long alvo = ate == null ? 0 : ate;
		if (Math.min(alvo, visto.ultimaSeq) <= visto.lidaPeloLider) {
			return cartoes.estado(visto);
		}
		Atendimento a = meu(p.contaId(), id);
		if (a.leuOLider(alvo)) {
			escrita.concluir(a, List.of());
		}
		return cartoes.estado(a);
	}

	/**
	 * A tela do Suporte está aberta: um recado deixado com a equipe fechada passa a valer como quem espera ao vivo. Devolve o atendimento
	 * aberto, se houver.
	 */
	@Transactional
	public Optional<Atendimento> naTela(long conta) {
		Atendimento visto = banco.aberto(conta).orElse(null);
		if (visto == null || !visto.naFila() || !visto.recado || !ajustes.horario().aberto(clock.instant())) {
			return Optional.ofNullable(visto);
		}
		Atendimento a = meu(conta, visto.id);
		if (a.naFila() && a.recado) {
			a.chegouParaEsperar();
			banco.salvar(a);
			prometer(a);
			escrita.concluir(a, List.of());
		}
		return Optional.of(a);
	}

	// ------------------------------------------------------------------ terminar, continuar e avaliar

	/** A resposta ao "Resolveu?". Já respondida em outro aparelho, ou com a conversa adiante: só devolve como está. */
	@Transactional
	public Conversa resolveu(Pessoa p, long id, boolean sim, long depois) {
		ritmo.mexer(p.contaId());
		Atendimento a = meu(p.contaId(), id);
		if (a.emAtendimento() && a.perguntouEm != null) {
			if (sim) {
				terminar(a, Fim.RESOLVIDO);
			}
			else {
				Instant agora = RegrasDoSuporte.agora(clock);
				registro.anotar(a, "RESPONDEU", Quem.LIDER, null, "ainda precisa de ajuda", agora);
				gravou(a, escrita.aviso(a, Aviso.AINDA_NAO, Autor.LIDER, null, agora));
			}
		}
		return cartoes.conversa(a, depois);
	}

	/** O líder encerra. Antes de alguém assumir, ele só saiu da fila. */
	@Transactional
	public Conversa encerrar(Pessoa p, long id, Boolean resolveu, long depois) {
		ritmo.mexer(p.contaId());
		Atendimento a = meu(p.contaId(), id);
		if (!a.encerrado()) {
			terminar(a, a.assumidoEm == null ? Fim.DESISTENCIA : Boolean.TRUE.equals(resolveu) ? Fim.RESOLVIDO : Fim.NAO_RESOLVIDO);
		}
		return cartoes.conversa(a, depois);
	}

	private void terminar(Atendimento a, Fim como) {
		Instant agora = RegrasDoSuporte.agora(clock);
		MensagemDoSuporte m = escrita.aviso(a, Aviso.valueOf(como.name()), Autor.LIDER, null, agora);
		a.encerrar(como, Quem.LIDER, null, agora);
		a.lidaPeloLider = a.ultimaSeq;
		registro.anotar(a, "ENCERROU", Quem.LIDER, null, FrasesDoSuporte.fimNoRegistro(como), agora);
		escrita.concluir(a, List.of(m));
	}

	/** "Continuar a conversa": o mesmo atendimento volta, com tudo o que já foi dito. */
	@Transactional
	public Conversa reabrir(Pessoa p, long id, long depois) {
		ritmo.mexer(p.contaId());
		banco.umaAberturaPorVez(p.contaId());
		Atendimento a = meu(p.contaId(), id);
		if (!a.encerrado()) {
			return cartoes.conversa(a, depois);
		}
		ligado();
		Instant agora = RegrasDoSuporte.agora(clock);
		if (!a.podeReabrir(agora)) {
			throw ErrosDoSuporte.conflito("Este atendimento encerrou há mais de 7 dias. Abra um novo, e a equipe vê o que já conversamos.");
		}
		if (banco.aberto(p.contaId()).isPresent()) {
			throw ErrosDoSuporte.conflito("Você já tem um atendimento aberto. Continue por ele.");
		}
		a.reabrir(!ajustes.horario().aberto(agora), agora);
		banco.salvar(a);
		registro.anotar(a, "REABRIU", Quem.LIDER, null, prometer(a), agora);
		MensagemDoSuporte m = escrita.aviso(a, Aviso.REABRIU, Autor.LIDER, null, agora);
		a.lidaPeloLider = a.ultimaSeq;
		escrita.concluir(a, List.of(m));
		return cartoes.conversa(a, depois);
	}

	/** A nota, o "resolveu?" e o comentário entram um de cada vez: o que não veio fica como estava. */
	@Transactional
	public Estado avaliar(Pessoa p, long id, Avaliar pedido) {
		ritmo.mexer(p.contaId());
		Atendimento a = meu(p.contaId(), id);
		Instant agora = RegrasDoSuporte.agora(clock);
		if (!a.encerrado() || !a.atendidoDestaVez()) {
			throw ErrosDoSuporte.conflito("Você avalia quando o atendimento terminar.");
		}
		if (!a.podeReabrir(agora)) {
			throw ErrosDoSuporte.conflito("O prazo para avaliar este atendimento terminou.");
		}
		Integer nota = pedido.nota();
		if (nota != null && (nota < 0 || nota > 10)) {
			throw ErrosDoSuporte.invalido("Escolha uma nota de 0 a 10.", "nota");
		}
		String resolveu = resolveu(pedido.resolveu());
		String comentario = Conferir.opcional(pedido.comentario(), "comentario", RegrasDoSuporte.COMENTARIO);
		if (nota == null && resolveu == null && comentario == null) {
			return cartoes.estado(a);
		}
		boolean primeira = banco.avaliacaoDoFim(id, a.reaberturas).isEmpty();
		if (primeira && nota == null && resolveu == null) {
			throw ErrosDoSuporte.invalido("Escolha uma nota de 0 a 10.", "nota");
		}
		if (primeira && resolveu == null) {
			resolveu = a.disseQueResolveu();
		}
		byte[] cifrado = comentario == null ? null : cifra.fechar(comentario, MensagemDoSuporte.contextoDaAvaliacao(id, a.reaberturas));
		banco.avaliar(id, a.reaberturas, a.quemAtendeu(), nota, resolveu, cifrado, agora);
		registro.anotar(a, "AVALIOU", Quem.LIDER, null, dito(nota, resolveu, comentario), agora);
		a.leuOLider(a.ultimaSeq);
		escrita.concluir(a, List.of());
		return cartoes.estado(a);
	}

	private static String resolveu(String pedido) {
		return switch (pedido == null ? "" : pedido) {
			case "" -> null;
			case "sim" -> "SIM";
			case "em-parte" -> "EM_PARTE";
			case "nao" -> "NAO";
			default -> throw ErrosDoSuporte.invalido("Conte se o problema foi resolvido.", "resolveu");
		};
	}

	private static String dito(Integer nota, String resolveu, String comentario) {
		List<String> partes = new ArrayList<>();
		if (nota != null) {
			partes.add("nota " + nota);
		}
		if (resolveu != null) {
			partes.add("resolveu: " + CartoesDoSuporte.resolveu(resolveu).replace('-', ' ').replace("nao", "não"));
		}
		if (comentario != null) {
			partes.add("escreveu um comentário");
		}
		return String.join("; ", partes);
	}

	/** Falso: a imagem não é de um atendimento desta conta, ou já foi apagada. */
	@Transactional(readOnly = true)
	public boolean temImagem(Pessoa p, long id, String chave) {
		return banco.daConta(p.contaId(), id).isPresent() && banco.temImagem(id, chave);
	}

	// ------------------------------------------------------------------ apoio

	/** O atendimento travado, se for desta conta. */
	private Atendimento meu(long conta, long id) {
		return banco.travar(id).filter(a -> a.contaId != null && a.contaId == conta).orElseThrow(ErrosDoSuporte::naoEncontrado);
	}

	private static void exigirAberto(Atendimento a) {
		if (a.encerrado()) {
			throw ErrosDoSuporte.conflito("Este atendimento já encerrou. Para escrever, use Continuar a conversa.");
		}
	}

	private void ligado() {
		if (!ajustes.geral().ligado()) {
			throw ErrosDoSuporte.foraDoAr();
		}
	}

}
