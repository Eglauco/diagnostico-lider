package br.com.diagnosticolider.mensagens;

import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.mensagens.BancoDasConversas.NaLista;
import br.com.diagnosticolider.portal.MensagensNoCelular;

/**
 * O que o celular mostra de uma conversa, montado na hora de sair: quem apagou, leu, silenciou ou bloqueou nesse meio tempo já
 * conta. Por padrão, só o nome e o que aconteceu; o texto, só para quem pediu em "Mostrar o texto no aviso" (e nunca o de um
 * pedido).
 */
@Component
class AvisoNoCelular implements MensagensNoCelular {

	private final BancoDasConversas conversas;

	private final ChavesGerais chaves;

	private final LideresDaComunidade lideres;

	private final CartoesDeMensagem cartoes;

	private final ItensDaLista itens;

	private final EntradaNasMensagens entrada;

	AvisoNoCelular(BancoDasConversas conversas, ChavesGerais chaves, LideresDaComunidade lideres, CartoesDeMensagem cartoes, ItensDaLista itens,
			EntradaNasMensagens entrada) {
		this.conversas = conversas;
		this.chaves = chaves;
		this.lideres = lideres;
		this.cartoes = cartoes;
		this.itens = itens;
		this.entrada = entrada;
	}

	@Override
	public Origem origem() {
		return Origem.MENSAGENS;
	}

	@Override
	@Transactional(readOnly = true)
	public Optional<Aviso> aviso(long conta, long conversa, ZoneId fuso) {
		Ajuste meu = conversas.ajuste(conta);
		NaLista n = conversas.naLista(conta, conversa).orElse(null);
		if (n == null || meu.desligou() || n.lado().silenciada() || !chaves.agora().ligadas()) {
			return Optional.empty();
		}
		Long outra = n.conversa().outra(conta);
		LideresDaComunidade.Outra ela = outra == null ? null : lideres.outra(conta, outra).orElse(null);
		if (ela == null || !ela.aVista() || ela.bloqueei() || ela.bloqueou()) {
			return Optional.empty();
		}
		String texto = texto(meu, n);
		return texto == null ? Optional.empty()
				: Optional.of(new Aviso(ela.cartao().nome(), texto, n.lado().outroCodigo(), n.conversa().ultimaSeq()));
	}

	/** Uma linha (nulo: não há nada que a pessoa ainda não tenha visto). */
	private String texto(Ajuste meu, NaLista n) {
		if (!n.conversa().aceita()) {
			return n.naoLidas() == 0 ? null : "Quer conversar com você";
		}
		if (n.naoLidas() == 0) {
			return switch (n.lado().novidade()) {
				case Lado.ACEITOU -> "Aceitou conversar com você";
				case Lado.OLHARES -> "Respondeu, e as duas respostas abriram";
				case null, default -> null;
			};
		}
		if (meu.textoNoAviso() && mostra(n)) {
			return resumo(n.ultima());
		}
		return n.naoLidas() == 1 ? oQueFez(n.ultima()) : Numeros.milhar(n.naoLidas()) + " mensagens novas";
	}

	/** O texto que chegaria coberto na conversa não aparece aberto no aviso. */
	private boolean mostra(NaLista n) {
		Guardada m = n.ultima();
		return m != null && !m.apagada() && !cartoes.coberta(n.lado().contaId(), m);
	}

	private String resumo(Guardada m) {
		String r = cartoes.resumo(m, m.conteudo() == null ? Map.of() : cartoes.nomes(java.util.List.of(m)));
		return switch (m.tipo()) {
			case COMBINADO -> "Combinado: " + r;
			case OLHARES -> "Quer a sua opinião: " + r;
			default -> r;
		};
	}

	private static String oQueFez(Guardada m) {
		if (m == null || m.apagada()) {
			return "Mandou uma mensagem";
		}
		return switch (m.tipo()) {
			case TEXTO -> "Mandou uma mensagem";
			case TRECHO -> "Mandou uma aula";
			case COMBINADO -> "Fez um combinado";
			case COMO_FOI -> "Contou como foi o combinado";
			case OLHARES -> "Quer a sua opinião sobre uma aula";
		};
	}

	@Override
	@Transactional(readOnly = true)
	public int novas(long conta) {
		return chaves.agora().ligadas() ? itens.contador(conta, conversas.ajuste(conta), entrada.agora()).total() : 0;
	}

}
