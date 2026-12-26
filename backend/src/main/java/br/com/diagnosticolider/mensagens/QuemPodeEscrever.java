package br.com.diagnosticolider.mensagens;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Locale;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.comunidade.LideresDaComunidade;

/**
 * Se dá para escrever nesta conversa e, se não dá, por quê. A frase vai pronta para a tela. Quem desligou, bloqueou, foi pausado
 * pela equipe ou ainda não escolheu (os mentores) aparece sempre com a mesma frase: ninguém descobre qual foi o motivo.
 */
@Component
class QuemPodeEscrever {

	enum Situacao {
		/** Ainda não há conversa: o que a pessoa escrever vira um pedido. */
		NOVA,
		/** O meu pedido espera (ou foi recusado, e isso não se conta a quem pediu). */
		PEDIDO_ENVIADO,
		PEDIDO_RECEBIDO, ACEITA;

		String naApi() {
			return name().toLowerCase(Locale.ROOT).replace('_', '-');
		}
	}

	enum Impedimento {
		REGRAS, ATIVAR, DESLIGADAS, SUSPENSA, ESPERANDO, BLOQUEADA, INDISPONIVEL, PAUSADAS, SO_CONHECIDOS, COTA;

		String naApi() {
			return name().toLowerCase(Locale.ROOT).replace('_', '-');
		}
	}

	record Parada(Impedimento impedimento, String frase) {
	}

	/** A chave da equipe em "só quem já se falou no mural". */
	static final Parada SO_CONHECIDOS = new Parada(Impedimento.SO_CONHECIDOS,
			"Por enquanto, dá para começar uma conversa só com quem você já falou no mural.");

	private final BancoDasConversas conversas;

	private final LideresDaComunidade lideres;

	QuemPodeEscrever(BancoDasConversas conversas, LideresDaComunidade lideres) {
		this.conversas = conversas;
		this.lideres = lideres;
	}

	static Situacao situacao(Conversa c, long eu) {
		if (c == null) {
			return Situacao.NOVA;
		}
		if (c.aceita()) {
			return Situacao.ACEITA;
		}
		if (!c.pedidoDePe()) {
			return Situacao.NOVA;
		}
		return c.pedidaPor(eu) ? Situacao.PEDIDO_ENVIADO : Situacao.PEDIDO_RECEBIDO;
	}

	/** Esta pessoa recebe mensagens de alguém novo (sem contar bloqueio): não desligou, não foi pausada, e o mentor já ligou. */
	static boolean recebe(boolean mentor, Ajuste ajuste, Instant agora) {
		return !ajuste.desligou() && !ajuste.suspensa(agora) && (ajuste.escolheu() || !mentor);
	}

	/**
	 * A outra pessoa está recebendo mensagens desta. O que a conversa mostra dela (o perfil, o "Lida", o cartão "É hoje") depende só
	 * disto, nunca do motivo: quem bloqueou, quem desligou e quem a equipe pausou aparecem do mesmo jeito.
	 */
	static boolean disponivel(Vista v) {
		return v.outra() != null && !v.outra().bloqueou() && v.outra().aVista() && recebe(v.outra().conta().mentor(), v.dela(), v.de().agora());
	}

	/** Por que não dá para escrever (nulo: dá). O que é da própria pessoa vem antes do que é da outra. */
	Parada parada(Vista v) {
		Ajuste meu = v.de().ajuste();
		Instant agora = v.de().agora();
		if (!meu.escolheu()) {
			return new Parada(Impedimento.ATIVAR, "Ative as mensagens para conversar.");
		}
		if (!v.de().eu().aceitouRegras()) {
			return new Parada(Impedimento.REGRAS, "Aceite as regras da comunidade para conversar.");
		}
		if (meu.desligou()) {
			return new Parada(Impedimento.DESLIGADAS, "As suas mensagens estão desligadas.");
		}
		if (meu.suspensa(agora)) {
			return new Parada(Impedimento.SUSPENSA, suspensa(meu.suspensaAte(), agora));
		}
		if (v.outra() == null) {
			return new Parada(Impedimento.INDISPONIVEL, "Esta conta foi excluída. A conversa continua aqui para você ler.");
		}
		if (v.outra().bloqueei()) {
			return new Parada(Impedimento.BLOQUEADA, "Você bloqueou " + v.nome() + ". Desbloqueie para voltar a conversar.");
		}
		if (!disponivel(v)) {
			return new Parada(Impedimento.INDISPONIVEL, RegrasDasMensagens.INDISPONIVEL.formatted(v.nome()));
		}
		return switch (v.situacao()) {
			case ACEITA, PEDIDO_RECEBIDO -> null;
			case PEDIDO_ENVIADO -> new Parada(Impedimento.ESPERANDO,
					"Pedido enviado. Se " + primeiroNome(v.nome()) + " aceitar, vocês continuam por aqui.");
			case NOVA -> paraComecar(v);
		};
	}

