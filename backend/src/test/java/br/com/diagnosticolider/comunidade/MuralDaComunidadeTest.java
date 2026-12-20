package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.COMUNIDADE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.conversa;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.lider;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.quente;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.resposta;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.ritualFixado;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Mural;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovaResposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PostResumo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Resposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.SobreOConteudo;
import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cartao;
import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cursor;
import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Filtro;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.RankingDoPortal;

/** O mural: o fixado no alto, do mais novo ao mais antigo, o cursor das páginas, as conversas em alta e as respostas. */
class MuralDaComunidadeTest {

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final RankingDoPortal ranking = mock(RankingDoPortal.class);

	private final PostDaComunidadeRepository posts = mock(PostDaComunidadeRepository.class);

	private final RespostaDaComunidadeRepository respostas = mock(RespostaDaComunidadeRepository.class);

	private final AvisosDaComunidade avisos = mock(AvisosDaComunidade.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, ranking, Clock.fixed(AGORA, ZoneOffset.UTC));

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final MuralDaComunidade mural = new MuralDaComunidade(entrada, new CartoesDaComunidade(consultas), consultas, posts,
			respostas, catalogo, avisos);

	@BeforeEach
	void simoneNaValeNorte() {
		Empresa vale = mock(Empresa.class);
		when(vale.getId()).thenReturn(12L);
		when(vale.getNome()).thenReturn("Vale Norte");
		when(ranking.empresaDoLider(anyString())).thenReturn(vale);
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", COMUNIDADE, true)));
		when(consultas.cartoes(any())).thenReturn(Map.of(8L, new Cartao(8L, "juliana-rocha-k3f9", "Juliana Rocha", "Coordenadora", "primeira", null, null),
				9L, new Cartao(9L, "bruno-carvalho-a1b2", "Bruno Carvalho", "", null, "00112233aabbccdd", null)));
	}

	@Test
	void oFixadoVaiParaOAltoEOsOutrosDoMaisNovoAoMaisAntigo() {
		PostDaComunidade fixado = ritualFixado(1, 50);
		// Chegam fora de ordem, com dois no mesmo instante: o de id maior vem antes.
		PostDaComunidade a = conversa(5, 8L, 1);
		PostDaComunidade b = conversa(4, 9L, 3);
		PostDaComunidade c = conversa(3, 8L, 3);
		PostDaComunidade d = conversa(2, 9L, 6);

		MuralDaComunidade.Pagina pagina = MuralDaComunidade.montarPagina(List.of(fixado), List.of(c, d, a, b), 3);

		assertThat(pagina.posts()).extracting(PostDaComunidade::getId).containsExactly(1L, 5L, 4L, 3L);
		// O cursor é o último da página (o fixado não conta); com o que sobrou, há próxima página.
		assertThat(pagina.cursor()).isEqualTo(MuralDaComunidade.cursor(c));
		assertThat(MuralDaComunidade.lerCursor(pagina.cursor())).isEqualTo(new Cursor(c.getCriadoEm(), 3L));

		MuralDaComunidade.Pagina ultima = MuralDaComunidade.montarPagina(List.of(), List.of(d), 3);
		assertThat(ultima.posts()).extracting(PostDaComunidade::getId).containsExactly(2L);
		assertThat(ultima.cursor()).isNull();
	}

