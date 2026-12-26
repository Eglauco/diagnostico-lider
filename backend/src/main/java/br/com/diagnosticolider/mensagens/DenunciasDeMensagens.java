package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.FilaDeDenuncias;
import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.DenunciarMensagens;

/**
 * A denúncia de uma conversa: a pessoa marca as mensagens, e só elas são copiadas para a equipe. A cópia fica congelada (editar ou
 * apagar a original não muda a prova). Num motivo grave, ou com três pessoas diferentes em 30 dias, quem foi denunciado não começa
 * conversa nova até a equipe rever. Ele não é avisado de nada agora.
 */
@Service
class DenunciasDeMensagens {

	private final ConversasAbertas abertas;

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final BancoDasDenuncias copias;

	private final FilaDeDenuncias fila;

	private final LideresDaComunidade lideres;

	private final CartoesDeMensagem cartoes;

	private final CifraDasMensagens cifra;

	private final EventosDasMensagens eventos;

	private final RitmoDasMensagens ritmo;

	private final EntradaNasMensagens entrada;

	DenunciasDeMensagens(ConversasAbertas abertas, BancoDasConversas conversas, BancoDasMensagens mensagens, BancoDosCombinados combinados,
			BancoDasDenuncias copias, FilaDeDenuncias fila, LideresDaComunidade lideres, CartoesDeMensagem cartoes, CifraDasMensagens cifra, EventosDasMensagens eventos,
			RitmoDasMensagens ritmo, EntradaNasMensagens entrada) {
		this.abertas = abertas;
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.copias = copias;
		this.fila = fila;
		this.lideres = lideres;
		this.cartoes = cartoes;
		this.cifra = cifra;
		this.eventos = eventos;
		this.ritmo = ritmo;
		this.entrada = entrada;
	}

	@Transactional
	void denunciar(Contexto de, String codigo, DenunciarMensagens pedido) {
		ritmo.mexer(de.conta());
		Vista v = abertas.acharComMensagens(de, codigo);
		Conversa c = v.conversa();
		String nota = Conferencia.opcional(pedido.nota(), "nota", RegrasDasMensagens.NOTA_DA_DENUNCIA);
		List<Guardada> marcadas = marcadas(v, pedido.mensagens());
		Set<Long> respondidas = respondidas(v, marcadas);
		if (marcadas.stream().allMatch(m -> m.de(de.conta()) && !respondidas.contains(m.seq()))) {
			throw ErrosDasMensagens.invalido("Marque pelo menos uma mensagem que você recebeu.", "mensagens");
		}

		Long conta = c.outra(de.conta());
		Long denunciada = conta == null ? c.saiuConta() : conta;
		if (denunciada == null) {
			throw ErrosDasMensagens.naoEncontrada();
		}
		FilaDeDenuncias.Caso caso = fila.denunciarMensagens(de.conta(), denunciada, conta != null, pedido.motivo(), nota);
		for (Guardada m : marcadas) {
			copias.copiar(caso.id(), de.conta(), c.id(), m.seq(), !m.de(de.conta()) || respondidas.contains(m.seq()),
					cifra.fechar(cartoes.paraDenuncia(de.conta(), c, m), CartoesDeMensagem.contextoDaDenuncia(caso.id(), c.id(), m.seq())), m.criadaEm());
		}
		if (conta == null) {
			return;
		}
		Instant agora = entrada.agora();
		if (!v.dela().contida() && (caso.grave()
				|| fila.quemDenunciou(conta, agora.minus(RegrasDasMensagens.JANELA_DA_CONTENCAO)) >= RegrasDasMensagens.PESSOAS_PARA_CONTER)) {
			conversas.conter(conta, agora, agora);
		}
		if (Boolean.TRUE.equals(pedido.bloquear())) {
			lideres.bloquear(de.conta(), conta);
			eventos.lista(de.conta());
		}
	}

	/** As mensagens marcadas que ainda têm o que mostrar. As que a pessoa escreveu vão só como contexto. */
	private List<Guardada> marcadas(Vista v, List<Long> seqs) {
		List<Long> quais = seqs == null ? List.of() : seqs.stream().filter(Objects::nonNull).distinct().toList();
		if (quais.isEmpty()) {
			throw ErrosDasMensagens.invalido("Marque as mensagens que a equipe precisa ver.", "mensagens");
		}
		if (quais.size() > RegrasDasMensagens.MENSAGENS_NA_DENUNCIA) {
			throw ErrosDasMensagens.invalido("Marque até " + RegrasDasMensagens.MENSAGENS_NA_DENUNCIA + " mensagens.", "mensagens");
		}
		Instant agora = v.de().agora();
		return mensagens.varias(v.conversa().id(), quais, v.eu())
			.stream()
			.filter(m -> m.seq() > v.lado().limpaAte() && (!m.apagada() || m.guardadaParaDenuncia(agora)))
			.toList();
	}

	/** Dos dois olhares que a pessoa criou, os que a outra já respondeu: a resposta dela, que abriu, também dá para denunciar. */
	private Set<Long> respondidas(Vista v, List<Guardada> marcadas) {
		List<Long> meus = marcadas.stream().filter(m -> m.tipo() == Guardada.Tipo.OLHARES && m.de(v.eu())).map(Guardada::seq).toList();
		return combinados.olharesDasMensagens(v.conversa().id(), meus)
			.values()
			.stream()
			.filter(o -> o.abertoEm() != null && o.daOutra(v.eu()) != null)
			.map(Olhares::seq)
			.collect(Collectors.toSet());
	}

}
