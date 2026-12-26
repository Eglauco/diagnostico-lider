package br.com.diagnosticolider.mensagens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.conteudos.CatalogoService;
import tools.jackson.databind.json.JsonMapper;

/** O resumo de uma mensagem: o que chegou coberto na conversa não aparece aberto na lista, na citação nem na busca. */
class CartoesDeMensagemTest {

	private static final Instant AGORA = Instant.parse("2026-12-23T12:00:00Z");

	private static final long CARLA = 1;

	private static final long RUI = 2;

	private final CifraDasMensagens cifra = new CifraDasMensagens(new MensagensProperties(Base64.getEncoder().encodeToString(new byte[32]), false));

	private final CartoesDeMensagem cartoes = new CartoesDeMensagem(mock(BancoDasMensagens.class), mock(BancoDosCombinados.class), cifra,
			mock(CatalogoService.class), JsonMapper.builder().build(), Clock.fixed(AGORA, ZoneOffset.UTC));

	@Test
	void aOfensaPesadaSoApareceAbertaParaQuemEscreveu() {
		Guardada m = mensagem(RUI, Guardada.Tipo.TEXTO, "vou te matar", null);
		assertThat(cartoes.resumoPara(CARLA, m, Map.of())).isEqualTo("Mensagem que pode ofender");
		assertThat(cartoes.resumoPara(RUI, m, Map.of())).isEqualTo("vou te matar");
	}

	@Test
	void oComentarioDeUmaAulaTambemFicaCoberto() {
		Guardada m = mensagem(RUI, Guardada.Tipo.TRECHO, "vou te matar", null);
		assertThat(cartoes.resumoPara(CARLA, m, Map.of())).isEqualTo("Mensagem que pode ofender");
	}

	@Test
	void umaMensagemComumApareceComoFoiEscrita() {
		Guardada m = mensagem(RUI, Guardada.Tipo.TEXTO, "Como foi a conversa\ncom a equipe?", null);
		assertThat(cartoes.resumoPara(CARLA, m, Map.of())).isEqualTo("Como foi a conversa com a equipe?");
	}

	@Test
	void aApagadaNaoDizOQueEra() {
		assertThat(cartoes.resumoPara(CARLA, mensagem(RUI, Guardada.Tipo.TEXTO, "vou te matar", AGORA), Map.of())).isEqualTo("Mensagem apagada");
	}

	private Guardada mensagem(long autor, Guardada.Tipo tipo, String texto, Instant apagadaEm) {
		return new Guardada(7, 3, UUID.randomUUID(), autor, tipo, cifra.fechar(texto, CartoesDeMensagem.contexto(7, 3)), null, null, null, null, null,
				AGORA, null, apagadaEm, null, false, 1);
	}

}
