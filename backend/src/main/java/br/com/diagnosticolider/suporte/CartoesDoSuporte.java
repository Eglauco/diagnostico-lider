package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.TextoEscrito;
import br.com.diagnosticolider.mensagens.CifraDasMensagens;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.Atendimento.Situacao;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.FilaDoSuporte.Retrato;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;
import br.com.diagnosticolider.suporte.SuporteDtos.Avaliacao;
import br.com.diagnosticolider.suporte.SuporteDtos.Barra;
import br.com.diagnosticolider.suporte.SuporteDtos.Contexto;
import br.com.diagnosticolider.suporte.SuporteDtos.Conversa;
import br.com.diagnosticolider.suporte.SuporteDtos.DaEquipe;
import br.com.diagnosticolider.suporte.SuporteDtos.Estado;
import br.com.diagnosticolider.suporte.SuporteDtos.Fila;
import br.com.diagnosticolider.suporte.SuporteDtos.Imagem;
import br.com.diagnosticolider.suporte.SuporteDtos.Mensagem;
import br.com.diagnosticolider.suporte.SuporteDtos.Resumo;

/** Monta o que o líder vê do atendimento: o estado, as mensagens e a lista. Nada da equipe passa por aqui (notas, registro, quem leu). */
@Component
class CartoesDoSuporte {

	/** O pedaço de uma mensagem que cabe numa linha de lista. */
	private static final int PEDACO = 140;

	private final BancoDoSuporte banco;

	private final EquipeDoSuporte equipe;

	private final FilaDoSuporte fila;

	private final CifraDasMensagens cifra;

	private final Clock clock;

	CartoesDoSuporte(BancoDoSuporte banco, EquipeDoSuporte equipe, FilaDoSuporte fila, CifraDasMensagens cifra, Clock clock) {
		this.banco = banco;
		this.equipe = equipe;
		this.fila = fila;
		this.cifra = cifra;
		this.clock = clock;
	}

	/** O atendimento e as mensagens depois de uma. */
	Conversa conversa(Atendimento a, long depois) {
		return new Conversa(estado(a), mensagens(banco.mensagens(a.id, depois)));
	}

	Estado estado(Atendimento a) {
		return estado(a, fila::agora);
	}

	/** retrato: a fila de agora, só lida quando o líder está nela. */
	Estado estado(Atendimento a, Supplier<Retrato> retrato) {
		Instant agora = clock.instant();
		Atendente quem = a.atendenteId == null ? null : equipe.daId(a.atendenteId).orElse(null);
		int novas = a.lidaPeloLider >= a.ultimaSeq ? 0 : banco.novasParaOLider(a.id, a.lidaPeloLider);
		NaTela naFila = a.naFila() ? fila(a, retrato.get()) : null;
		boolean reabre = a.podeReabrir(agora);
		Avaliacao avaliacao = a.encerrado() ? avaliacao(a, reabre) : null;
		return new Estado(a.id, a.protocolo(), situacao(a.situacao), a.recado, a.assunto, contexto(a), naFila == null ? null : naFila.fila(),
				quem == null ? null : daEquipe(quem), a.lidaPelaEquipe, a.lidaPeloLider, a.ultimaSeq, a.versao, novas, a.abertoEm, a.encerradoEm, fim(a.fim),
				a.fim == null ? null : FrasesDoSuporte.fim(a.fim, avaliacao != null && avaliacao.faltouResolver()), reabre ? a.reabreAte() : null,
				a.emAtendimento() && a.perguntouEm != null, a.encerraEm, avaliacao, barra(a, quem, novas, naFila, avaliacao));
	}

	private record NaTela(Fila fila, String pilula) {
	}

	/** Nulo: o atendimento não está mais na fila. */
	private static NaTela fila(Atendimento a, Retrato r) {
		int posicao = Math.max(1, r.posicao(a.id));
		FrasesDoSuporte.NaFila f = frases(a, r, posicao);
		boolean mostra = r.aberto();
		return new NaTela(new Fila(mostra ? posicao : 0, mostra ? posicao - 1 : 0, f.titulo(), f.espera(), f.demorou(),
				mostra ? FrasesDoSuporte.media(r.medias()) : null, mostra ? FrasesDoSuporte.atendendo(r.atendendo().size()) : null), f.pilula());
	}

	private static FrasesDoSuporte.NaFila frases(Atendimento a, Retrato r, int posicao) {
		boolean demorou = a.prometidoAte != null && r.agora().isAfter(a.prometidoAte);
		return FrasesDoSuporte.naFila(posicao, r.horario(), a.recado, r.atendendo().isEmpty(), r.faixa(posicao), demorou, r.agora());
	}

