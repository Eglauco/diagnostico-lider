package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.Conteudo;
import br.com.diagnosticolider.portal.ServicoDePush.Envio;
import br.com.diagnosticolider.portal.ServicoDePush.Resposta;
import br.com.diagnosticolider.portal.ServicoDePush.Resultado;

/**
 * O push do app Liderança Adulta, do sino ao aparelho, em quatro passos que rodam sozinhos ({@link AgendadorDoPush}):
 * <ol>
 * <li>{@link #sincronizarQuemEstaFora}: cria no sino o que só nasceria quando a pessoa abrisse o app (a estreia com lembrete
 * e o certificado);</li>
 * <li>{@link #colher}: decide o que toca cada aparelho ({@link RegrasDoPush});</li>
 * <li>{@link #enviar}: manda em lotes, conferindo de novo se o aviso não foi lido e se o aparelho ainda é da pessoa;</li>
 * <li>{@link #conferirRecibos}: uns 15 minutos depois, vê se a Apple ou o Google aceitou e desliga quem saiu.</li>
 * </ol>
 */
@Service
class PushDoPortal {

	private static final Logger log = LoggerFactory.getLogger(PushDoPortal.class);

	static final int LOTE_DE_CANDIDATOS = 500;

	/** Por quanto tempo uma mensagem reservada fica com quem a pegou. */
	static final Duration RESERVA = Duration.ofMinutes(5);

	/** Uma rodada para quando passa deste tempo; o resto fica para a próxima. */
	static final Duration TEMPO_DA_RODADA = Duration.ofMinutes(3);

	static final Duration RECIBO_DEPOIS = Duration.ofMinutes(15);

	static final Duration RECIBO_VALE = Duration.ofHours(24);

	private static final Duration ENTRE_TESTES = Duration.ofSeconds(20);

	private static final Pattern SLUG = Pattern.compile("[a-z0-9-]{1,120}");

	private final FilaDoPush fila;

	private final ServicoDePush servico;

	private final AvisosDoPortal avisos;

	private final PortalService portal;

	private final ContaPortalRepository contas;

	private final RetratoDoLider retratos;

	private final PushProperties propriedades;

	private final Clock clock;

	private final ConcurrentHashMap<Long, Instant> testes = new ConcurrentHashMap<>();

