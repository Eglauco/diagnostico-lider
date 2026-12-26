package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Presenca;
import br.com.diagnosticolider.suporte.EscritaDoSuporte.Autor;
import br.com.diagnosticolider.temporeal.OuvinteDaMesa;
import br.com.diagnosticolider.temporeal.TempoRealDaMesa;
import tools.jackson.databind.JsonNode;

/**
 * Quem da equipe está atendendo agora. A pessoa liga e desliga na tela; quem fecha o navegador ou perde a internet sai sozinho pouco
 * depois, e o líder que esperava uma resposta dela volta para o começo da fila em vez de ficar preso.
 */
@Component
class PresencaDaEquipe implements OuvinteDaMesa {

	private static final Logger log = LoggerFactory.getLogger(PresencaDaEquipe.class);

	/** Trocar de página, ou uma internet que piscou, não tira ninguém. */
	static final Duration CAIU = Duration.ofSeconds(75);

	/** Com o painel aberto e sem mexer nele: a pessoa saiu da mesa. */
	static final Duration PARADO = Duration.ofMinutes(60);

	/** Longe do painel por este tempo, com o líder esperando também há este tempo: a conversa volta para a fila, e outra pessoa pode assumir. */
	static final Duration LONGE = Duration.ofMinutes(10);

	/** Desde quando cada um está sem nenhuma linha. Quem estava disponível antes de o servidor subir conta a partir da subida. */
	private final Map<Long, Instant> semLinha = new ConcurrentHashMap<>();

	private final Map<Long, Instant> mexeu = new ConcurrentHashMap<>();

	private final Instant subiu;

	private final TempoRealDaMesa linhas;

	private final EquipeDoSuporte equipe;

	private final BancoDoSuporte banco;

	private final EscritaDoSuporte escrita;

	private final EventosDoSuporte eventos;

	private final TransactionTemplate transacao;

	private final Clock clock;

	PresencaDaEquipe(TempoRealDaMesa linhas, EquipeDoSuporte equipe, BancoDoSuporte banco, EscritaDoSuporte escrita, EventosDoSuporte eventos,
			PlatformTransactionManager transacoes, Clock clock) {
		this.linhas = linhas;
		this.equipe = equipe;
		this.banco = banco;
		this.escrita = escrita;
		this.eventos = eventos;
		this.transacao = new TransactionTemplate(transacoes);
		this.clock = clock;
		this.subiu = clock.instant();
	}

	// ------------------------------------------------------------------ o que a pessoa escolhe

	/** "disponivel", "pausa" ou "fora". Quem ainda não atendia passa a atender. */
	void situar(long usuario, String situacao) {
		Presenca nova = switch (situacao == null ? "" : situacao) {
			case "disponivel" -> Presenca.DISPONIVEL;
			case "pausa" -> Presenca.PAUSA;
			case "fora" -> Presenca.FORA;
			default -> throw ErrosDoSuporte.invalido("Escolha entre disponível, em pausa e fora.", "situacao");
		};
		mexeu.put(usuario, clock.instant());
		if (!linhas.conectada(usuario)) {
			// A tela abre a linha logo depois do clique: até lá, a pessoa tem o mesmo prazo de quem perdeu a internet.
			semLinha.put(usuario, clock.instant());
		}
		boolean mudou = Boolean.TRUE.equals(transacao.execute(s -> {
			equipe.garantir(usuario);
			if (nova != Presenca.FORA) {
				equipe.passaAAtender(usuario);
			}
			return equipe.mudar(usuario, nova, Quem.EQUIPE, null);
		}));
		if (nova == Presenca.FORA) {
			mexeu.remove(usuario);
		}
		if (mudou && nova == Presenca.FORA) {
			soltar(usuario, clock.instant(), "saiu do atendimento");
		}
		eventos.mesa();
	}

	// ------------------------------------------------------------------ o que a linha conta

	/** Uma linha que cai e volta sozinha não quer dizer que a pessoa voltou à mesa: a conta de quem está parado não recomeça. */
	@Override
	public void entrou(long usuario) {
		semLinha.remove(usuario);
		mexeu.putIfAbsent(usuario, clock.instant());
	}