	/** Só a parte da fila, para saber se mudou alguma coisa para quem espera. */
	Fila soAFila(Atendimento a, Retrato r) {
		return fila(a, r).fila();
	}

	/** A frase curta que acompanha o líder pelo portal. */
	private static Barra barra(Atendimento a, Atendente quem, int novas, NaTela naFila, Avaliacao avaliacao) {
		String nome = quem == null ? "A equipe" : quem.nome();
		if (a.encerrado()) {
			if (novas == 0) {
				return null;
			}
			if (a.fim == Fim.INATIVIDADE) {
				return new Barra(FrasesDoSuporte.fim(a.fim), "chama");
			}
			boolean falta = avaliacao != null && avaliacao.pode() && avaliacao.nota() == null;
			return new Barra(falta ? "Como foi o seu atendimento?" : nome + " respondeu", "chama");
		}
		if (a.emAtendimento()) {
			if (a.encerraEm != null) {
				return new Barra("Responda " + HorarioDoSuporte.ateAs(a.encerraEm), "chama");
			}
			if (a.perguntouEm != null) {
				return new Barra(nome + " perguntou se resolveu", "chama");
			}
			return novas > 0 ? new Barra(nome + " respondeu", "chama") : new Barra(nome + " está com você", "conversa");
		}
		return new Barra(naFila == null || naFila.pilula() == null ? naFila == null || a.recado ? "Recado guardado" : "O seu lugar está guardado"
				: naFila.pilula(), "fila");
	}

	private Avaliacao avaliacao(Atendimento a, boolean noPrazo) {
		BancoDoSuporte.Avaliacao dada = banco.avaliacaoDoFim(a.id, a.reaberturas).orElse(null);
		boolean pode = noPrazo && a.atendidoDestaVez();
		if (dada == null) {
			return new Avaliacao(pode, null, resolveu(a.disseQueResolveu()), null);
		}
		return new Avaliacao(pode, dada.nota(), resolveu(dada.resolveu()), comentario(dada));
	}

	String comentario(BancoDoSuporte.Avaliacao v) {
		return abrir(v.comentario(), MensagemDoSuporte.contextoDaAvaliacao(v.atendimentoId(), v.numero()));
	}

	static Contexto contexto(Atendimento a) {
		Atendimento.Contexto c = a.contexto;
		return new Contexto(c.onde(), c.conteudo(), c.aula(), c.segundos(), c.origem() == Atendimento.Origem.APP, c.aparelho(), c.versao());
	}

	// ------------------------------------------------------------------ as mensagens

