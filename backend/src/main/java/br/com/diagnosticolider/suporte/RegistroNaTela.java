package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.CorrenteDoRegistro.Linha;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.SuporteDtos.Conferido;
import br.com.diagnosticolider.suporte.SuporteDtos.LinhaDoRegistro;
import br.com.diagnosticolider.suporte.SuporteDtos.Registro;
import br.com.diagnosticolider.suporte.SuporteDtos.RegistroGeral;

/** O registro para auditoria como a equipe lê: cada linha em português, e a conferência de que nada foi mudado depois. */
@Component
class RegistroNaTela {

	private static final Logger log = LoggerFactory.getLogger(RegistroNaTela.class);

	private static final int POR_PAGINA = 60;

	private static final int MARCA = 12;

	private final BancoDoSuporte banco;

	private final RegistroDoSuporte registro;

	private final GuardaDoSuporte guarda;

	private final ImagensDoSuporte imagens;

	private final EquipeDoSuporte equipe;

	private final TransactionTemplate deUmaVez;

	private final Clock clock;

	RegistroNaTela(BancoDoSuporte banco, RegistroDoSuporte registro, GuardaDoSuporte guarda, ImagensDoSuporte imagens, EquipeDoSuporte equipe,
			PlatformTransactionManager transacoes, Clock clock) {
		this.banco = banco;
		this.registro = registro;
		this.guarda = guarda;
		this.imagens = imagens;
		this.equipe = equipe;
		this.deUmaVez = new TransactionTemplate(transacoes);
		this.deUmaVez.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
		this.deUmaVez.setReadOnly(true);
		this.clock = clock;
	}

	/** O que está na S3: as imagens da conversa e a cópia do registro. linha: a que não bate com a cópia. viu: falso se ela não respondeu. */
	private record DeFora(Set<Long> trocadas, Integer linha, boolean viu) {
	}

	/** Sem segurar uma conexão do banco. Com a S3 fora, o registro abre do mesmo jeito: a conferência diz o que não deu para ver. */
	private DeFora deFora(long corrente, List<Linha> linhas, List<MensagemDoSuporte> mensagens) {
		try {
			return new DeFora(imagens.trocadas(corrente, mensagens), guarda.diferente(corrente, linhas).orElse(null), true);
		}
		catch (RuntimeException e) {
			log.warn("Não deu para ver na S3 as imagens e a cópia do registro {}", corrente, e);
			return new DeFora(Set.of(), null, false);
		}
	}

	// ------------------------------------------------------------------ de um atendimento

	Registro doAtendimento(long id) {
		RegistroDoSuporte.Lido l = deUmaVez.execute(s -> new RegistroDoSuporte.Lido(banco.daId(id).orElseThrow(MesaDoSuporte::naoExiste), registro.linhas(id),
				banco.mensagens(id, 0)));
		Conferido c = conferir(l);
		return new Registro(emPortugues(l.linhas(), RetratoDaMesa.nome(l.atendimento())), c.integro(), c.completo(), c.conferencia(), c.conferidoEm());
	}

	private Conferido conferir(RegistroDoSuporte.Lido l) {
		DeFora fora = deFora(l.atendimento().id, l.linhas(), l.mensagens());
		RegistroDoSuporte.Achado achado = registro.conferir(l, fora.trocadas());
		String frase;
		if (achado.quebrouEm() != null) {
			frase = "O registro não confere: a linha " + achado.quebrouEm() + " foi mudada ou tirada depois de gravada.";
		}
		else if (!achado.mudadas().isEmpty()) {
			frase = achado.mudadas().size() == 1 ? "A mensagem " + achado.mudadas().getFirst() + " não é a que foi mandada: o que há nela mudou depois."
					: "As mensagens " + lista(achado.mudadas()) + " não são as que foram mandadas: o que há nelas mudou depois.";
		}
		else if (fora.linha() != null) {
			frase = diferente(fora.linha());
		}
		else if (!fora.viu()) {
			frase = achado.semTextos() ? "A corrente confere. " + SEM_VER : "A corrente e os textos conferem. " + SEM_VER;
		}
		else {
			frase = "Tudo confere: " + (achado.linhas() == 1 ? "1 passo" : Numeros.milhar(achado.linhas()) + " passos")
					+ (achado.semTextos() ? ". Os textos já foram apagados." : achado.mensagens() == 0 ? "."
							: achado.mensagens() == 1 ? " e 1 mensagem, como foram gravados." : " e " + Numeros.milhar(achado.mensagens()) + " mensagens, como foram gravados.");
		}
		return new Conferido(achado.integro() && fora.linha() == null, fora.viu(), frase, clock.instant());
	}

	private static final String SEM_VER = "Não deu para ver agora a cópia guardada fora do banco: tente de novo daqui a pouco.";

	private static String diferente(int linha) {
		return "O registro não confere com a cópia guardada fora do banco: a linha " + linha + " foi mudada ou tirada.";
	}