	@Override
	public void saiu(long usuario) {
		semLinha.put(usuario, clock.instant());
	}

	@Override
	public void ouviu(long usuario, String tipo, JsonNode corpo) {
		switch (tipo) {
			case "ativo" -> mexeu.put(usuario, clock.instant());
			case "digitando" -> {
				mexeu.put(usuario, clock.instant());
				banco.daId(corpo.path("a").asLong(0))
					.filter(a -> a.com(usuario) && a.contaId != null)
					.ifPresent(a -> eventos.digitandoParaOLider(a.contaId, a.id));
			}
			default -> {
				// Um painel mais novo que o servidor: o que ele não conhece não derruba a linha.
			}
		}
	}

	/** O painel leu a mesa. Onde a linha não abre (uma rede que a bloqueia), é isto que mostra que ele continua aberto, e não que a pessoa saiu. */
	void leuAMesa(long usuario, boolean mexendo) {
		if (mexendo) {
			mexeu.put(usuario, clock.instant());
		}
		if (!linhas.conectada(usuario)) {
			semLinha.put(usuario, clock.instant());
		}
	}

	// ------------------------------------------------------------------ de tempos em tempos

	/** Tira quem caiu, põe em pausa quem parou de mexer e não deixa o líder esperando por quem saiu da mesa. */
	void conferir() {
		Instant agora = clock.instant();
		for (Atendente a : equipe.usuarios()) {
			if (a.presenca() == Presenca.FORA) {
				continue;
			}
			if (!a.ativo() || !a.atende()) {
				sair(a.id(), a.ativo() ? "deixou de atender" : "usuário desativado");
			}
			else if (!linhas.conectada(a.id()) && semLinha.getOrDefault(a.id(), subiu).plus(CAIU).isBefore(agora)) {
				sair(a.id(), "fechou o painel ou ficou sem internet");
			}
			else {
				semMexer(a, mexeu.getOrDefault(a.id(), subiu), agora);
			}
		}
	}

	private void semMexer(Atendente a, Instant desde, Instant agora) {
		if (desde.plus(LONGE).isBefore(agora)) {
			soltar(a.id(), agora.minus(LONGE), "quem atendia ficou 10 minutos longe do painel");
		}
		if (a.presenca() == Presenca.DISPONIVEL && desde.plus(PARADO).isBefore(agora)
				&& Boolean.TRUE.equals(transacao.execute(s -> equipe.mudar(a.id(), Presenca.PAUSA, Quem.SISTEMA, "uma hora sem mexer no painel")))) {
			eventos.mesa();
		}
	}

	private void sair(long usuario, String porque) {
		if (Boolean.TRUE.equals(transacao.execute(s -> equipe.mudar(usuario, Presenca.FORA, Quem.SISTEMA, porque)))) {
			mexeu.remove(usuario);
			soltar(usuario, clock.instant(), porque);
			eventos.mesa();
		}
	}

	/**
	 * Quem esperava uma resposta desta pessoa (pelo menos desde esta hora) volta para o começo da fila. As conversas em que a vez é do líder
	 * ficam com ela: se ele escrever e ela não tiver voltado, a conversa entra na fila aí.
	 */
	private void soltar(long usuario, Instant ate, String porque) {
		for (Long id : banco.esperandoPor(usuario)) {
			try {
				transacao.executeWithoutResult(s -> banco.travar(id).filter(a -> espera(a, usuario, ate)).ifPresent(a -> {
					Instant agora = RegrasDoSuporte.agora(clock);
					escrita.concluir(a, List.of(escrita.paraAFila(a, Autor.SISTEMA, porque, agora)));
				}));
			}
			catch (RuntimeException e) {
				log.warn("O atendimento {} não voltou para a fila", id, e);
			}
		}
	}

	private static boolean espera(Atendimento a, long usuario, Instant ate) {
		return a.com(usuario) && a.esperandoDesde != null && !a.esperandoDesde.isAfter(ate);
	}

}
