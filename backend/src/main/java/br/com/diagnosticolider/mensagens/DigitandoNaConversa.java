package br.com.diagnosticolider.mensagens;

import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.temporeal.OuvinteDoTempoReal;
import tools.jackson.databind.JsonNode;

/** "digitando…": passa de um aparelho ao outro, só numa conversa aceita, e nunca é gravado. */
@Component
class DigitandoNaConversa implements OuvinteDoTempoReal {

	private final BancoDasConversas conversas;

	private final ChavesGerais chaves;

	private final EventosDasMensagens eventos;

	private final EntradaNasMensagens entrada;

	DigitandoNaConversa(BancoDasConversas conversas, ChavesGerais chaves, EventosDasMensagens eventos, EntradaNasMensagens entrada) {
		this.conversas = conversas;
		this.chaves = chaves;
		this.eventos = eventos;
		this.entrada = entrada;
	}

	@Override
	public void ouviu(long conta, String tipo, JsonNode mensagem) {
		String codigo = Conferencia.codigo(mensagem.path("c").asString(""));
		if (!"digitando".equals(tipo) || codigo.isEmpty()) {
			return;
		}
		Conversa c = conversas.doCodigo(conta, codigo).filter(Conversa::aceita).orElse(null);
		Long outra = c == null ? null : c.outra(conta);
		if (outra == null || !eventos.conectada(outra) || !chaves.agora().ligadas()) {
			return;
		}
		Map<Long, Ajuste> escolhas = conversas.ajustes(List.of(conta, outra));
		Ajuste meu = escolhas.getOrDefault(conta, Ajuste.SEM_ESCOLHA);
		if (!meu.ligou() || meu.suspensa(entrada.agora()) || !escolhas.getOrDefault(outra, Ajuste.SEM_ESCOLHA).ligou() || conversas.bloqueadas(c.id())) {
			return;
		}
		eventos.digitando(outra, conversas.lado(c.id(), outra).outroCodigo());
	}

}
