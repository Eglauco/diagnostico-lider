package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import br.com.diagnosticolider.portal.MensagensNoCelular.Origem;
import br.com.diagnosticolider.portal.ServicoDePush.Envio;
import br.com.diagnosticolider.portal.ServicoDePush.Resposta;
import br.com.diagnosticolider.portal.ServicoDePush.Resultado;

/**
 * O push das Mensagens entre líderes e do Suporte: usa os aparelhos e os recibos do push dos avisos, sem passar pelo sino (cada um tem
 * o contador dele). A mensagem espera alguns segundos; se a pessoa abriu a conversa nesse tempo, o celular não toca. O texto é
 * montado na hora de sair e nunca fica guardado nem vai para um log.
 * <p>
 * À noite (21h às 8h, no fuso do aparelho) a mensagem chega sem som, no canal "mensagens-noite" do Android: os canais são criados
 * pelo app em app/src/dominio/push.ts.
 */
@Service
public class PushDasConversas {

	private static final Logger log = LoggerFactory.getLogger(PushDasConversas.class);

	/** Depois de 3 avisos da mesma conversa sem abrir, o próximo espera ({@link Origem#entreSeguidos}). */
	static final int SEGUIDOS = 3;

	/** A mensagem que chegou enquanto o aviso anterior saía. */
	static final Duration ESPERA_DA_SEGUINTE = Duration.ofSeconds(6);

	/** Uma pessoa e uma conversa: o texto é o mesmo em todos os aparelhos dela no mesmo fuso. */
	private record Para(long conta, long conversa, ZoneId fuso) {
	}

	private record Sai(FilaDasConversas.Pendente pendente, MensagensNoCelular.Aviso aviso, RegrasDoPush.Mensagem mensagem) {
	}

	private final FilaDasConversas fila;

	private final FilaDoPush aparelhos;

	private final ServicoDePush servico;

	private final Map<Origem, MensagensNoCelular> origens = new EnumMap<>(Origem.class);

	private final AvisosDoPortal avisos;

	private final PushProperties propriedades;

	private final Clock clock;

	PushDasConversas(FilaDasConversas fila, FilaDoPush aparelhos, ServicoDePush servico, List<MensagensNoCelular> origens, AvisosDoPortal avisos,
			PushProperties propriedades, Clock clock) {
		this.fila = fila;
		this.aparelhos = aparelhos;
		this.servico = servico;
		origens.forEach(o -> this.origens.put(o.origem(), o));
		this.avisos = avisos;
		this.propriedades = propriedades;
		this.clock = clock;
	}

	/**
	 * Algo novo numa conversa para esta pessoa: os celulares dela tocam depois da espera, se ela não abrir antes. seq: a última
	 * mensagem da conversa; lidaAte: até onde ela leu. Entra na transação de quem grava.
	 */
	public void pedir(Origem origem, long conta, long conversa, long seq, long lidaAte, Duration espera) {
		Instant agora = clock.instant();
		fila.pedir(origem, conta, conversa, seq, lidaAte, agora.plus(espera), SEGUIDOS, origem.entreSeguidos, agora);
	}

	/** O que tem hora para valer ("encerra às 14h35"): sai já, mesmo depois de vários avisos seguidos. Falso: não há um celular para tocar. */
	public boolean pedirJa(Origem origem, long conta, long conversa, long seq, long lidaAte) {
		Instant agora = clock.instant();
		return fila.pedir(origem, conta, conversa, seq, lidaAte, agora, SEGUIDOS, Duration.ZERO, agora) > 0;
	}

