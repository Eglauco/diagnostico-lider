package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.ModeracaoDasMensagens;

/** O que a decisão da equipe muda: a pausa de quem foi denunciado e as mensagens que saem para os dois. */
@Component
class MensagensNaModeracao implements ModeracaoDasMensagens {

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final BancoDosCombinados combinados;

	private final BancoDasDenuncias copias;

	private final EscritaDasMensagens escrita;

	private final EventosDasMensagens eventos;

	private final EntradaNasMensagens entrada;

	MensagensNaModeracao(BancoDasConversas conversas, BancoDasMensagens mensagens, BancoDosCombinados combinados, BancoDasDenuncias copias,
			EscritaDasMensagens escrita, EventosDasMensagens eventos, EntradaNasMensagens entrada) {
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.combinados = combinados;
		this.copias = copias;
		this.escrita = escrita;
		this.eventos = eventos;
		this.entrada = entrada;
	}

	@Override
	@Transactional
	public void remover(long denuncia, long conta, Instant ate) {
		Instant agora = entrada.agora();
		if (conversas.contaExiste(conta)) {
			conversas.suspender(conta, ate, agora);
			eventos.lista(conta);
		}
		for (BancoDasDenuncias.Copia k : copias.copias(denuncia)) {
			if (k.doDenunciado()) {
				conversas.travarSeExiste(k.conversaId()).ifPresent(c -> tirar(c, k.seq(), conta, agora));
			}
		}
	}

	/** Tira a mensagem dos dois lados (a original pode já ter sido apagada por quem escreveu). */
	private void tirar(Conversa c, long seq, long conta, Instant agora) {
		Guardada m = mensagens.uma(c.id(), seq, conta, 0).filter(x -> !x.apagada()).orElse(null);
		if (m == null || !(m.de(conta) ? tirarMensagem(c, m, conta, agora) : tirarResposta(m, conta))) {
			return;
		}
		Conversa depois = conversas.daId(c.id());
		Guardada mudada = mensagens.uma(c.id(), seq, conta, 0).orElseThrow();
		eventos.mudou(conta, depois, mudada, agora);
		Long outra = depois.outra(conta);
		if (outra == null) {
			return;
		}
		if (FimDaGravacao.acompanha(depois, outra)) {
			eventos.mudou(outra, depois, mudada, agora);
		}
		else {
			eventos.lista(outra);
		}
	}

	private boolean tirarMensagem(Conversa c, Guardada m, long conta, Instant agora) {
		escrita.apagar(m, agora);
		if (c.pedidoDePe() && c.pedidaPor(conta)) {
			// Era o pedido dela, ainda sem resposta: sem a mensagem, não há mais pedido.
			conversas.apagouOPedido(c.id(), agora);
		}
		return true;
	}

	/** Os dois olhares são da outra pessoa: sai só a resposta de quem foi denunciado, e a pergunta volta a esperar. */
	private boolean tirarResposta(Guardada m, long conta) {
		Olhares o = combinados.olharesDasMensagens(m.conversaId(), List.of(m.seq())).get(m.seq());
		if (o == null || o.de(conta) == null) {
			return false;
		}
		combinados.tirarResposta(o.id(), conta);
		mensagens.tocar(m.conversaId(), m.seq(), conversas.subirVersao(m.conversaId(), null));
		return true;
	}

	@Override
	@Transactional
	public void manter(long conta) {
		if (conversas.contaExiste(conta)) {
			conversas.conter(conta, null, entrada.agora());
			eventos.lista(conta);
		}
	}

	@Override
	@Transactional
	public void liberar(long conta, Instant ate) {
		if (conversas.contaExiste(conta)) {
			conversas.liberar(conta, ate, entrada.agora());
			eventos.lista(conta);
		}
	}

	@Override
	@Transactional(readOnly = true)
	public Set<Long> contidas(Collection<Long> contas) {
		return conversas.ajustes(contas)
			.entrySet()
			.stream()
			.filter(e -> e.getValue().contida())
			.map(Map.Entry::getKey)
			.collect(Collectors.toSet());
	}

}