	@Test
	void aPrimeiraPaginaDoMuralInteiroTemOFixadoEAsEmAlta() {
		PostDaComunidade fixado = ritualFixado(1, 50);
		List<PostDaComunidade> lidos = List.of(conversa(5, 8L, 1), conversa(4, 9L, 2), conversa(3, 8L, 3), conversa(2, 9L, 4));
		when(consultas.fixados(COMUNIDADE, 7L)).thenReturn(List.of(fixado));
		when(consultas.mural(eq(COMUNIDADE), eq(7L), eq(new Filtro(null, null, false)), eq(true), isNull(), eq(4))).thenReturn(lidos);
		when(consultas.candidatosEmAlta(COMUNIDADE, 7L, AGORA.minus(Duration.ofDays(30)), 3 + 4))
			.thenReturn(List.of(quente(4, 9L, 2, 3, 0), quente(9, 8L, 30, 2, 1)));
		when(consultas.seguidos(eq(7L), any())).thenReturn(Set.of(5L));

		Mural m = mural.mural(lider(7, "Simone Cardoso"), null, null, null, null, null, 3);

		assertThat(m.posts()).extracting(PostResumo::id).containsExactly("1", "5", "4", "3");
		assertThat(m.posts().getFirst().tipo()).isEqualTo("ritual");
		assertThat(m.posts().getFirst().autor()).isNull();
		assertThat(m.posts().getFirst().fixado()).isTrue();
		assertThat(m.posts().get(1).autor().codigo()).isEqualTo("juliana-rocha-k3f9");
		assertThat(m.posts().get(1).seguindo()).isTrue();
		assertThat(m.posts().get(2).autor().foto()).isEqualTo("/api/portal/comunidade/lideres/bruno-carvalho-a1b2/foto/00112233aabbccdd/128.jpg");
		// A 4 já está na página: não aparece de novo em alta.
		assertThat(m.emAlta()).extracting(PostResumo::id).containsExactly("9");
		assertThat(m.cursor()).isEqualTo(MuralDaComunidade.cursor(lidos.get(2)));
	}

	@Test
	void aPaginaDoConteudoTrazAPerguntaParaComecarDoEditor() {
		when(catalogo.perguntaParaComecar("feedback-que-move")).thenReturn("Qual feedback você está devendo?");
		when(consultas.conversasDoConteudo(COMUNIDADE, "feedback-que-move", 7L)).thenReturn(new long[] { 6, 2 });
		when(consultas.lideresNoConteudo(COMUNIDADE, "feedback-que-move")).thenReturn(4L);

		SobreOConteudo sobre = mural.sobreOConteudo(lider(7, "Simone Cardoso"), null, " feedback-que-move ");

		assertThat(sobre.perguntaParaComecar()).isEqualTo("Qual feedback você está devendo?");
		assertThat(sobre.lideres()).isNull();
		assertThat(sobre.conversas()).isEqualTo(6);
		assertThat(sobre.semResposta()).isEqualTo(2);

		// Sem pergunta no editor: nula (a tela usa a dela).
		when(catalogo.perguntaParaComecar("feedback-que-move")).thenReturn(null);
		assertThat(mural.sobreOConteudo(lider(7, "Simone Cardoso"), null, "feedback-que-move").perguntaParaComecar()).isNull();
	}

	@Test
	void asProximasPaginasSeguemOCursorSemFixadoNemEmAlta() {
		PostDaComunidade ultimo = conversa(3, 8L, 3);
		when(consultas.mural(eq(COMUNIDADE), eq(7L), any(), eq(true), any(), eq(7))).thenReturn(List.of(conversa(2, 9L, 4)));

		Mural m = mural.mural(lider(7, "Simone Cardoso"), null, null, null, null, MuralDaComunidade.cursor(ultimo), null);

		assertThat(m.posts()).extracting(PostResumo::id).containsExactly("2");
		assertThat(m.emAlta()).isEmpty();
		assertThat(m.cursor()).isNull();
		verify(consultas).mural(COMUNIDADE, 7L, new Filtro(null, null, false), true, new Cursor(ultimo.getCriadoEm(), 3L), 7);
		verify(consultas, never()).fixados(anyString(), anyLong());
		verify(consultas, never()).candidatosEmAlta(anyString(), anyLong(), any(), anyInt());
	}

	@Test
	void comFiltroOuConteudoNaoHaFixadoNoAltoNemEmAlta() {
		mural.mural(lider(7, "Simone Cardoso"), null, "minhas", null, null, null, null);
		mural.mural(lider(7, "Simone Cardoso"), null, null, "feedback-que-move", "sem-resposta", null, null);

		verify(consultas).mural(COMUNIDADE, 7L, new Filtro("minhas", null, false), false, null, 7);
		verify(consultas).mural(COMUNIDADE, 7L, new Filtro(null, "feedback-que-move", true), false, null, 7);
		verify(consultas, never()).fixados(anyString(), anyLong());
		verify(consultas, never()).candidatosEmAlta(anyString(), anyLong(), any(), anyInt());

		erro(catchThrowable(() -> mural.mural(lider(7, "Simone Cardoso"), null, "todas", null, null, null, null)), 400,
				"Este filtro do mural não existe.");
		erro(catchThrowable(() -> mural.mural(lider(7, "Simone Cardoso"), null, null, null, null, "ontem", null)), 400,
				"Esta página do mural não existe mais. Atualize o mural.");
	}