	PushDoPortal(FilaDoPush fila, ServicoDePush servico, AvisosDoPortal avisos, PortalService portal, ContaPortalRepository contas,
			RetratoDoLider retratos, PushProperties propriedades, Clock clock) {
		this.fila = fila;
		this.servico = servico;
		this.avisos = avisos;
		this.portal = portal;
		this.contas = contas;
		this.retratos = retratos;
		this.propriedades = propriedades;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o aparelho

	/** Liga este aparelho (o app chama ao abrir e quando o sistema troca o token). */
	void ligar(PortalService.Pessoa pessoa, long acessoId, String token, String plataforma, String fuso, String versao) {
		conferir(token);
		if (!"ios".equals(plataforma) && !"android".equals(plataforma)) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_CONTENT, "Este aparelho não recebe notificações.");
		}
		String versaoCurta = versao == null || versao.isBlank() ? null : versao.strip().substring(0, Math.min(20, versao.strip().length()));
		fila.ligar(pessoa.contaId(), acessoId, token, plataforma, RegrasDoPush.fuso(fuso).getId(), versaoCurta, clock.instant());
	}

	void desligar(PortalService.Pessoa pessoa, String token) {
		conferir(token);
		fila.desligar(pessoa.contaId(), token, clock.instant());
	}

	/**
	 * Manda na hora uma notificação de teste para este aparelho (o "Enviar um teste" de Avisos no celular). Devolve se ela
	 * saiu de verdade (em desenvolvimento, só aparece no console).
	 */
	boolean testar(PortalService.Pessoa pessoa, String token) {
		conferir(token);
		Instant agora = clock.instant();
		testes.values().removeIf(t -> t.plus(ENTRE_TESTES).isBefore(agora));
		if (testes.putIfAbsent(pessoa.contaId(), agora) != null) {
			throw RegraNegocioException.comStatus(HttpStatus.TOO_MANY_REQUESTS,
					"Você acabou de pedir um teste. Espere alguns segundos e tente de novo.");
		}
		var mensagem = new RegrasDoPush.Mensagem(AssuntoDoPush.ESTUDOS.canal(), "Funcionou!",
				"É assim que os avisos chegam no seu celular.", "/portal-lider/avisos", false);
		Resposta resposta = servico
			.enviar(List.of(new Envio(token, mensagem, null, avisos.novosDaConta(pessoa.contaId()), "teste")))
			.getFirst();
		if (resposta.resultado() != Resultado.ACEITO) {
			log.warn("O teste de push da conta {} não saiu: {}", pessoa.contaId(), resposta.erro());
			throw RegraNegocioException.comStatus(HttpStatus.BAD_GATEWAY,
					"O teste não saiu agora. Espere um pouco e tente de novo.");
		}
		return servico.deVerdade();
	}

	private static void conferir(String token) {
		if (!RegrasDoPush.tokenValido(token)) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_CONTENT, "O endereço deste aparelho não é válido.");
		}
	}

	// ------------------------------------------------------------------ 1. o que nasce com o app fechado

	/**
	 * O sino se atualiza quando a pessoa abre o portal; aqui, quem tem o push ligado ganha os avisos que não podem esperar:
	 * a estreia que ela pediu para lembrar e o certificado do que ela acabou de concluir (de e ate: quem estudou neste
	 * intervalo).
	 */
	void sincronizarQuemEstaFora(Instant de, Instant ate) {
		Set<Long> quem = new LinkedHashSet<>(fila.estudaramEntre(de, ate));
		Instant recente = clock.instant().minus(RegrasDoPush.VALE_POR);
		retratos.catalogo().forEach((slug, c) -> {
			if (c.estado() == Conteudo.Estado.PUBLICADO && c.publicadoEm() != null && c.publicadoEm().isAfter(recente)
					&& SLUG.matcher(slug).matches()) {
				quem.addAll(fila.esperandoEstreia(slug));
			}
		});
		for (Long conta : quem) {
			try {
				contas.findById(conta).filter(ContaPortal::isAtiva).ifPresent(c -> avisos.sincronizar(portal.pessoaDaConta(c), true));
			}
			catch (RuntimeException e) {
				log.warn("Push: não deu para atualizar o sino da conta {}", conta, e);
			}
		}
	}

	// ------------------------------------------------------------------ 2. do sino para a fila

	void colher() {
		Instant agora = clock.instant();
		List<String> acordados = fila.fusos().stream().filter(f -> acordado(f, agora)).toList();
		if (acordados.isEmpty()) {
			return;
		}
		Instant inicioDoDia = agora.atZone(Datas.FUSO).toLocalDate().atStartOfDay(Datas.FUSO).toInstant();
		// Cada candidato sai com uma decisão guardada, então a consulta seguinte traz os próximos; o limite é só um freio.
		for (int i = 0; i < 40; i++) {
			List<RegrasDoPush.Candidato> candidatos = fila.candidatos(acordados, agora, LOTE_DE_CANDIDATOS);
			Map<Long, List<RegrasDoPush.Candidato>> porAparelho = new LinkedHashMap<>();
			candidatos.forEach(c -> porAparelho.computeIfAbsent(c.aparelhoId(), a -> new ArrayList<>()).add(c));
			Map<Long, Integer> conversas = fila.conversasDesde(porAparelho.keySet(), inicioDoDia);
			porAparelho.forEach((aparelho, lista) -> fila
				.guardar(RegrasDoPush.decidir(lista, conversas.getOrDefault(aparelho, 0)), agora));
			if (candidatos.size() < LOTE_DE_CANDIDATOS) {
				return;
			}
		}
	}

	// ------------------------------------------------------------------ 3. o envio

	void enviar() {
		Instant fim = clock.instant().plus(TEMPO_DA_RODADA);
		int aceitos = 0;
		int comProblema = 0;
		while (clock.instant().isBefore(fim)) {
			Instant agora = clock.instant();
			List<FilaDoPush.Pendente> lote = fila.reservar(agora, agora.plus(RESERVA), ServicoDePush.MENSAGENS);
			if (lote.isEmpty()) {
				break;
			}
			List<FilaDoPush.Pendente> saem = lote.stream().filter(p -> aindaSai(p, agora)).toList();
			Map<Long, Integer> numeros = new HashMap<>();
			List<Resposta> respostas = servico.enviar(saem.stream()
				.map(p -> new Envio(p.token(), p.mensagem(), p.mensagem().resumo() ? null : p.avisoId(),
						numeros.computeIfAbsent(p.contaId(), avisos::novosDaConta),
						p.mensagem().resumo() ? "resumo" : "aviso-" + p.avisoId()))
				.toList());
			int fora = 0;
			for (int i = 0; i < saem.size(); i++) {
				Resposta r = respostas.get(i);
				anotar(saem.get(i), r);
				aceitos += r.resultado() == Resultado.ACEITO ? 1 : 0;
				comProblema += r.resultado() == Resultado.ACEITO ? 0 : 1;
				fora += r.resultado() == Resultado.TENTAR_DE_NOVO ? 1 : 0;
			}
			if (!saem.isEmpty() && fora == saem.size()) {
				// O serviço está fora: insistir com os próximos lotes só gastaria as tentativas deles.
				break;
			}
		}
		if (aceitos + comProblema > 0) {
			log.info("Push: {} enviados, {} com problema", aceitos, comProblema);
		}
	}

	/** Entre a decisão e o envio a pessoa pode ter lido, saído da conta ou ido dormir. */
	private boolean aindaSai(FilaDoPush.Pendente p, Instant agora) {
		if (!p.vale()) {
			fila.dispensar(p.id(), "o aparelho não recebe mais", agora);
			return false;
		}
		if (p.lido()) {
			fila.dispensar(p.id(), "já foi lido", agora);
			return false;
		}
		if (p.criadoEm().plus(RegrasDoPush.VALE_POR).isBefore(agora)) {
			fila.falhou(p.id(), "passou da hora", agora);
			return false;
		}
		if (!acordado(p.fuso(), agora)) {
			fila.voltar(p.id(), RegrasDoPush.proximaManha(RegrasDoPush.fuso(p.fuso()), agora), "espera a manhã", false);
			return false;
		}
		return true;
	}

	private void anotar(FilaDoPush.Pendente p, Resposta r) {
		Instant agora = clock.instant();
		switch (r.resultado()) {
			case ACEITO -> fila.enviado(p.id(), r.ticket(), agora);
			case APARELHO_SAIU -> {
				fila.falhou(p.id(), r.erro(), agora);
				fila.saiu(p.aparelhoId(), agora, agora);
			}
			case RECUSADO -> fila.falhou(p.id(), r.erro(), agora);
			case TENTAR_DE_NOVO -> tentarDeNovo(p.id(), p.tentativas(), r.erro(), agora);
		}
	}

	private void tentarDeNovo(long id, int tentativas, String erro, Instant agora) {
		if (tentativas >= RegrasDoPush.TENTATIVAS) {
			fila.falhou(id, "desistiu depois de " + tentativas + " tentativas: " + erro, agora);
			return;
		}
		// Um pouco de acaso: as mensagens que falharam juntas não voltam todas no mesmo segundo.
		long espera = (long) (RegrasDoPush.espera(tentativas).toMillis() * (1 + ThreadLocalRandom.current().nextDouble(0.25)));
		fila.voltar(id, agora.plusMillis(espera), erro, true);
	}

	// ------------------------------------------------------------------ 4. os recibos

	void conferirRecibos() {
		Instant agora = clock.instant();
		long depois = 0;
		int falhas = 0;
		while (true) {
			List<FilaDoPush.SemRecibo> pagina = fila.semRecibo(agora.minus(RECIBO_DEPOIS), depois, ServicoDePush.RECIBOS);
			if (pagina.isEmpty()) {
				break;
			}
			Map<String, Resposta> recibos = servico.recibos(pagina.stream().map(FilaDoPush.SemRecibo::ticket).toList());
			for (FilaDoPush.SemRecibo e : pagina) {
				Resposta r = recibos.get(e.ticket());
				if (r == null) {
					if (e.enviadoEm().plus(RECIBO_VALE).isBefore(agora)) {
						fila.semResposta(e.id(), agora);
					}
					continue;
				}
				falhas += r.resultado() == Resultado.ACEITO ? 0 : 1;
				switch (r.resultado()) {
					case ACEITO -> fila.entregue(e.id(), agora);
					case APARELHO_SAIU -> {
						fila.falhou(e.id(), r.erro(), agora);
						fila.saiu(e.aparelhoId(), e.enviadoEm(), agora);
					}
					case RECUSADO -> fila.falhou(e.id(), r.erro(), agora);
					case TENTAR_DE_NOVO -> tentarDeNovo(e.id(), e.tentativas(), r.erro(), agora);
				}
			}
			depois = pagina.getLast().id();
			if (pagina.size() < ServicoDePush.RECIBOS) {
				break;
			}
		}
		if (falhas > 0) {
			log.info("Push: {} recibos com problema", falhas);
		}
	}

	/** As decisões de mais de 30 dias e os aparelhos que saíram há mais de 90. */
	int faxina() {
		Instant agora = clock.instant();
		return fila.faxina(agora.minus(Duration.ofDays(30)), agora.minus(Duration.ofDays(90)));
	}

	private boolean acordado(String fuso, Instant agora) {
		ZoneId zona = RegrasDoPush.fuso(fuso);
		return !propriedades.silencio() || RegrasDoPush.acordado(zona, agora);
	}

}
