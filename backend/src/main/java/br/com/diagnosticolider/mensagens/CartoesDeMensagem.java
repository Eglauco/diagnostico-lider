package br.com.diagnosticolider.mensagens;

import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.mensagens.MensagensDtos.Citada;
import br.com.diagnosticolider.mensagens.MensagensDtos.CombinadoNaTela;
import br.com.diagnosticolider.mensagens.MensagensDtos.ComoFoi;
import br.com.diagnosticolider.mensagens.MensagensDtos.MensagemNaTela;
import br.com.diagnosticolider.mensagens.MensagensDtos.OlharesNaTela;
import br.com.diagnosticolider.mensagens.MensagensDtos.ReacaoNaTela;
import br.com.diagnosticolider.mensagens.MensagensDtos.RespostaDosOlhares;
import br.com.diagnosticolider.mensagens.MensagensDtos.TrechoNaTela;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Das mensagens guardadas (cifradas) para a tela de uma pessoa: abre o texto, junta as reações, a citação, a aula, o combinado e os
 * dois olhares. O texto aberto nunca vai para um log.
 */
@Component
class CartoesDeMensagem {

	private static final Logger log = LoggerFactory.getLogger(CartoesDeMensagem.class);

	private static final String NAO_ABRIU = "Não deu para abrir esta mensagem.";

	/** No lugar do texto que chegou coberto (o site e o app usam a mesma frase na citação e na denúncia). */
	static final String COBERTA = "Mensagem que pode ofender";

	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("d 'de' MMMM", Locale.forLanguageTag("pt-BR"));

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final CifraDasMensagens cifra;

	private final CatalogoService catalogo;

	private final JsonMapper json;

	private final Clock clock;

	CartoesDeMensagem(BancoDasMensagens mensagens, BancoDosCombinados combinados, CifraDasMensagens cifra, CatalogoService catalogo,
			JsonMapper json, Clock clock) {
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.cifra = cifra;
		this.catalogo = catalogo;
		this.json = json;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o texto cifrado

	/** O contexto do texto de uma mensagem na cifra: copiado para outra linha, ele não abre. */
	static String contexto(long conversa, long seq) {
		return "m:" + conversa + ":" + seq;
	}

	static String contextoDosOlhares(long olhares, long conta) {
		return "olhares:" + olhares + ":" + conta;
	}

	static String contextoDoRascunho(long conversa, long conta) {
		return "rascunho:" + conversa + ":" + conta;
	}

	static String contextoDaDenuncia(long denuncia, long conversa, long seq) {
		return "denuncia:" + denuncia + ":" + conversa + ":" + seq;
	}

	/** O texto aberto (nulo: não tem). Um texto que não abre não derruba a conversa inteira. */
	String texto(Guardada m) {
		return abrir(m.texto(), contexto(m.conversaId(), m.seq()));
	}

	String abrir(byte[] guardado, String contexto) {
		try {
			return cifra.abrir(guardado, contexto);
		}
		catch (IllegalStateException e) {
			log.error("Um texto das mensagens não abriu ({}): confira MENSAGENS_CHAVE", contexto, e);
			return NAO_ABRIU;
		}
	}

	String guardar(ComoFoi como) {
		return json.writeValueAsString(como);
	}

	private ComoFoi comoFoi(Guardada m) {
		String texto = texto(m);
		try {
			return texto == null || texto.equals(NAO_ABRIU) ? null : json.readValue(texto, ComoFoi.class);
		}
		catch (JacksonException e) {
			log.error("O \"Como foi?\" da mensagem {} da conversa {} não foi entendido", m.seq(), m.conversaId());
			return null;
		}
	}

	// ------------------------------------------------------------------ as mensagens

	MensagemNaTela montar(long eu, Conversa c, Guardada uma) {
		return montar(eu, c, List.of(uma)).getFirst();
	}

	List<MensagemNaTela> montar(long eu, Conversa c, List<Guardada> lista) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Instant agora = clock.instant();
		List<Guardada> vivas = lista.stream().filter(m -> !m.apagada()).toList();
		Map<Long, List<ReacaoNaTela>> reacoes = new HashMap<>();
		mensagens.reacoes(c.id(), vivas.stream().map(Guardada::seq).toList())
			.forEach(r -> reacoes.computeIfAbsent(r.seq(), s -> new ArrayList<>()).add(new ReacaoNaTela(r.reacao(), r.contaId() == eu)));
		Map<Long, Combinado> porSeq = combinados.dasMensagens(c.id(), seqs(vivas, Guardada.Tipo.COMBINADO));
		Map<Long, Combinado> porId = combinados.daIds(c.id(),
				vivas.stream().filter(m -> m.tipo() == Guardada.Tipo.COMO_FOI).map(Guardada::ligadaA).filter(Objects::nonNull).distinct().toList());
		Map<Long, Olhares> olhares = combinados.olharesDasMensagens(c.id(), seqs(vivas, Guardada.Tipo.OLHARES));
		// As citadas e os combinados contados podem estar fora desta página.
		Map<Long, Guardada> outras = mensagens
			.varias(c.id(), Stream.concat(vivas.stream().map(Guardada::respondeSeq).filter(Objects::nonNull),
					porId.values().stream().map(Combinado::seq)).distinct().toList(), eu)
			.stream()
			.collect(Collectors.toMap(Guardada::seq, Function.identity()));
		Map<String, ConteudoNoMapa> nomes = nomes(Stream.concat(vivas.stream(), outras.values().stream()).toList());
		return lista.stream()
			.map(m -> m.apagada() ? apagada(eu, m, agora)
					: viva(eu, c, m, agora, reacoes.getOrDefault(m.seq(), List.of()), porSeq, porId, olhares, outras, nomes))
			.toList();
	}