	/** Uma rodada de uma das origens: uma fila cheia de mensagens não atrasa quem espera o Suporte. */
	void enviar(Origem origem) {
		Instant fim = clock.instant().plus(PushDoPortal.TEMPO_DA_RODADA);
		while (clock.instant().isBefore(fim)) {
			Instant agora = clock.instant();
			List<FilaDasConversas.Pendente> lote = fila.reservar(origem, agora, agora.plus(PushDoPortal.RESERVA), ServicoDePush.MENSAGENS);
			if (lote.isEmpty()) {
				return;
			}
			List<Sai> saem = saem(lote, agora);
			Map<Long, Integer> numeros = new HashMap<>();
			List<Resposta> respostas = servico.enviar(saem.stream()
				.map(s -> new Envio(s.pendente().token(), s.mensagem(), null,
						numeros.computeIfAbsent(s.pendente().contaId(), this::noIcone), origem.etiqueta + s.pendente().conversaId(),
						origem == Origem.MENSAGENS ? s.aviso().codigo() : null, s.mensagem().canal().equals(RegrasDoPush.CANAL_DA_NOITE)))
				.toList());
			int fora = 0;
			for (int i = 0; i < saem.size(); i++) {
				anotarUma(saem.get(i), respostas.get(i));
				fora += respostas.get(i).resultado() == Resultado.TENTAR_DE_NOVO ? 1 : 0;
			}
			if (!saem.isEmpty() && fora == saem.size()) {
				// O serviço está fora: insistir com os próximos só gastaria as tentativas deles.
				return;
			}
		}
	}

	/** O número no ícone do app: o sino, as mensagens e o Suporte. */
	private int noIcone(Long conta) {
		return avisos.novosDaConta(conta) + origens.values().stream().mapToInt(o -> o.novas(conta)).sum();
	}

	/** O que ainda é para tocar, com o texto de agora. */
	private List<Sai> saem(List<FilaDasConversas.Pendente> lote, Instant agora) {
		Map<Para, Optional<MensagensNoCelular.Aviso>> textos = new HashMap<>();
		List<Sai> saem = new ArrayList<>();
		for (FilaDasConversas.Pendente p : lote) {
			if (!p.vale()) {
				aparelhos.dispensar(p.id(), "o aparelho não recebe mais", agora);
				continue;
			}
			if (p.criadoEm().plus(RegrasDoPush.VALE_POR).isBefore(agora)) {
				aparelhos.falhou(p.id(), "passou da hora", agora);
				continue;
			}
			ZoneId fuso = RegrasDoPush.fuso(p.fuso());
			Optional<MensagensNoCelular.Aviso> aviso = textos.computeIfAbsent(new Para(p.contaId(), p.conversaId(), fuso),
					para -> origens.get(p.origem()).aviso(para.conta(), para.conversa(), para.fuso()));
			if (aviso.isEmpty()) {
				fila.dispensar(p, "já abriu, ou não recebe mais", agora, agora.plus(ESPERA_DA_SEGUINTE));
				continue;
			}
			boolean noite = propriedades.silencio() && !RegrasDoPush.acordado(fuso, agora);
			saem.add(new Sai(p, aviso.get(), RegrasDoPush.daConversa(p.origem(), aviso.get(), noite)));
		}
		return saem;
	}

	/** Uma resposta que não gravou não leva as outras junto: sem a anotação, todas tocariam o celular de novo. */
	private void anotarUma(Sai s, Resposta r) {
		try {
			anotar(s, r);
		}
		catch (RuntimeException e) {
			log.warn("O resultado do push {} de uma conversa não foi gravado", s.pendente().id(), e);
		}
	}

	private void anotar(Sai s, Resposta r) {
		Instant agora = clock.instant();
		FilaDasConversas.Pendente p = s.pendente();
		switch (r.resultado()) {
			case ACEITO -> fila.enviado(p, s.aviso().ate(), s.mensagem().canal(), r.ticket(), agora, agora.plus(ESPERA_DA_SEGUINTE));
			case APARELHO_SAIU -> {
				aparelhos.falhou(p.id(), r.erro(), agora);
				aparelhos.saiu(p.aparelhoId(), agora, agora);
			}
			case RECUSADO -> aparelhos.falhou(p.id(), r.erro(), agora);
			case TENTAR_DE_NOVO -> {
				log.info("O push de uma conversa volta para a fila: {}", r.erro());
				aparelhos.tentarDeNovo(p.id(), p.tentativas(), r.erro(), agora);
			}
		}
	}

}
