package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.conversa;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.denuncia;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.portal.AvisosDoPortal;

/** Quem o sino avisa: o autor e quem segue a conversa (menos quem respondeu), e quem segue o conteúdo. */
class AvisosDaComunidadeTest {

	private final AvisosDoPortal sino = mock(AvisosDoPortal.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final AvisosDaComunidade avisos = new AvisosDaComunidade(sino, consultas, Clock.fixed(AGORA, ZoneOffset.UTC));

	@Test
	void aRespostaAvisaOAutorEQuemSegueMenosQuemRespondeuEQuemSaiuDaComunidade() {
		// Conversa 31 da Juliana (8), sobre um conteúdo; seguem: ela, o Bruno (9), o Caio (10, mudou de empresa) e a Simone (7).
		PostDaComunidade post = conversa(31, 8L, 5);
		ReflectionTestUtils.setField(post, "conteudo", "feedback-que-move");
		when(consultas.seguidores(31L)).thenReturn(List.of(8L, 9L, 10L, 7L));
		when(consultas.naComunidade(Set.of(8L, 9L, 10L), COMUNIDADE)).thenReturn(Set.of(8L, 9L));

		// A Simone respondeu.
		avisos.respostaNova(post, 7L);

		String chave = "comunidade:post:31:2026-12-15";
		verify(sino).daComunidade(8L, chave, "Resposta nova na sua conversa", "“Conversa 31”", "/portal-lider/comunidade?post=31",
				"feedback-que-move");
		verify(sino).daComunidade(9L, chave, "Resposta nova numa conversa que você segue", "“Conversa 31”",
				"/portal-lider/comunidade?post=31", "feedback-que-move");
		verifyNoMoreInteractions(sino);
	}

	@Test
	void oAutorQueRespondeNaPropriaConversaNaoSeAvisa() {
		PostDaComunidade post = conversa(31, 8L, 5);
		when(consultas.seguidores(31L)).thenReturn(List.of(8L));

		avisos.respostaNova(post, 8L);

		verify(sino, never()).daComunidade(anyLong(), anyString(), anyString(), anyString(), anyString(), any());
		verify(consultas, never()).naComunidade(any(), anyString());
	}

	@Test
	void aConversaNovaNumConteudoAvisaQuemSegueOConteudoNestaComunidade() {
		PostDaComunidade post = conversa(32, 8L, 0);
		ReflectionTestUtils.setField(post, "conteudo", "feedback-que-move");
		// Seguem o conteúdo: a autora (8), a Simone (7) e o Caio (10), que é de outra comunidade.
		when(consultas.seguidoresDoConteudo("feedback-que-move")).thenReturn(List.of(8L, 7L, 10L));
		when(consultas.naComunidade(Set.of(7L, 10L), COMUNIDADE)).thenReturn(Set.of(7L));

		avisos.conversaNova(post, "Feedback que move: como dar e pedir sem perder a conversa", "Juliana Rocha");

		// No sino cabe pouco: do nome comprido, vai só o que vem antes dos dois-pontos.
		verify(sino).daComunidade(eq(7L), eq("comunidade:post:32:2026-12-15"), eq("Conversa nova sobre Feedback que move"),
				eq("Juliana escreveu: “Conversa 32”"), eq("/portal-lider/comunidade?post=32"), eq("feedback-que-move"));
		verifyNoMoreInteractions(sino);
	}

	@Test
	void mantidaDepoisDeAPausaAcabarOAvisoNaoDizQueElaContinua() {
		DenunciaDaComunidade d = denuncia(90, DenunciaDaComunidade.Alvo.MENSAGENS, 8, 8, MotivoDaDenuncia.VENDA, 30);
		d.remover(AGORA.minus(Duration.ofHours(20)), 5L, "Ana da Equipe", null);
		d.pausar(PausaDasMensagens.SETE_DIAS);
		String chave = "comunidade:moderacao:90:contestacao";

		avisos.contestacaoDecidida(d, false, null);

		verify(sino).daComunidade(eq(8L), eq(chave), eq("Mantivemos a pausa das suas mensagens"),
				eq("Revimos a decisão com o que você explicou, e ela continua valendo."), anyString(), any());

		d.liberar(AGORA.minus(Duration.ofHours(1)), "Bia da Equipe");
		avisos.contestacaoDecidida(d, false, null);

		verify(sino).daComunidade(eq(8L), eq(chave), eq("Mantivemos a decisão sobre as suas mensagens"),
				eq("Revimos a decisão com o que você explicou, e ela continua no registro. A pausa já acabou: você pode conversar."), anyString(),
				any());
	}

}