	List<Mensagem> mensagens(List<MensagemDoSuporte> lista) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Map<Long, Atendente> daEquipe = lista.stream().anyMatch(m -> m.usuarioId() != null) ? porId(equipe.usuarios()) : Map.of();
		return lista.stream().map(m -> mensagem(m, daEquipe)).toList();
	}

	private Mensagem mensagem(MensagemDoSuporte m, Map<Long, Atendente> daEquipe) {
		Atendente quem = m.usuarioId() == null ? null : daEquipe.get(m.usuarioId());
		boolean aviso = m.tipo() == Tipo.AVISO;
		String de = aviso ? "sistema" : m.autor() == Quem.LIDER ? "eu" : "equipe";
		Imagem imagem = m.imagem() == null ? null
				: new Imagem(m.imagem().chave() == null ? null : "/api/portal/suporte/atendimentos/" + m.atendimentoId() + "/imagens/" + m.imagem().chave() + ".jpg",
						m.imagem().largura(), m.imagem().altura());
		return new Mensagem(m.seq(), m.chave().toString(), de, "equipe".equals(de) ? m.autorNome() : null,
				"equipe".equals(de) && quem != null ? foto(quem) : null, nome(m.tipo()), aviso ? m.aviso().paraOLider(m.autorNome()) : abrir(m), imagem,
				aviso ? nome(m.aviso()) : null, m.criadaEm());
	}

	/** O texto de uma mensagem (nulo: é uma imagem, ou o texto já foi apagado). */
	String abrir(MensagemDoSuporte m) {
		return abrir(m.texto(), MensagemDoSuporte.contexto(m.atendimentoId(), m.seq()));
	}

	/**
	 * O que está guardado (nulo: já foi apagado). Um texto que alguém trocou no banco não abre: aqui ele vira uma frase, para o resto da conversa
	 * continuar abrindo, e a conferência do registro aponta qual foi.
	 */
	String abrir(byte[] cifrado, String contexto) {
		try {
			return cifra.abrir(cifrado, contexto);
		}
		catch (IllegalStateException e) {
			return "Não deu para abrir este texto.";
		}
	}

	/** A mensagem em uma linha, para as listas. */
	String pedaco(BancoDoSuporte.Ultima u) {
		if (u == null) {
			return null;
		}
		if (u.tipo() == Tipo.IMAGEM) {
			return "Imagem";
		}
		String texto = TextoEscrito.numaLinha(abrir(u.texto(), MensagemDoSuporte.contexto(u.atendimentoId(), u.seq())));
		return texto.isEmpty() ? null : TextoEscrito.cortado(texto, PEDACO);
	}

	// ------------------------------------------------------------------ a lista

	List<Resumo> resumos(List<Atendimento> lista, Instant agora) {
		if (lista.isEmpty()) {
			return List.of();
		}
		List<Long> ids = lista.stream().map(a -> a.id).toList();
		Map<Long, BancoDoSuporte.Ultima> primeiras = banco.primeiras(ids);
		Map<Long, BancoDoSuporte.Avaliacao> notas = banco.avaliacoes(ids).stream().collect(Collectors.toMap(BancoDoSuporte.Avaliacao::atendimentoId, Function.identity()));
		return lista.stream().map(a -> {
			// A de um fim anterior não vale mais: a conversa continuou depois dela.
			var nota = notas.get(a.id) != null && notas.get(a.id).numero() == a.reaberturas ? notas.get(a.id) : null;
			int novas = a.lidaPeloLider >= a.ultimaSeq ? 0 : banco.novasParaOLider(a.id, a.lidaPeloLider);
			return new Resumo(a.id, a.protocolo(), situacao(a.situacao), a.assunto, pedaco(primeiras.get(a.id)), a.abertoEm, ultima(a), a.encerradoEm,
					fim(a.fim), a.fim == null ? null : FrasesDoSuporte.fim(a.fim, nota != null && nota.faltouResolver()), nota == null ? null : nota.nota(),
					a.podeReabrir(agora), novas);
		}).toList();
	}

	private static Instant ultima(Atendimento a) {
		Instant ultima = a.ultimaDoLiderEm == null ? a.abertoEm : a.ultimaDoLiderEm;
		return a.ultimaDaEquipeEm != null && a.ultimaDaEquipeEm.isAfter(ultima) ? a.ultimaDaEquipeEm : ultima;
	}

	// ------------------------------------------------------------------ a equipe

	/** Os rostos do alto da tela: primeiro quem está atendendo. */
	List<DaEquipe> rostos(int ate) {
		return equipe.atendentes()
			.stream()
			.sorted((x, y) -> Boolean.compare(y.disponivel(), x.disponivel()))
			.limit(ate)
			.map(CartoesDoSuporte::daEquipe)
			.toList();
	}

	static DaEquipe daEquipe(Atendente a) {
		return new DaEquipe(a.nome(), foto(a));
	}

	private static String foto(Atendente a) {
		return a.foto() == null ? null : "/api/portal/suporte/equipe/" + a.id() + "/" + a.foto() + ".jpg";
	}

	static Map<Long, Atendente> porId(Collection<Atendente> lista) {
		Map<Long, Atendente> mapa = new HashMap<>();
		lista.forEach(a -> mapa.put(a.id(), a));
		return mapa;
	}

	// ------------------------------------------------------------------ os nomes na API

	static String situacao(Situacao s) {
		return switch (s) {
			case NA_FILA -> "fila";
			case EM_ATENDIMENTO -> "conversa";
			case ENCERRADO -> "encerrado";
		};
	}

	static String fim(Fim f) {
		return f == null ? null : nome(f);
	}

	/** RESOLVIDO: "resolvido"; NAO_RESOLVIDO: "nao-resolvido". */
	static String nome(Enum<?> valor) {
		return valor.name().toLowerCase(Locale.ROOT).replace('_', '-');
	}

	/** "sim", "em-parte" ou "nao" (nulo: não respondeu). */
	static String resolveu(String guardado) {
		return guardado == null ? null : guardado.toLowerCase(Locale.ROOT).replace('_', '-');
	}

	/** O tempo por extenso (nulo: ainda não aconteceu). */
	static String tempo(Integer segundos) {
		return segundos == null ? null : ContaDaEspera.tempo(segundos);
	}

}
