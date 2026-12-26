package br.com.diagnosticolider.suporte;

import java.util.Optional;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.temporeal.OuvinteDoTempoReal;
import tools.jackson.databind.JsonNode;

/** O que o aparelho do líder conta enquanto ele usa o Suporte: chegou à tela, saiu dela, está digitando. Só passa, nunca é gravado. */
@Component
class LiderNaTela implements OuvinteDoTempoReal {

	private final PresencaDoLider presenca;

	private final SuporteDoLider suporte;

	private final BancoDoSuporte banco;

	private final EventosDoSuporte eventos;

	LiderNaTela(PresencaDoLider presenca, SuporteDoLider suporte, BancoDoSuporte banco, EventosDoSuporte eventos) {
		this.presenca = presenca;
		this.suporte = suporte;
		this.banco = banco;
		this.eventos = eventos;
	}

	@Override
	public void ouviu(long conta, String tipo, JsonNode mensagem) {
		switch (tipo) {
			case "suporte-aqui" -> chegou(conta);
			case "suporte-saiu" -> saiu(conta);
			case "suporte-digitando" -> banco.aberto(conta)
				.filter(Atendimento::emAtendimento)
				.ifPresent(a -> eventos.digitandoParaAMesa(a.atendenteId, a.id));
			default -> {
				// É das Mensagens, ou de um app mais novo.
			}
		}
	}

	/** Também chamado por quem consulta a conversa sem ter a linha. Só a chegada mexe em alguma coisa: as outras vezes só renovam o prazo. */
	void chegou(long conta) {
		if (presenca.aqui(conta)) {
			mostrar(suporte.naTela(conta), true);
		}
	}

	private void saiu(long conta) {
		if (presenca.naTela(conta)) {
			presenca.saiu(conta);
			mostrar(banco.aberto(conta), false);
		}
	}

	private void mostrar(Optional<Atendimento> aberto, boolean aqui) {
		aberto.ifPresent(a -> {
			if (a.emAtendimento()) {
				eventos.naTela(a.atendenteId, a.id, aqui);
			}
			else {
				eventos.mesa();
			}
		});
	}

}