	@Test
	void emAltaSaoAsMaisQuentesDeColegasDosUltimos30Dias() {
		PostDaComunidade fixada = quente(29, 8L, 1, 9, 9);
		ReflectionTestUtils.setField(fixada, "fixado", true);
		PostDaComunidade ritual = quente(28, 8L, 1, 9, 9);
		ReflectionTestUtils.setField(ritual, "tipo", PostDaComunidade.Tipo.RITUAL);
		List<PostDaComunidade> candidatos = List.of(
				quente(20, 8L, 10, 2, 0), // 10 pontos
				quente(21, 9L, 5, 3, 1), // 16
				quente(22, 8L, 2, 1, 6), // 11
				quente(23, 9L, 1, 2, 0), // 10, mais nova que a 20
				quente(24, 7L, 1, 5, 5), // sua
				quente(25, 8L, 31 * 24, 5, 0), // de 31 dias atrás
				quente(26, 8L, 1, 1, 4), // 9 pontos
				quente(27, 8L, 1, 4, 0), // já está na página
				fixada, ritual);

		List<PostDaComunidade> emAlta = MuralDaComunidade.escolherEmAlta(candidatos, Set.of(27L), 7L, AGORA);

		assertThat(emAlta).extracting(PostDaComunidade::getId).containsExactly(21L, 22L, 23L);
	}

	@Test
	void respostaAUmaRespostaDoSegundoNivelEntraNoMesmoFioEAvisa() {
		PostDaComunidade post = conversa(1, 8L, 5);
		when(posts.findById(1L)).thenReturn(Optional.of(post));
		when(respostas.findById(10L)).thenReturn(Optional.of(resposta(10, 1, null, 9)));
		when(respostas.findById(11L)).thenReturn(Optional.of(resposta(11, 1, 10L, 8)));
		when(respostas.save(any())).thenAnswer(inv -> {
			RespostaDaComunidade r = inv.getArgument(0);
			ReflectionTestUtils.setField(r, "id", 12L);
			return r;
		});

		Resposta r = mural.responder(lider(7, "Simone Cardoso"), "1", new NovaResposta("  Também passei por isso.\r\nDeu certo.  ", "11"));

		ArgumentCaptor<RespostaDaComunidade> salva = ArgumentCaptor.forClass(RespostaDaComunidade.class);
		verify(respostas).save(salva.capture());
		assertThat(salva.getValue().getPaiId()).isEqualTo(10L);
		assertThat(salva.getValue().getTexto()).isEqualTo("Também passei por isso.\nDeu certo.");
		assertThat(salva.getValue().getBusca()).isEqualTo("simone cardoso tambem passei por isso deu certo");
		verify(consultas).recontarRespostas(1L);
		verify(consultas).seguir(7L, 1L, AGORA);
		verify(avisos).respostaNova(post, 7L);
		assertThat(r.id()).isEqualTo("12");
		assertThat(r.sua()).isTrue();
		assertThat(r.autor().codigo()).isEqualTo("simone-cardoso-ab12");
		assertThat(r.respostas()).isEmpty();
	}

	@Test
	void respostaVaziaOuLongaDemaisNaoEntra() {
		when(posts.findById(1L)).thenReturn(Optional.of(conversa(1, 8L, 5)));

		erro(catchThrowable(() -> mural.responder(lider(7, "Simone Cardoso"), "1", new NovaResposta("   ", null))), 422,
				"Escreva a sua resposta.");
		erro(catchThrowable(() -> mural.responder(lider(7, "Simone Cardoso"), "1", new NovaResposta("a".repeat(2001), null))), 422,
				"A resposta pode ter até 2.000 caracteres.");
		verify(respostas, never()).save(any());
	}

}