	private static String lista(List<Long> numeros) {
		String todas = String.join(", ", numeros.subList(0, numeros.size() - 1).stream().map(String::valueOf).toList());
		return todas + " e " + numeros.getLast();
	}

	// ------------------------------------------------------------------ do Suporte inteiro

	/** antes: a linha a partir da qual a tela já tem (nulo: do começo). */
	@Transactional(readOnly = true)
	public RegistroGeral doSuporte(Integer antes) {
		List<Linha> linhas = registro.ultimasDoGeral(antes, POR_PAGINA + 1);
		boolean temMais = linhas.size() > POR_PAGINA;
		return new RegistroGeral(emPortugues(temMais ? linhas.subList(0, POR_PAGINA) : linhas, null), temMais);
	}

	Conferido conferirOSuporte() {
		List<Linha> linhas = registro.linhas(RegistroDoSuporte.GERAL);
		CorrenteDoRegistro.Conferencia c = CorrenteDoRegistro.conferir(linhas, null, null);
		DeFora fora = deFora(RegistroDoSuporte.GERAL, linhas, List.of());
		String frase = !c.inteira() ? "O registro não confere: a linha " + c.quebrouEm() + " foi mudada ou tirada depois de gravada."
				: fora.linha() != null ? diferente(fora.linha())
						: !fora.viu() ? "A corrente confere. " + SEM_VER
								: linhas.isEmpty() ? "Ainda não há nada registrado."
										: "Tudo confere: " + (linhas.size() == 1 ? "1 linha, como foi gravada." : Numeros.milhar(linhas.size()) + " linhas, como foram gravadas.");
		return new Conferido(c.inteira() && fora.linha() == null, fora.viu(), frase, clock.instant());
	}

	// ------------------------------------------------------------------ em português

	private List<LinhaDoRegistro> emPortugues(List<Linha> linhas, String lider) {
		Map<Long, String> nomes = new HashMap<>();
		for (Atendente u : equipe.usuarios()) {
			nomes.put(u.id(), u.nomeNoPainel());
		}
		return linhas.stream()
			.map(l -> new LinhaDoRegistro(l.seq(), l.quando(), quem(l, nomes, lider), oQue(l), l.detalhe(), l.mensagemSeq(),
					HexFormat.of().formatHex(l.esta()).substring(0, MARCA)))
			.toList();
	}

	private static String quem(Linha l, Map<Long, String> nomes, String lider) {
		if (l.quem() == Quem.LIDER) {
			return lider == null ? "Líder" : lider;
		}
		String nome = l.usuarioId() == null ? null : nomes.getOrDefault(l.usuarioId(), "Alguém da equipe");
		// O sistema também mexe na presença de alguém: aí a linha diz de quem.
		return l.quem() == Quem.EQUIPE ? nome == null ? "Equipe" : nome : nome == null ? "Sistema" : "Sistema, sobre " + nome;
	}

	static String oQue(Linha l) {
		return switch (l.tipo()) {
			case "ABRIU" -> "Pediu ajuda";
			case "TEXTO" -> "Escreveu uma mensagem";
			case "IMAGEM" -> "Mandou uma imagem";
			case "ASSUMIU" -> "Assumiu a conversa";
			case "PASSOU" -> "Passou a conversa";
			case "DEVOLVEU" -> "Devolveu a conversa para a fila";
			case "VOLTOU" -> "Pôs a conversa de volta na fila";
			case "PERGUNTOU" -> "Perguntou se resolveu";
			case "RESPONDEU" -> "Respondeu se resolveu";
			case "LEMBROU" -> l.detalhe() == null ? "Lembrou o líder no celular" : "Não lembrou o líder";
			case "AVISOU" -> "Avisou da hora de encerrar";
			case "ENCERROU" -> "Encerrou";
			case "REABRIU" -> "Continuou a conversa";
			case "AVALIOU" -> "Avaliou o atendimento";
			case "VISTA" -> "Viu a avaliação";
			case "NOTA" -> "Escreveu uma nota da equipe";
			case "LEU" -> "Abriu a conversa para ler";
			case "EXPORTOU" -> "Baixou um arquivo";
			case "ASSUNTO" -> "Mudou o assunto";
			case "EMAIL" -> "Mandou um e-mail ao líder";
			case "COPIA" -> "Pediu a cópia por e-mail";
			case "PRESENCA" -> "Mudou a presença";
			case "AJUSTE" -> "Mudou um ajuste";
			case "HORARIO" -> "Mudou o horário";
			case "ATENDE" -> "Mudou quem atende";
			case "CONTA_EXCLUIDA" -> "Excluiu a conta";
			case "IMAGENS_APAGADAS" -> "Apagou as imagens";
			default -> l.tipo();
		};
	}

	/** "23/12/2026, 14:35:07": com os segundos, para o PDF da auditoria. */
	static String quando(Instant instante) {
		var q = instante.atZone(Datas.FUSO);
		return "%02d/%02d/%d, %02d:%02d:%02d".formatted(q.getDayOfMonth(), q.getMonthValue(), q.getYear(), q.getHour(), q.getMinute(), q.getSecond());
	}

}