	private static MensagemNaTela apagada(long eu, Guardada m, Instant agora) {
		boolean minha = m.de(eu);
		return new MensagemNaTela(m.seq(), m.chave().toString(), minha, m.tipo().naApi(), null, m.criadaEm(), false, true, m.autorId() == null,
				!minha && m.guardadaParaDenuncia(agora), null, null, List.of(), null, null, null, null, null);
	}

	private MensagemNaTela viva(long eu, Conversa c, Guardada m, Instant agora, List<ReacaoNaTela> reacoes, Map<Long, Combinado> porSeq,
			Map<Long, Combinado> porId, Map<Long, Olhares> olhares, Map<Long, Guardada> outras, Map<String, ConteudoNoMapa> nomes) {
		boolean minha = m.de(eu);
		boolean deTexto = m.tipo() == Guardada.Tipo.TEXTO || m.tipo() == Guardada.Tipo.TRECHO;
		String texto = deTexto ? texto(m) : null;
		Instant ate = minha && m.tipo() == Guardada.Tipo.TEXTO ? m.criadaEm().plus(RegrasDasMensagens.EDITAR_ATE) : null;
		Guardada citada = m.respondeSeq() == null ? null : outras.get(m.respondeSeq());
		Combinado combinado = switch (m.tipo()) {
			case COMBINADO -> porSeq.get(m.seq());
			case COMO_FOI -> porId.get(m.ligadaA());
			default -> null;
		};
		Guardada doCombinado = combinado == null ? null : m.tipo() == Guardada.Tipo.COMBINADO ? m : outras.get(combinado.seq());
		Olhares o = m.tipo() == Guardada.Tipo.OLHARES ? olhares.get(m.seq()) : null;
		return new MensagemNaTela(m.seq(), m.chave().toString(), minha, m.tipo().naApi(), texto, m.criadaEm(), m.editadaEm() != null, false,
				false, false, ate != null && ate.isAfter(agora) ? ate : null, citada == null ? null : citada(eu, citada, nomes), reacoes,
				m.tipo() == Guardada.Tipo.TRECHO ? trecho(m, nomes) : null, doCombinado == null ? null : combinado(eu, combinado, doCombinado, nomes),
				m.tipo() == Guardada.Tipo.COMO_FOI ? comoFoi(m) : null, o == null ? null : olhares(eu, o, m, nomes),
				minha || !deTexto ? null : AlertaDaMensagem.de(texto, m.criadaEm(), c.respondidaEm()));
	}

	private Citada citada(long eu, Guardada m, Map<String, ConteudoNoMapa> nomes) {
		return new Citada(m.seq(), m.de(eu), m.tipo().naApi(), resumoPara(eu, m, nomes), m.apagada());
	}

