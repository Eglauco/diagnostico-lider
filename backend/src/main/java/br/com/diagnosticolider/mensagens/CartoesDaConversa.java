package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.ComoFoi;
import br.com.diagnosticolider.mensagens.MensagensDtos.ContarComoFoi;
import br.com.diagnosticolider.mensagens.MensagensDtos.Gravada;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Impedimento;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Parada;

/**
 * O que continua depois que um cartão foi mandado: o combinado ("Estou junto" e "Como foi?") e os dois olhares (a resposta que abre as
 * duas). O combinado fecha mesmo que o colega suma: se a outra pessoa não recebe mais mensagens, o "Como foi?" fica só para quem
 * combinou.
 */
@Service
class CartoesDaConversa {

	private final ConversasAbertas abertas;

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final QuemPodeEscrever quemPode;

	private final CartoesDeMensagem cartoes;

	private final CifraDasMensagens cifra;

	private final AvisosDosCombinados avisos;

	private final FimDaGravacao fim;

	private final RitmoDasMensagens ritmo;

	private final EntradaNasMensagens entrada;

	CartoesDaConversa(ConversasAbertas abertas, BancoDasConversas conversas, BancoDasMensagens mensagens, BancoDosCombinados combinados,
			QuemPodeEscrever quemPode, CartoesDeMensagem cartoes, CifraDasMensagens cifra, AvisosDosCombinados avisos, FimDaGravacao fim,
			RitmoDasMensagens ritmo, EntradaNasMensagens entrada) {
		this.abertas = abertas;
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.quemPode = quemPode;
		this.cartoes = cartoes;
		this.cifra = cifra;
		this.avisos = avisos;
		this.fim = fim;
		this.ritmo = ritmo;
		this.entrada = entrada;
	}

	// ------------------------------------------------------------------ o combinado

	/** "Estou junto" (ou não mais): só no combinado do colega, enquanto ele está aberto. */
	@Transactional
	Gravada junto(Contexto de, String id, boolean junto) {
		ritmo.mexer(de.conta());
		Vista v = travada(de, doId(de, id));
		Combinado k = combinados.daId(numero(id)).orElseThrow(CartoesDaConversa::semCombinado);
		if (k.autorId() == de.conta()) {
			throw ErrosDasMensagens.proibido("O \"Estou junto\" é de quem recebeu o combinado.");
		}
		Parada parada = quemPode.parada(v);
		if (parada != null) {
			throw ErrosDasMensagens.impedido(parada);
		}
		if (!k.aberto()) {
			throw ErrosDasMensagens.conflito("Este combinado já foi respondido.");
		}
		if (junto == (k.juntoEm() != null)) {
			return fim.resposta(de, v.conversa(), uma(v, k.seq()));
		}
		long versao = conversas.subirVersao(k.conversaId(), null);
		combinados.junto(k.id(), junto ? entrada.agora() : null);
		mensagens.tocar(k.conversaId(), k.seq(), versao);
		return fim.gravou(de, k.conversaId(), uma(v, k.seq()));
	}

	/** "Como foi?": fiz, ainda não, remarcar ou desfazer, com o que aconteceu e o que faria diferente. */
	@Transactional
	Gravada responder(Contexto de, String id, ContarComoFoi conta) {
		ritmo.escrever(de.conta());
		UUID chave = Conferencia.chave(conta.chave());
		Combinado antes = doId(de, id);
		if (antes.autorId() != de.conta()) {
			throw ErrosDasMensagens.proibido("Quem conta como foi é quem combinou.");
		}
		Vista v = travada(de, antes);
		Optional<Guardada> repetida = mensagens.daChave(de.conta(), chave);
		if (repetida.isPresent()) {
			return fim.resposta(de, conversas.daId(repetida.get().conversaId()), repetida.get());
		}
		Combinado k = combinados.daId(antes.id()).orElseThrow(CartoesDaConversa::semCombinado);
		String como = conta.como() == null ? "" : conta.como();
		Combinado.Situacao nova = switch (como) {
			case "feito" -> Combinado.Situacao.FEITO;
			case "ainda-nao" -> Combinado.Situacao.AINDA_NAO;
			case "desfeito" -> Combinado.Situacao.DESFEITO;
			case "remarcado" -> Combinado.Situacao.ABERTO;
			default -> throw ErrosDasMensagens.invalido("Escolha como foi.", "como");
		};
		boolean cabe = k.aberto() || k.situacao() == Combinado.Situacao.AINDA_NAO && (nova == Combinado.Situacao.FEITO || nova == Combinado.Situacao.ABERTO);
		if (!cabe) {
			throw ErrosDasMensagens.conflito("Você já contou como foi este combinado.");
		}
		boolean soParaMim = soParaMim(v);
		Instant agora = entrada.agora();
		ZoneId fuso = Conferencia.fuso(conta.fuso() == null ? k.fuso() : conta.fuso());
		LocalDate dia = nova == Combinado.Situacao.ABERTO ? Conferencia.dia(conta.dia(), fuso, agora) : null;
		ComoFoi contado = new ComoFoi(como, campo(v, conta.aconteceu(), "aconteceu"), campo(v, conta.diferente(), "diferente"), dia);

		BancoDasConversas.Proxima lugar = conversas.proxima(k.conversaId(), !soParaMim, agora);
		Guardada m = new Guardada(k.conversaId(), lugar.seq(), chave, de.conta(), Guardada.Tipo.COMO_FOI,
				cifra.fechar(cartoes.guardar(contado), CartoesDeMensagem.contexto(k.conversaId(), lugar.seq())), null, null, null, null, k.id(), agora,
				null, null, null, soParaMim, lugar.versao());
		mensagens.inserir(m);
		if (dia == null) {
			combinados.responder(k.id(), nova, agora);
		}
		else {
			combinados.remarcar(k.id(), dia, fuso.getId(), RegrasDasMensagens.perguntarEm(dia, fuso, agora));
		}
		avisos.resolvido(k.id());
		if (soParaMim) {
			conversas.escreveuSoParaSi(k.conversaId(), de.conta(), m.seq());
		}
		else {
			mensagens.tocar(k.conversaId(), k.seq(), lugar.versao());
			conversas.escreveu(k.conversaId(), de.conta(), m.seq());
			fim.tocar(de, k.conversaId(), RegrasDasMensagens.ESPERA_DO_PUSH);
		}
		return fim.gravou(de, k.conversaId(), m);
	}

