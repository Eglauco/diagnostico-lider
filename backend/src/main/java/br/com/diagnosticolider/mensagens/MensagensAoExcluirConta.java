package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.portal.AoExcluirConta;
import br.com.diagnosticolider.temporeal.TempoReal;

/**
 * Quem exclui a conta leva o que escreveu: as mensagens saem das conversas na hora ("Mensagem apagada: conta excluída") e o texto
 * fica guardado por 30 dias, só para uma denúncia. Quem fica continua com a conversa, para ler o que é dele. Sem ninguém, a
 * conversa inteira sai.
 */
@Component
class MensagensAoExcluirConta implements AoExcluirConta {

	private final BancoDasConversas conversas;

	private final BancoDasMensagens mensagens;

	private final EventosDasMensagens eventos;

	private final TempoReal tempoReal;

	private final EntradaNasMensagens entrada;

	MensagensAoExcluirConta(BancoDasConversas conversas, BancoDasMensagens mensagens, EventosDasMensagens eventos, TempoReal tempoReal,
			EntradaNasMensagens entrada) {
		this.conversas = conversas;
		this.mensagens = mensagens;
		this.eventos = eventos;
		this.tempoReal = tempoReal;
		this.entrada = entrada;
	}

	@Override
	public Runnable preparar(long contaId) {
		List<BancoDasConversas.AoSair> dela = conversas.daConta(contaId);
		return () -> {
			Instant agora = entrada.agora();
			conversas.apagar(dela.stream().filter(a -> a.fica() == null).map(BancoDasConversas.AoSair::conversa).toList());
			dela.stream().filter(a -> Objects.nonNull(a.fica())).forEach(a -> {
				conversas.contaSaiu(a.conversa(), contaId, a.fica(), "saiu-" + UUID.randomUUID().toString().substring(0, 13));
				mensagens.autorSaiu(a.conversa(), conversas.daId(a.conversa()).versao(), agora, agora.plus(RegrasDasMensagens.EXCLUIDA_GUARDADA_POR));
				eventos.lista(a.fica());
			});
			tempoReal.fechar(contaId);
		};
	}

}