	private OlharesNaTela olhares(long eu, Olhares o, Guardada m, Map<String, ConteudoNoMapa> nomes) {
		Olhares.Resposta minha = o.de(eu);
		Olhares.Resposta outra = o.daOutra(eu);
		return new OlharesNaTela(String.valueOf(o.id()), o.criadoPor() == eu, texto(m), trecho(m, nomes), o.abertoEm(),
				minha == null ? null : new RespostaDosOlhares(resposta(minha), minha.criadaEm()),
				outra == null ? null : new RespostaDosOlhares(o.abertoEm() == null ? null : resposta(outra), outra.criadaEm()));
	}

	private String resposta(Olhares.Resposta r) {
		return abrir(r.texto(), contextoDosOlhares(r.olharesId(), r.contaId()));
	}

	// ------------------------------------------------------------------ os combinados e as aulas

	private CombinadoNaTela combinado(long eu, Combinado k, Guardada m, Map<String, ConteudoNoMapa> nomes) {
		return new CombinadoNaTela(String.valueOf(k.id()), k.autorId() == eu, texto(m), k.dia(), k.criadoEm(), trecho(m, nomes),
				k.situacao().naApi(), k.juntoEm() != null, k.remarcado(), k.respondidoEm(), k.seq());
	}

	/** Alguns combinados de uma conversa, na ordem em que vieram. */
	List<CombinadoNaTela> combinados(long eu, long conversa, List<Combinado> lista) {
		if (lista.isEmpty()) {
			return List.of();
		}
		Map<Long, Guardada> textos = mensagens.varias(conversa, lista.stream().map(Combinado::seq).toList(), eu)
			.stream()
			.collect(Collectors.toMap(Guardada::seq, Function.identity()));
		Map<String, ConteudoNoMapa> nomes = nomes(textos.values());
		return lista.stream().filter(k -> textos.containsKey(k.seq())).map(k -> combinado(eu, k, textos.get(k.seq()), nomes)).toList();
	}

	/** As aulas destas mensagens. */
	List<TrechoNaTela> aulas(List<Guardada> lista) {
		Map<String, ConteudoNoMapa> nomes = nomes(lista);
		return lista.stream().map(m -> trecho(m, nomes)).filter(Objects::nonNull).toList();
	}

	private static TrechoNaTela trecho(Guardada m, Map<String, ConteudoNoMapa> nomes) {
		if (m.conteudo() == null) {
			return null;
		}
		ConteudoNoMapa c = nomes.get(m.conteudo());
		if (c == null || m.aula() == null) {
			return new TrechoNaTela(m.conteudo(), c == null ? null : c.nome(), m.aula(), null, null, m.segundos());
		}
		for (int i = 0; i < c.aulas().size(); i++) {
			if (c.aulas().get(i).id().equals(m.aula())) {
				return new TrechoNaTela(m.conteudo(), c.nome(), m.aula(), i + 1, c.aulas().get(i).nome(), m.segundos());
			}
		}
		return new TrechoNaTela(m.conteudo(), c.nome(), m.aula(), null, null, m.segundos());
	}

	/** Os conteúdos no ar destas mensagens, com as aulas. */
	Map<String, ConteudoNoMapa> nomes(Collection<Guardada> lista) {
		Set<String> slugs = lista.stream().filter(m -> !m.apagada()).map(Guardada::conteudo).filter(Objects::nonNull).collect(Collectors.toSet());
		return slugs.isEmpty() ? Map.of() : catalogo.citaveis(slugs);
	}

	// ------------------------------------------------------------------ o resumo

	/** A ofensa pesada chega coberta: quem recebeu só vê o texto na conversa, se tocar em "Ver". */
	boolean coberta(long eu, Guardada m) {
		return !m.de(eu) && !m.apagada() && (m.tipo() == Guardada.Tipo.TEXTO || m.tipo() == Guardada.Tipo.TRECHO)
				&& AlertaDaMensagem.ofende(texto(m));
	}

	/** O resumo como esta pessoa pode ver: o que chegou coberto continua coberto na lista e na citação. */
	String resumoPara(long eu, Guardada m, Map<String, ConteudoNoMapa> nomes) {
		return coberta(eu, m) ? COBERTA : resumo(m, nomes);
	}