	/**
	 * A outra pessoa não recebe mais (bloqueou, desligou, foi pausada, saiu), ou a equipe pausou as minhas: conto só para mim. Quem
	 * desligou as próprias mensagens precisa ligar de novo.
	 */
	private boolean soParaMim(Vista v) {
		Parada parada = quemPode.parada(v);
		if (parada == null) {
			return false;
		}
		if (parada.impedimento() == Impedimento.ATIVAR || parada.impedimento() == Impedimento.REGRAS
				|| parada.impedimento() == Impedimento.DESLIGADAS) {
			throw ErrosDasMensagens.impedido(parada);
		}
		return true;
	}

	private static String campo(Vista v, String bruto, String campo) {
		String t = Conferencia.opcional(bruto, campo, RegrasDasMensagens.COMO_FOI);
		Conferencia.links(v.de().geral(), t, campo);
		Conferencia.semOfensa(t, campo);
		return t;
	}

	private Combinado doId(Contexto de, String id) {
		Combinado k = combinados.daId(numero(id)).orElseThrow(CartoesDaConversa::semCombinado);
		if (!participa(conversas.daId(k.conversaId()), de.conta())) {
			throw semCombinado();
		}
		return k;
	}

	private Vista travada(Contexto de, Combinado k) {
		return abertas.daConversa(de, conversas.travar(k.conversaId()));
	}

	private static RuntimeException semCombinado() {
		return ErrosDasMensagens.naoEncontrada("Este combinado não está mais aqui.");
	}

	// ------------------------------------------------------------------ mesma aula, dois olhares

	/** Responde aos dois olhares do colega: as duas respostas abrem juntas. */
	@Transactional
	Gravada olhar(Contexto de, String id, String texto) {
		ritmo.escrever(de.conta());
		Olhares antes = combinados.olhares(numero(id)).orElseThrow(CartoesDaConversa::semOlhares);
		if (!participa(conversas.daId(antes.conversaId()), de.conta())) {
			throw semOlhares();
		}
		Vista v = abertas.daConversa(de, conversas.travar(antes.conversaId()));
		Olhares o = combinados.olhares(antes.id()).orElseThrow(CartoesDaConversa::semOlhares);
		Guardada pergunta = uma(v, o.seq());
		if (pergunta.apagada()) {
			throw semOlhares();
		}
		if (o.de(de.conta()) != null) {
			return fim.resposta(de, v.conversa(), pergunta);
		}
		Parada parada = quemPode.parada(v);
		if (parada != null) {
			throw ErrosDasMensagens.impedido(parada);
		}
		String resposta = Conferencia.texto(texto, "texto", RegrasDasMensagens.RESPOSTA_DOS_OLHARES, "Escreva a sua resposta.");
		Conferencia.links(de.geral(), resposta, "texto");
		Conferencia.semOfensa(resposta, "texto");
		Instant agora = entrada.agora();
		combinados.responderOlhares(o.id(), de.conta(), cifra.fechar(resposta, CartoesDeMensagem.contextoDosOlhares(o.id(), de.conta())), agora);
		combinados.abrirOlhares(o.id(), agora);
		mensagens.tocar(o.conversaId(), o.seq(), conversas.subirVersao(o.conversaId(), agora));
		conversas.leu(o.conversaId(), de.conta(), v.conversa().ultimaSeq());
		conversas.novidade(o.conversaId(), o.criadoPor(), Lado.OLHARES);
		fim.tocar(de, o.conversaId(), RegrasDasMensagens.ESPERA_DO_PUSH);
		return fim.gravou(de, o.conversaId(), uma(v, o.seq()));
	}

	private static RuntimeException semOlhares() {
		return ErrosDasMensagens.naoEncontrada("Esta pergunta não está mais aqui.");
	}

	// ------------------------------------------------------------------ apoio

	private Guardada uma(Vista v, long seq) {
		return mensagens.uma(v.conversa().id(), seq, v.eu(), 0).orElseThrow(() -> ErrosDasMensagens.naoEncontrada(RegrasDasMensagens.MENSAGEM_NAO_ENCONTRADA));
	}

	private static boolean participa(Conversa c, long conta) {
		Long eu = conta;
		return eu.equals(c.contaA()) || eu.equals(c.contaB());
	}

	private static long numero(String id) {
		String t = id == null ? "" : id.strip();
		return t.matches("\\d{1,18}") ? Long.parseLong(t) : -1;
	}

}