	/** Por que a pessoa não pode começar conversa nenhuma agora, seja com quem for (nulo: pode). */
	Parada paraComecarAlguma(EntradaNasMensagens.Contexto de) {
		Parada pausadas = pausadas(de);
		return pausadas != null ? pausadas : cota(de);
	}

	/** Começar uma conversa tem mais regras do que continuar uma. */
	private Parada paraComecar(Vista v) {
		long eu = v.eu();
		Parada pausadas = pausadas(v.de());
		if (pausadas != null) {
			return pausadas;
		}
		if (v.de().geral().quemComeca() == ChavesGerais.QuemComeca.JA_SE_FALARAM && !lideres.conversaram(eu, v.contaDela())) {
			return SO_CONHECIDOS;
		}
		Conversa c = v.conversa();
		if (c != null && c.pedidaPor(eu) && c.pedidoApagadoEm() != null
				&& c.pedidoApagadoEm().plus(RegrasDasMensagens.OUTRO_PEDIDO_DEPOIS_DE).isAfter(v.de().agora())) {
			return new Parada(Impedimento.COTA, "Você apagou o seu pedido. Amanhã você pode mandar outro.");
		}
		return cota(v.de());
	}

	/** Contida: há uma denúncia em revisão. A pessoa não fica sabendo dela por aqui, para não ir atrás de quem denunciou. */
	private static Parada pausadas(EntradaNasMensagens.Contexto de) {
		return de.ajuste().contida() || !de.geral().pedidos()
				? new Parada(Impedimento.PAUSADAS, "Novas conversas estão pausadas no momento. As que você já tem continuam.")
				: null;
	}

	private Parada cota(EntradaNasMensagens.Contexto de) {
		long eu = de.conta();
		Instant agora = de.agora();
		if (conversas.pedidosAbertos(eu, agora.minus(RegrasDasMensagens.PEDIDO_CONTA_POR)) >= RegrasDasMensagens.PEDIDOS_ABERTOS) {
			return new Parada(Impedimento.COTA, "Você tem " + RegrasDasMensagens.PEDIDOS_ABERTOS
					+ " pedidos esperando resposta. Quando alguém aceitar, você pode mandar outro.");
		}
		int noDia = conversas.contaCriadaEm(eu).plus(RegrasDasMensagens.CONTA_NOVA).isAfter(agora) ? RegrasDasMensagens.PEDIDOS_POR_DIA_NO_COMECO
				: RegrasDasMensagens.PEDIDOS_POR_DIA;
		if (conversas.comecadas(eu, agora.minus(Duration.ofDays(1))) >= noDia) {
			return new Parada(Impedimento.COTA, "Você já começou " + noDia + " conversas hoje. Amanhã você pode começar outras.");
		}
		return null;
	}

	/** "A equipe pausou as suas mensagens até 30 de dezembro, às 14h." (ou até ela liberar). */
	static String suspensa(Instant ate, Instant agora) {
		boolean semPrazo = ate.atOffset(ZoneOffset.UTC).getYear() >= 9000;
		return "A equipe pausou as suas mensagens até " + (semPrazo ? "liberar de novo" : Datas.porExtenso(ate, agora)) + ".";
	}

	static String primeiroNome(String nome) {
		int espaco = nome.indexOf(' ');
		return espaco < 0 ? nome : nome.substring(0, espaco);
	}

}