	/** Uma linha do que a mensagem diz, para a lista e para a citação (sem "Você:" e sem ícone, que a tela põe). */
	String resumo(Guardada m, Map<String, ConteudoNoMapa> nomes) {
		if (m.apagada()) {
			return m.autorId() == null ? "Mensagem apagada: conta excluída" : "Mensagem apagada";
		}
		return umaLinha(switch (m.tipo()) {
			case TEXTO, COMBINADO, OLHARES -> texto(m);
			case TRECHO -> {
				String texto = texto(m);
				TrechoNaTela t = trecho(m, nomes);
				yield texto != null && !texto.isBlank() ? texto
						: t == null || t.conteudoNome() == null ? "Uma aula" : t.nome() == null ? t.conteudoNome() : t.nome();
			}
			case COMO_FOI -> resumo(comoFoi(m));
		});
	}

	private static String resumo(ComoFoi f) {
		if (f == null) {
			return "Contou como foi";
		}
		return switch (f.como()) {
			case "feito" -> "Combinado feito" + (f.aconteceu() == null ? "" : ": " + f.aconteceu());
			case "ainda-nao" -> "Ainda não deu" + (f.aconteceu() == null ? "" : ": " + f.aconteceu());
			case "remarcado" -> f.dia() == null ? "Combinado remarcado" : "Combinado remarcado para " + DIA.format(f.dia());
			default -> "Combinado desfeito";
		};
	}

	/** Tudo o que a pessoa pode procurar numa mensagem: o que foi escrito e o nome da aula. */
	String paraBusca(Guardada m, Map<String, ConteudoNoMapa> nomes) {
		if (m.tipo() == Guardada.Tipo.COMO_FOI) {
			ComoFoi f = comoFoi(m);
			return f == null ? "" : juntar(f.aconteceu(), f.diferente());
		}
		TrechoNaTela t = trecho(m, nomes);
		return t == null ? texto(m) : juntar(texto(m), t.nome(), t.conteudoNome());
	}

	private static String juntar(String... partes) {
		return Stream.of(partes).filter(p -> p != null && !p.isBlank()).collect(Collectors.joining(" · "));
	}

	/** Como a equipe lê uma mensagem denunciada: o tipo na frente, o texto inteiro e o que estava escrito antes de cada edição. */
	String paraDenuncia(long eu, Conversa c, Guardada m) {
		String contexto = contexto(m.conversaId(), m.seq());
		return mensagens.antes(m.conversaId(), m.seq())
			.stream()
			.map(antes -> "\n[Antes de editar] " + abrir(antes, contexto))
			.collect(Collectors.joining("", deAgora(eu, c, m), ""));
	}

	private String deAgora(long eu, Conversa c, Guardada m) {
		Map<String, ConteudoNoMapa> nomes = nomes(List.of(m));
		TrechoNaTela t = trecho(m, nomes);
		String aula = t == null || t.conteudoNome() == null ? "uma aula" : t.nome() == null ? t.conteudoNome() : t.nome() + ", em " + t.conteudoNome();
		return switch (m.tipo()) {
			case TEXTO -> texto(m);
			case TRECHO -> "[Mandou " + aula + "] " + Objects.toString(texto(m), "");
			case COMBINADO -> "[Combinado] " + texto(m);
			case OLHARES -> {
				Olhares o = combinados.olharesDasMensagens(c.id(), List.of(m.seq())).get(m.seq());
				Olhares.Resposta dela = o == null || o.abertoEm() == null ? null : o.daOutra(eu);
				yield "[Dois olhares sobre " + aula + (m.de(eu) ? ", com a pergunta de quem denunciou" : "") + "] " + texto(m)
						+ (dela == null ? "" : "\n[Resposta de quem foi denunciado] " + resposta(dela));
			}
			case COMO_FOI -> {
				ComoFoi f = comoFoi(m);
				yield "[Como foi] " + (f == null ? "" : resumo(f) + (f.diferente() == null ? "" : "\n[Faria diferente] " + f.diferente()));
			}
		};
	}

	/** Numa linha só, com reticências onde corta. */
	static String umaLinha(String texto) {
		String t = texto == null ? "" : texto.strip().replaceAll("\\s+", " ");
		if (t.length() <= RegrasDasMensagens.RESUMO) {
			return t;
		}
		int fim = RegrasDasMensagens.RESUMO - 1;
		// Um emoji são duas letras para o Java: não corta no meio.
		return t.substring(0, Character.isHighSurrogate(t.charAt(fim - 1)) ? fim - 1 : fim).stripTrailing() + "…";
	}

	private static List<Long> seqs(List<Guardada> lista, Guardada.Tipo tipo) {
		return lista.stream().filter(m -> m.tipo() == tipo).map(Guardada::seq).toList();
	}

}
