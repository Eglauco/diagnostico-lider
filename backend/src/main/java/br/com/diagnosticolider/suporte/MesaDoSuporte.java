package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.LongFunction;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.mensagens.CifraDasMensagens;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Presenca;
import br.com.diagnosticolider.suporte.EscritaDoSuporte.Autor;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Imagem;
import br.com.diagnosticolider.suporte.SuporteDtos.Anotar;
import br.com.diagnosticolider.suporte.SuporteDtos.EncerrarNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.EscreverNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Transferir;

/**
 * O que a equipe faz num atendimento: assumir, responder, anotar, passar, perguntar se resolveu e encerrar. Uma conversa tem uma pessoa só
 * por vez, e só ela escreve para o líder: quem clica primeiro fica com ela.
 */
@Service
class MesaDoSuporte {

	private final BancoDoSuporte banco;

	private final EscritaDoSuporte escrita;

	private final RegistroDoSuporte registro;

	private final EquipeDoSuporte equipe;

	private final EventosDoSuporte eventos;

	private final FilaDoSuporte fila;

	private final AjustesDoSuporte ajustes;

	private final AssuntosDoSuporte assuntos;

	private final CifraDasMensagens cifra;

	private final Clock clock;

	MesaDoSuporte(BancoDoSuporte banco, EscritaDoSuporte escrita, RegistroDoSuporte registro, EquipeDoSuporte equipe, EventosDoSuporte eventos,
			FilaDoSuporte fila, AjustesDoSuporte ajustes, AssuntosDoSuporte assuntos, CifraDasMensagens cifra, Clock clock) {
		this.banco = banco;
		this.escrita = escrita;
		this.registro = registro;
		this.equipe = equipe;
		this.eventos = eventos;
		this.fila = fila;
		this.ajustes = ajustes;
		this.assuntos = assuntos;
		this.cifra = cifra;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ assumir

	/** "Atender o próximo": o primeiro da fila em que ninguém estiver mexendo neste instante. Vazio: não há nenhum livre. */
	@Transactional
	public Optional<Long> proximo(long eu) {
		return primeiro(eu, banco::travarSeLivre);
	}

	/** O mesmo, esperando a vez: o único da fila pode estar escrevendo agora, e isso não é uma fila vazia. Vazio: não há ninguém esperando. */
	@Transactional
	public Optional<Long> proximoEsperandoAVez(long eu) {
		return primeiro(eu, banco::travar);
	}

	private Optional<Long> primeiro(long eu, LongFunction<Optional<Atendimento>> trava) {
		Atendente quem = equipe.garantir(eu);
		for (Atendimento visto : fila.agora().fila()) {
			Atendimento a = trava.apply(visto.id).filter(Atendimento::naFila).orElse(null);
			if (a != null) {
				assume(a, quem);
				return Optional.of(a.id);
			}
		}
		return Optional.empty();
	}

	/** tomar: no lugar de quem está com a conversa (que caiu, saiu para o almoço). */
	@Transactional
	public void assumir(long eu, long id, boolean tomar) {
		Atendente quem = equipe.garantir(eu);
		Atendimento a = travado(id);
		if (a.com(eu)) {
			return;
		}
		if (a.encerrado()) {
			throw ErrosDoSuporte.conflito("Este atendimento já encerrou.");
		}
		if (a.naFila()) {
			assume(a, quem);
			return;
		}
		if (!tomar) {
			throw ErrosDoSuporte.conflito(nome(a.atendenteId) + " já assumiu esta conversa.");
		}
		passar(a, quem, quem, null);
		aqui(quem, Presenca.DISPONIVEL, true);
	}

	private void assume(Atendimento a, Atendente quem) {
		Instant agora = RegrasDoSuporte.agora(clock);
		boolean primeira = a.assumidoEm == null;
		boolean eraMinha = Objects.equals(a.preferidoId, quem.id());
		Autor autor = Autor.equipe(quem);
		a.assumir(quem.id(), ajustes.horario().espera(a.abertoEm, agora), agora);
		registro.anotar(a, "ASSUMIU", Quem.EQUIPE, quem.id(), primeira ? "esperou " + ContaDaEspera.tempo(a.espera) : null, agora);
		List<MensagemDoSuporte> novas = new ArrayList<>();
		novas.add(escrita.aviso(a, primeira ? Aviso.ENTROU : eraMinha ? Aviso.CONTINUOU : Aviso.TROCOU, autor, quem.nome(), agora));
		if (a.primeiraRespostaEm == null && !eraMinha && quem.saudacao() != null) {
			// A saudação não conta como a primeira resposta: quem espera ainda não teve ajuda nenhuma. E ninguém se apresenta duas vezes.
			novas.add(escrita.texto(a, autor, UUID.randomUUID(), preencher(quem.saudacao(), a, quem), agora));
		}
		escrita.concluir(a, novas);
		aqui(quem, Presenca.DISPONIVEL, true);
	}

	/**
	 * Quem assume ou escreve está aqui, mesmo que tenha esquecido de ligar. assumiu: passa a ser de quem atende. Só escrever não basta: quem
	 * saiu do Suporte ainda pode terminar a conversa que tinha.
	 */
	private void aqui(Atendente quem, Presenca ate, boolean assumiu) {
		if (assumiu) {
			equipe.passaAAtender(quem.id());
		}
		if (quem.presenca() == Presenca.FORA && (assumiu || quem.atende())) {
			equipe.mudar(quem.id(), ate, Quem.EQUIPE, "voltou a uma conversa");
			eventos.mesa();
		}
	}

	/** {nome}: o primeiro nome do líder; {atendente}: o de quem atende; {protocolo}. As respostas prontas usam as mesmas (na tela do painel). */
	static String preencher(String modelo, Atendimento a, Atendente quem) {
		String nome = a.nome == null ? "" : EquipeDoSuporte.primeiroNome(a.nome);
		String texto = nome.isEmpty() ? modelo.replace(", {nome}", "").replace("{nome}", "") : modelo.replace("{nome}", nome);
		return texto.replace("{atendente}", quem.nome()).replace("{protocolo}", a.protocolo()).strip();
	}

	// ------------------------------------------------------------------ responder

	@Transactional
	public void escrever(long eu, long id, EscreverNaMesa pedido) {
		UUID chave = Conferir.chave(pedido.chave());
		String texto = Conferir.texto(pedido.texto(), "texto", RegrasDoSuporte.TEXTO, "Escreva a mensagem.");
		Atendimento a = travado(id);
		if (banco.daChaveDaMensagem(id, chave).isEmpty()) {
			Atendente quem = dono(a, eu);
			Instant agora = RegrasDoSuporte.agora(clock);
			respondeu(a, quem, escrita.texto(a, Autor.equipe(quem), chave, texto, agora), pedido.lidaAte());
		}
	}

	/** Antes de receber o arquivo: a conversa é mesmo desta pessoa. */
	@Transactional(readOnly = true)
	public void antesDaImagem(long eu, long id) {
		dono(banco.daId(id).orElseThrow(MesaDoSuporte::naoExiste), eu);
	}

	/** A imagem já está na S3. */
	@Transactional
	public void imagem(long eu, long id, String chaveDaTela, Imagem imagem, Long lidaAte) {
		UUID chave = Conferir.chave(chaveDaTela);
		Atendimento a = travado(id);
		if (banco.daChaveDaMensagem(id, chave).isEmpty()) {
			Atendente quem = dono(a, eu);
			Instant agora = RegrasDoSuporte.agora(clock);
			respondeu(a, quem, escrita.imagem(a, Autor.equipe(quem), chave, imagem, agora), lidaAte);
		}
	}

	/** lidaAte: a última mensagem que estava na tela de quem respondeu. O que o líder escreveu depois dela não foi lido, e continua esperando. */
	private void respondeu(Atendimento a, Atendente quem, MensagemDoSuporte m, Long lidaAte) {
		Instant semVer = semVer(a, lidaAte);
		a.escreveuAEquipe(ajustes.horario().espera(a.abertoEm, m.criadaEm()), m.criadaEm());
		if (semVer == null) {
			a.lidaPelaEquipe = a.ultimaSeq;
		}
		else {
			a.leuAEquipe(lidaAte);
			a.aindaEspera(semVer);
		}
		escrita.concluir(a, List.of(m));
		aqui(quem, Presenca.PAUSA, false);
	}

	/** A hora da primeira mensagem do líder que quem atende ainda não tinha na tela (nulo: nenhuma, ou a tela não disse até onde leu). */
	private Instant semVer(Atendimento a, Long lidaAte) {
		if (lidaAte == null || lidaAte >= a.ultimaSeq) {
			return null;
		}
		return banco.mensagens(a.id, lidaAte)
			.stream()
			.filter(m -> m.autor() == Quem.LIDER)
			.map(MensagemDoSuporte::criadaEm)
			.findFirst()
			.orElse(null);
	}

	/** Só a leitura de quem atende vale como "Lida" para o líder. */
	@Transactional
	public void ler(long eu, long id, Long ate) {
		Atendimento a = travado(id);
		if (a.com(eu) && a.leuAEquipe(ate == null ? 0 : ate)) {
			escrita.concluir(a, List.of());
		}
	}

	// ------------------------------------------------------------------ só da equipe

	/** Qualquer pessoa da equipe anota, em qualquer atendimento: o líder nunca vê. */
	@Transactional
	public void anotar(long eu, long id, Anotar pedido) {
		UUID chave = pedido.chave() == null ? UUID.randomUUID() : Conferir.chave(pedido.chave());
		String texto = Conferir.texto(pedido.texto(), "texto", RegrasDoSuporte.NOTA, "Escreva a nota.");
		Atendimento a = travado(id);
		if (banco.temNota(id, chave)) {
			return;
		}
		exigirAConta(a);
		anotar(a, equipe.garantir(eu), chave, texto, RegrasDoSuporte.agora(clock));
		escrita.concluirNaMesa(a);
	}

	private void anotar(Atendimento a, Atendente quem, UUID chave, String texto, Instant agora) {
		long nota = banco.abrirNota(a.id, quem.id(), quem.nome(), chave, agora);
		banco.escreverNota(nota, cifra.fechar(texto, MensagemDoSuporte.contextoDaNota(a.id, nota)));
		registro.anotar(a, "NOTA", Quem.EQUIPE, quem.id(), null, agora);
	}

	@Transactional
	public void assunto(long eu, long id, Long assunto) {
		Atendimento a = travado(id);
		var novo = assuntos.escolhido(assunto).orElseThrow(() -> ErrosDoSuporte.invalido("Escolha um dos assuntos.", "assunto"));
		if (Objects.equals(a.assuntoId, novo.id())) {
			return;
		}
		String antes = a.assunto;
		a.assuntoId = novo.id();
		a.assunto = novo.nome();
		registro.anotar(a, "ASSUNTO", Quem.EQUIPE, eu, (antes == null ? "" : "de " + antes + " ") + "para " + novo.nome(), RegrasDoSuporte.agora(clock));
		escrita.concluirNaMesa(a);
	}

	@Transactional
	public void vista(long eu, long id) {
		Atendimento a = travado(id);
		if (olhou(a, equipe.garantir(eu), RegrasDoSuporte.agora(clock))) {
			escrita.concluirNaMesa(a);
		}
	}

	/** A avaliação deixa de pedir atenção, e o registro diz quem olhou. Falso: outra pessoa já tinha olhado. */
	private boolean olhou(Atendimento a, Atendente quem, Instant agora) {
		boolean primeira = banco.vista(a.id, quem.nomeNoPainel(), agora);
		if (primeira) {
			registro.anotar(a, "VISTA", Quem.EQUIPE, quem.id(), null, agora);
		}
		return primeira;
	}

	// ------------------------------------------------------------------ passar para outra pessoa

	/** A conversa continua com outra pessoa, com o histórico. nota: o que ela precisa saber (o líder não vê). */
	@Transactional
	public void transferir(long eu, long id, Transferir pedido) {
		String nota = Conferir.opcional(pedido.nota(), "nota", RegrasDoSuporte.NOTA);
		Atendente para = equipe.daId(pedido.para() == null ? 0 : pedido.para())
			.filter(p -> p.ativo() && p.atende())
			.orElseThrow(() -> ErrosDoSuporte.invalido("Escolha quem vai continuar a conversa.", "para"));
		if (para.presenca() == Presenca.FORA) {
			throw ErrosDoSuporte.invalido(para.nome() + " não está atendendo agora.", "para");
		}
		Atendimento a = travado(id);
		if (!a.emAtendimento()) {
			throw ErrosDoSuporte.conflito(a.encerrado() ? "Este atendimento já encerrou." : "Esta conversa ainda está na fila. Assuma antes de passar.");
		}
		if (a.com(para.id())) {
			throw ErrosDoSuporte.conflito("A conversa já está com " + para.nome() + ".");
		}
		Atendente quem = equipe.garantir(eu);
		passar(a, para, quem, nota);
		eventos.passaram(para.id(), a.id, quem.nome());
	}

	private void passar(Atendimento a, Atendente para, Atendente quem, String nota) {
		Instant agora = RegrasDoSuporte.agora(clock);
		String de = nome(a.atendenteId);
		a.passarPara(para.id(), agora);
		registro.anotar(a, "PASSOU", Quem.EQUIPE, quem.id(), "de " + de + " para " + para.nome(), agora);
		if (nota != null) {
			anotar(a, quem, UUID.randomUUID(), nota, agora);
		}
		escrita.concluir(a, List.of(escrita.aviso(a, Aviso.TROCOU, Autor.equipe(para), para.nome(), agora)));
	}

	/** Volta para o começo da fila: quem estiver livre continua. */
	@Transactional
	public void devolver(long eu, long id) {
		Atendimento a = travado(id);
		Atendente quem = dono(a, eu);
		escrita.concluir(a, List.of(escrita.paraAFila(a, Autor.equipe(quem), null, RegrasDoSuporte.agora(clock))));
	}

	// ------------------------------------------------------------------ terminar

	/** O líder recebe a pergunta com dois botões. Perguntar de novo antes da resposta não repete. */
	@Transactional
	public void perguntar(long eu, long id) {
		Atendimento a = travado(id);
		Atendente quem = dono(a, eu);
		if (a.perguntouEm != null) {
			return;
		}
		Instant agora = RegrasDoSuporte.agora(clock);
		a.perguntou(agora);
		registro.anotar(a, "PERGUNTOU", Quem.EQUIPE, eu, null, agora);
		escrita.concluir(a, List.of(escrita.aviso(a, Aviso.PERGUNTOU, Autor.equipe(quem), quem.nome(), agora)));
	}

	/** "Avisar e esperar": o líder fica sabendo da hora em que a conversa encerra sem a resposta dele. */
	@Transactional
	public void avisar(long eu, long id) {
		Atendimento a = travado(id);
		Atendente quem = dono(a, eu);
		if (a.encerraEm != null) {
			return;
		}
		Instant agora = RegrasDoSuporte.agora(clock);
		exigirSilencio(a, agora);
		// Cinco minutos cheios a partir do próximo minuto: a tela mostra só a hora e os minutos.
		Instant quando = agora.plus(RegrasDoSuporte.AVISO_DE_FIM).plusSeconds(59).truncatedTo(ChronoUnit.MINUTES);
		a.vaiEncerrar(quando);
		String hora = HorarioDoSuporte.asHoras(quando);
		registro.anotar(a, "AVISOU", Quem.EQUIPE, eu, "encerra " + hora, agora);
		escrita.concluir(a, List.of(escrita.aviso(a, Aviso.VAI_ENCERRAR, Autor.equipe(quem), hora, agora)));
	}

	@Transactional
	public void encerrar(long eu, long id, EncerrarNaMesa pedido) {
		Fim como = switch (pedido.como() == null ? "" : pedido.como()) {
			case "resolvido" -> Fim.RESOLVIDO;
			case "nao-resolvido" -> Fim.NAO_RESOLVIDO;
			case "inatividade" -> Fim.INATIVIDADE;
			default -> throw ErrosDoSuporte.invalido("Conte como o atendimento terminou.", "como");
		};
		String texto = Conferir.opcional(pedido.texto(), "texto", RegrasDoSuporte.TEXTO);
		Atendimento a = travado(id);
		if (a.encerrado()) {
			// O clique foi repetido, ou o líder encerrou primeiro: aí a última mensagem não chegou a ele, e quem escreveu precisa saber.
			if (texto != null && banco.daChaveDaMensagem(id, Conferir.chave(pedido.chave())).isEmpty()) {
				throw ErrosDoSuporte.conflito((a.encerradoPor == Quem.LIDER ? lider(a) + " encerrou antes" : "Este atendimento já tinha encerrado")
						+ ": a sua última mensagem não foi enviada.");
			}
			return;
		}
		Atendente quem = dono(a, eu);
		Instant agora = RegrasDoSuporte.agora(clock);
		if (semVer(a, pedido.lidaAte()) != null) {
			throw ErrosDoSuporte.conflito(lider(a) + " acabou de escrever. Veja a mensagem antes de encerrar.");
		}
		if (como == Fim.INATIVIDADE) {
			exigirSilencio(a, agora);
			if (a.encerraEm != null && a.encerraEm.isAfter(agora)) {
				throw ErrosDoSuporte.conflito(lider(a) + " tem " + HorarioDoSuporte.ateAs(a.encerraEm) + " para responder.");
			}
		}
		List<MensagemDoSuporte> novas = new ArrayList<>();
		if (texto != null) {
			novas.add(escrita.texto(a, Autor.equipe(quem), Conferir.chave(pedido.chave()), texto, agora));
			a.escreveuAEquipe(ajustes.horario().espera(a.abertoEm, agora), agora);
		}
		novas.add(escrita.aviso(a, Aviso.valueOf(como.name()), Autor.equipe(quem), quem.nome(), agora));
		a.encerrar(como, Quem.EQUIPE, eu, agora);
		a.lidaPelaEquipe = a.ultimaSeq;
		registro.anotar(a, "ENCERROU", Quem.EQUIPE, eu, FrasesDoSuporte.fimNoRegistro(como), agora);
		escrita.concluir(a, novas);
	}

	/** Quem excluiu a conta levou o que escreveu: nada de novo sobre essa pessoa entra aqui. */
	private static void exigirAConta(Atendimento a) {
		if (a.contaId == null) {
			throw ErrosDoSuporte.conflito("Esta pessoa excluiu a conta.");
		}
	}

	private void exigirSilencio(Atendimento a, Instant agora) {
		int minutos = ajustes.geral().podeEncerrarEm();
		Duration parado = a.silencio(agora)
			.orElseThrow(() -> ErrosDoSuporte.conflito(a.nome == null ? "A vez de responder é da equipe." : "O líder está esperando a sua resposta."));
		// Quem escreveu com o Suporte fechado responde quando voltar: minutos de silêncio não dizem nada.
		if (a.recadoSemVolta()) {
			throw ErrosDoSuporte.conflito(lider(a) + " deixou um recado e ainda não respondeu. A conversa espera a resposta.");
		}
		if (parado.compareTo(Duration.ofMinutes(minutos)) < 0) {
			throw ErrosDoSuporte.conflito("O líder tem " + (minutos == 1 ? "1 minuto" : minutos + " minutos") + " para responder antes disso.");
		}
	}

	/** Voltar a falar com quem já saiu: a resposta chegou depois, ou o atendimento encerrou por engano. */
	@Transactional
	public void retomar(long eu, long id) {
		Atendente quem = equipe.garantir(eu);
		Atendimento visto = banco.daId(id).orElseThrow(MesaDoSuporte::naoExiste);
		exigirAConta(visto);
		banco.umaAberturaPorVez(visto.contaId);
		Atendimento a = travado(id);
		if (a.com(eu)) {
			return;
		}
		exigirAConta(a);
		if (!a.encerrado()) {
			throw ErrosDoSuporte.conflito("Este atendimento já está aberto.");
		}
		Instant agora = RegrasDoSuporte.agora(clock);
		if (!a.podeReabrir(agora)) {
			throw ErrosDoSuporte.conflito("Este atendimento encerrou há mais de 7 dias.");
		}
		banco.aberto(a.contaId).ifPresent(outro -> {
			throw ErrosDoSuporte.conflito("O líder já tem outro atendimento aberto: " + outro.protocolo() + ".");
		});
		a.retomar(eu, agora);
		// Quem volta a falar já está cuidando da avaliação: ela deixa de pedir atenção.
		olhou(a, quem, agora);
		registro.anotar(a, "REABRIU", Quem.EQUIPE, eu, null, agora);
		escrita.concluir(a, List.of(escrita.aviso(a, Aviso.CONTINUOU, Autor.equipe(quem), quem.nome(), agora)));
		aqui(quem, Presenca.PAUSA, true);
	}

	// ------------------------------------------------------------------ apoio

	private Atendimento travado(long id) {
		return banco.travar(id).orElseThrow(MesaDoSuporte::naoExiste);
	}

	static RuntimeException naoExiste() {
		return ErrosDoSuporte.naoEncontrado("Este atendimento não existe.");
	}

	/** Quem está com a conversa: só ela fala com o líder. */
	private Atendente dono(Atendimento a, long eu) {
		if (a.com(eu)) {
			return equipe.garantir(eu);
		}
		throw ErrosDoSuporte.conflito(a.encerrado() ? "Este atendimento já encerrou."
				: a.naFila() ? "Assuma a conversa para responder." : nome(a.atendenteId) + " está com esta conversa. Assuma para responder.");
	}

	/** O primeiro nome do líder, para as frases que quem atende lê. */
	private static String lider(Atendimento a) {
		return a.nome == null ? "O líder" : EquipeDoSuporte.primeiroNome(a.nome);
	}

	private String nome(Long usuario) {
		return usuario == null ? "Outra pessoa" : equipe.daId(usuario).map(Atendente::nome).orElse("Outra pessoa");
	}

}
