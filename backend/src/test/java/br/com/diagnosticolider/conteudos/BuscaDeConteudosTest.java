package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoAchado;

/** A busca do campo "Sobre qual conteúdo" do Escrever da comunidade, enquanto a pessoa digita. */
class BuscaDeConteudosTest {

	private static final Categoria TRILHAS = categoria();

	private final ConteudoRepository conteudos = mock(ConteudoRepository.class);

	private final CatalogoService servico = new CatalogoService(conteudos, mock(ColecaoRepository.class), mock(VitrineRepository.class),
			mock(FileiraPersonalizadaRepository.class), mock(ArquivosDoCatalogo.class), mock(TemaRepository.class), mock(CategoriaRepository.class));

	@Test
	void achaSemLigarParaAcentosNemMaiusculas() {
		publicados(conteudo("Decisões sob pressão", 50), conteudo("Feedback que move", 80));

		assertThat(nomes("DECISOES")).containsExactly("Decisões sob pressão");
		// As palavras em qualquer ordem, com espaços sobrando.
		assertThat(nomes("  pressao   sob ")).containsExactly("Decisões sob pressão");
		assertThat(servico.buscar("feedback", 8)).containsExactly(new ConteudoAchado("feedback-que-move", "Feedback que move", "Trilha"));
	}

	@Test
	void primeiroOsQueComecamPeloTermoDepoisOsQueOTemNoNomeDepoisOsOutros() {
		Conteudo plato = conteudo("Fora do platô", 99);
		ReflectionTestUtils.setField(plato, "temas", new ArrayList<>(List.of("Carreira")));
		publicados(conteudo("A curva da carreira", 90), plato, conteudo("Carreira não é escada", 10), conteudo("Equipes que confiam", 70));

		assertThat(nomes("carreira")).containsExactly("Carreira não é escada", "A curva da carreira", "Fora do platô");
	}

	@Test
	void achaPeloMentorEPelaCategoria() {
		Conteudo feedback = conteudo("Feedback que move", 80);
		ReflectionTestUtils.setField(feedback, "mentores", new ArrayList<>(List.of(new Mentor("Rafael Moura", Instant.EPOCH))));
		publicados(feedback, conteudo("Equipes que confiam", 70));

		assertThat(nomes("rafael")).containsExactly("Feedback que move");
		assertThat(nomes("trilha")).containsExactly("Feedback que move", "Equipes que confiam");
	}

	@Test
	void conteudoSemAulasNaoEntra() {
		Conteudo semAulas = new Conteudo(TRILHAS, "Feedback em breve", "feedback-em-breve", 2026, Instant.EPOCH, "Teste");
		publicados(semAulas, conteudo("Feedback que move", 80));

		assertThat(nomes("feedback")).containsExactly("Feedback que move");
	}

	@Test
	void termoCurtoNaoBusca() {
		assertThat(servico.buscar("a", 8)).isEmpty();
		assertThat(servico.buscar("   ", 8)).isEmpty();
		assertThat(servico.buscar(null, 8)).isEmpty();
		verifyNoInteractions(conteudos);
	}

	@Test
	void devolveNoMaximoOLimite() {
		publicados(IntStream.rangeClosed(1, 12).mapToObj(n -> conteudo("Conteúdo " + n, n)).toArray(Conteudo[]::new));

		// Os mais vistos primeiro.
		assertThat(nomes("conteudo")).hasSize(8).startsWith("Conteúdo 12", "Conteúdo 11");
	}

	private List<String> nomes(String termo) {
		return servico.buscar(termo, 8).stream().map(ConteudoAchado::nome).toList();
	}

	private void publicados(Conteudo... lista) {
		when(conteudos.findByEstadoIn(List.of(Conteudo.Estado.PUBLICADO))).thenReturn(List.of(lista));
	}

	/** Um conteúdo com um módulo de uma aula. */
	private static Conteudo conteudo(String nome, int popularidade) {
		String slug = CatalogoService.normalizar(nome).replaceAll("[^a-z0-9]+", "-");
		Conteudo c = new Conteudo(TRILHAS, nome, slug, 2026, Instant.EPOCH, "Teste");
		ReflectionTestUtils.setField(c, "popularidade", popularidade);
		Modulo m = new Modulo(c, 1, "Módulo 1");
		c.getModulos().add(m);
		m.getAulas().add(new Aula(m, 1, "Aula 1"));
		return c;
	}

	private static Categoria categoria() {
		Categoria c = new Categoria("trilhas", 1, Instant.EPOCH);
		c.dados("Trilha", "Trilhas", "", 10, true, Instant.EPOCH);
		return c;
	}

}
