package br.com.diagnosticolider.mensagens;

import java.time.Duration;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.Gravada;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.mensagens.MensagensDtos.MensagemNaTela;
import br.com.diagnosticolider.portal.MensagensNoCelular;
import br.com.diagnosticolider.portal.PushDasConversas;

/**
 * O fim de tudo o que grava numa conversa: relê como ela ficou, avisa os aparelhos dos dois na hora e responde a quem gravou. Uma
 * só regra para todos: quem recusou um pedido não fica sabendo de mais nada dele, e o que só o autor vê não sai do lado dele.
 */
@Component
class FimDaGravacao {

	private final BancoDasConversas conversas;

	private final CartoesDeMensagem cartoes;

	private final ItensDaLista itens;

	private final EventosDasMensagens eventos;

	private final PushDasConversas push;

	FimDaGravacao(BancoDasConversas conversas, CartoesDeMensagem cartoes, ItensDaLista itens, EventosDasMensagens eventos,
			PushDasConversas push) {
		this.conversas = conversas;
		this.cartoes = cartoes;
		this.itens = itens;
		this.eventos = eventos;
		this.push = push;
	}

	/** Gravou uma mensagem, ou mudou uma que já existia. */
	Gravada gravou(Contexto de, long conversa, Guardada m) {
		Conversa c = conversas.daId(conversa);
		Gravada g = montar(de, c, m, c.versao());
		eventos.mudouParaMim(de.conta(), conversas.lado(conversa, de.conta()).outroCodigo(), g, de.agora());
		Long outra = c.outra(de.conta());
		if (outra != null && !m.soAutor() && acompanha(c, outra)) {
			eventos.mudou(outra, c, m, de.agora());
		}
		return g;
	}

	/**
	 * A resposta sem avisar ninguém: a mensagem já tinha sido gravada antes, ou nada mudou. A versão é a da própria mensagem, e não a
	 * da conversa: com a da conversa, o aparelho pensaria que já tem o que a outra pessoa escreveu nesse meio tempo.
	 */
	Gravada resposta(Contexto de, Conversa c, Guardada m) {
		return montar(de, c, m, m.versao());
	}

	private Gravada montar(Contexto de, Conversa c, Guardada m, long versao) {
		MensagemNaTela mensagem = cartoes.montar(de.conta(), c, m);
		Item item = itens.daConversa(de.conta(), de.ajuste(), c.id()).orElse(null);
		return new Gravada(versao, QuemPodeEscrever.situacao(c, de.conta()).naApi(), mensagem, item);
	}

	/** Mudou a conversa toda, sem ser uma mensagem (o pedido foi aceito). */
	void mudou(Contexto de, long conversa) {
		Conversa c = conversas.daId(conversa);
		eventos.mudou(de.conta(), c, null, de.agora());
		Long outra = c.outra(de.conta());
		if (outra != null && acompanha(c, outra)) {
			eventos.mudou(outra, c, null, de.agora());
		}
	}

	/** O celular da outra pessoa toca daqui a pouco, se ela não abrir a conversa antes. */
	void tocar(Contexto de, long conversa, Duration espera) {
		Conversa c = conversas.daId(conversa);
		Long outra = c.outra(de.conta());
		if (outra == null || !acompanha(c, outra)) {
			return;
		}
		Lado dela = conversas.lado(conversa, outra);
		if (!dela.silenciada()) {
			push.pedir(MensagensNoCelular.Origem.MENSAGENS, outra, conversa, c.ultimaSeq(), dela.lidaAte(), espera);
		}
	}

	/** Esta pessoa vê a conversa: quem recusou o pedido (ou o viu ser apagado) não vê mais. */
	static boolean acompanha(Conversa c, long conta) {
		return c.aceita() || c.pedidoDePe() && (c.situacao() == Conversa.Situacao.PEDIDO || c.pedidaPor(conta));
	}

}
