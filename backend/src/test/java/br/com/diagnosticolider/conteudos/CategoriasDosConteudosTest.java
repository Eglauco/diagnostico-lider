package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaPedido;

/** As categorias dos conteúdos no painel: o endereço, os nomes sem repetir, apagar só a vazia e a ordem. */
class CategoriasDosConteudosTest {

	private final CategoriaRepository categorias = mock(CategoriaRepository.class);

	private final ConteudoRepository conteudos = mock(ConteudoRepository.class);

	private final VitrineRepository vitrines = mock(VitrineRepository.class);

	private final Vitrine vitrine = new Vitrine();

	private final CategoriaAdminService servico = new CategoriaAdminService(categorias, conteudos, vitrines);

	CategoriasDosConteudosTest() {
		when(vitrines.findById(Vitrine.UNICA)).thenReturn(Optional.of(vitrine));
		when(categorias.save(any())).thenAnswer(i -> i.getArgument(0));
	}

	@Test
	void oEnderecoSaiDoPluralEFogeDoQueOPortalJaUsa() {
		when(categorias.existsBySlug("trilhas")).thenReturn(true);

		assertThat(servico.slugLivre("Formações rápidas")).isEqualTo("formacoes-rapidas");
		assertThat(servico.slugLivre("Trilhas")).isEqualTo("trilhas-2");
		assertThat(servico.slugLivre("Mentores")).isEqualTo("mentores-2");
		assertThat(servico.slugLivre("Em alta")).isEqualTo("em-alta-2");
	}

	@Test
	void naoRepeteONomeNemOPlural() {
		Categoria trilhas = categoria(1L, "trilhas", "Trilha", "Trilhas");
		when(categorias.findFirstByNomeIgnoreCase("trilha")).thenReturn(Optional.of(trilhas));
		when(categorias.findFirstByPluralIgnoreCase("trilhas")).thenReturn(Optional.of(trilhas));

		assertThatThrownBy(() -> servico.criar(new CategoriaPedido("trilha", "Trilhas curtas", "", 100, true)))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Já existe a categoria Trilhas");
		assertThatThrownBy(() -> servico.criar(new CategoriaPedido("Trilha curta", " trilhas ", "", 100, true)))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Já existe a categoria Trilhas");
		verify(categorias, never()).save(any());
	}

	@Test
	void soApagaACategoriaVaziaETiraAFileiraDelaDaHome() {
		Categoria palestras = categoria(2L, "palestras", "Palestra", "Palestras");
		when(categorias.findById(2L)).thenReturn(Optional.of(palestras));
		when(conteudos.countByCategoria(palestras)).thenReturn(9L);

		assertThatThrownBy(() -> servico.apagar(2L))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Há 9 conteúdos nesta categoria");
		verify(categorias, never()).delete(any());

		when(conteudos.countByCategoria(palestras)).thenReturn(0L);
		vitrine.dados(null, "", List.of("TOP10", "CATEGORIA:palestras", "CATEGORIA:trilhas"), Instant.EPOCH);
		servico.apagar(2L);

		verify(categorias).delete(palestras);
		assertThat(vitrine.getFileiras()).containsExactly("TOP10", "CATEGORIA:trilhas");
	}

	@Test
	void aOrdemNovaVemDosIdsEAsQueFaltamVaoParaOFim() {
		Categoria trilhas = categoria(1L, "trilhas", "Trilha", "Trilhas");
		Categoria palestras = categoria(2L, "palestras", "Palestra", "Palestras");
		Categoria workshops = categoria(3L, "workshops", "Workshop", "Workshops");
		when(categorias.findAllByOrderByPosicaoAscIdAsc()).thenReturn(List.of(trilhas, palestras, workshops));

		servico.ordenar(List.of(3L, 1L));

		assertThat(List.of(workshops.getPosicao(), trilhas.getPosicao(), palestras.getPosicao())).containsExactly(1, 2, 3);
	}

	private static Categoria categoria(Long id, String slug, String nome, String plural) {
		Categoria c = new Categoria(slug, id.intValue(), Instant.EPOCH);
		c.dados(nome, plural, "", 100, true, Instant.EPOCH);
		ReflectionTestUtils.setField(c, "id", id);
		return c;
	}

}
