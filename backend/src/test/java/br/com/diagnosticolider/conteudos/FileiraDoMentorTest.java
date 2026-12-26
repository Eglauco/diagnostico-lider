package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VitrinePedido;

/** A fileira de um mentor na home (MENTOR:{id}): os conteúdos em que ele ensina. */
class FileiraDoMentorTest {

	private final MentorRepository mentores = mock(MentorRepository.class);

	private final VitrineRepository vitrines = mock(VitrineRepository.class);

	private final Vitrine vitrine = new Vitrine();

	private final VitrineAdminService servico = new VitrineAdminService(mock(ConteudoRepository.class), mentores, mock(ColecaoRepository.class), vitrines,
			mock(FileiraPersonalizadaRepository.class), mock(ArquivosDoCatalogo.class), mock(QuemEsta.class), mock(TemaRepository.class),
			mock(CategoriaRepository.class), mock(AcessoNoCadastro.class));

	FileiraDoMentorTest() {
		when(vitrines.findById(Vitrine.UNICA)).thenReturn(Optional.of(vitrine));
	}

	@Test
	void codigoDoMentorNaLista() {
		assertThat(VitrineAdminService.idDoMentor("MENTOR:3")).isEqualTo(3L);
		assertThat(VitrineAdminService.idDoMentor("MENTOR:")).isNull();
		assertThat(VitrineAdminService.idDoMentor("MENTOR:ale-prates")).isNull();
		assertThat(VitrineAdminService.idDoMentor("FILEIRA:3")).isNull();
		assertThat(VitrineAdminService.idDoMentor("ORIGINAIS")).isNull();
		assertThat(VitrineAdminService.idDoMentor(null)).isNull();
	}

	@Test
	void salvaAFileiraDeUmMentorQueExiste() {
		when(mentores.findAll()).thenReturn(List.of(mentor(3L, "Beatriz Nogueira"), mentor(7L, "Paulo Lima")));

		var home = servico.salvarVitrine(new VitrinePedido(null, "", List.of("TOP10", "MENTOR:3", " MENTOR:007 ", "MENTOR:3"), List.of()));

		// O código fica no formato da lista (sem zero à esquerda) e não se repete.
		assertThat(home.fileiras()).containsExactly("TOP10", "MENTOR:3", "MENTOR:7");
		assertThat(vitrine.getFileiras()).containsExactly("TOP10", "MENTOR:3", "MENTOR:7");
	}

	@Test
	void mentorQueNaoExisteMaisNaoEntra() {
		when(mentores.findAll()).thenReturn(List.of(mentor(3L, "Beatriz Nogueira")));
		vitrine.dados(null, "", List.of("TOP10"), Instant.EPOCH);

		assertThatThrownBy(() -> servico.salvarVitrine(new VitrinePedido(null, "", List.of("TOP10", "MENTOR:9"), List.of())))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("não existe mais");
		assertThatThrownBy(() -> servico.salvarVitrine(new VitrinePedido(null, "", List.of("MENTOR:beatriz"), List.of())))
			.isInstanceOf(RegraNegocioException.class);
		assertThat(vitrine.getFileiras()).containsExactly("TOP10");
	}

	@Test
	void apagarOMentorTiraAFileiraDeleDaHome() {
		Mentor beatriz = mentor(3L, "Beatriz Nogueira");
		when(mentores.findById(3L)).thenReturn(Optional.of(beatriz));
		vitrine.dados(null, "", List.of("CONTINUAR", "MENTOR:3", "MENTOR:7", "ORIGINAIS"), Instant.EPOCH);

		servico.apagarMentor(3L);

		assertThat(vitrine.getFileiras()).containsExactly("CONTINUAR", "MENTOR:7", "ORIGINAIS");
		verify(mentores).delete(beatriz);
	}

	@Test
	void naLeituraDoPainelSaiAFileiraDeUmMentorApagado() {
		when(mentores.findAll()).thenReturn(List.of(mentor(7L, "Paulo Lima")));
		vitrine.dados(null, "", List.of("MENTOR:3", "TOP10", "MENTOR:7"), Instant.EPOCH);

		assertThat(servico.vitrineDto().fileiras()).containsExactly("TOP10", "MENTOR:7");
	}

	@Test
	void noPortalAFileiraDoMentorSoVaiComConteudoAMostra() {
		List<String> home = List.of("CONTINUAR", "MENTOR:3", "COLECAO:rota-da-ascensao", "MENTOR:9", "FILEIRA:1", "TEMA:Carreira", "ORIGINAIS",
				"CATEGORIA:trilhas", "CATEGORIA:apagada");

		assertThat(CatalogoService.fileirasDoPortal(home, Set.of("rota-da-ascensao"), Set.of("FILEIRA:1"), Set.of(3L), Set.of("trilhas")))
			.containsExactly("CONTINUAR", "MENTOR:3", "COLECAO:rota-da-ascensao", "FILEIRA:1", "TEMA:Carreira", "ORIGINAIS", "CATEGORIA:trilhas");
		assertThat(CatalogoService.fileirasDoPortal(home, Set.of(), Set.of(), Set.of(), Set.of())).containsExactly("CONTINUAR", "TEMA:Carreira",
				"ORIGINAIS");
	}

	private static Mentor mentor(Long id, String nome) {
		Mentor m = new Mentor(nome, Instant.EPOCH);
		ReflectionTestUtils.setField(m, "id", id);
		return m;
	}

}
