package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.BeanUtils;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.DimensaoDoTema;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VitrinePedido;
import br.com.diagnosticolider.questionario.Dimensao;

/** Os temas do painel: renomear e apagar chegam aos conteúdos e à home, que só guardam temas que existem. */
class TemasDoPortalTest {

	private final TemaRepository temas = mock(TemaRepository.class);

	private final ConteudoRepository conteudos = mock(ConteudoRepository.class);

	private final VitrineRepository vitrines = mock(VitrineRepository.class);

	private final DimensoesDoDiagnostico dimensoes = mock(DimensoesDoDiagnostico.class);

	private final Vitrine vitrine = new Vitrine();

	private final TemaAdminService servico = new TemaAdminService(temas, conteudos, vitrines, dimensoes);

	TemasDoPortalTest() {
		when(vitrines.findById(Vitrine.UNICA)).thenReturn(Optional.of(vitrine));
		when(temas.findFirstByNomeIgnoreCase(any())).thenReturn(Optional.empty());
		// Como o banco devolve: a versão mais nova do questionário primeiro (a 1 tinha outro nome para Visibilidade).
		when(dimensoes.findAll(any(Sort.class))).thenReturn(List.of(dimensao(15L, "VISIBILIDADE", "Visibilidade", 3),
				dimensao(14L, "DIRECAO", "Direção", 1), dimensao(13L, "DESENVOLVIMENTO", "Desenvolvimento", 2),
				dimensao(3L, "VISIBILIDADE", "Visibilidade antiga", 3)));
	}

	@Test
	void soFicamOsTemasQueExistemEscritosComoNoPainel() {
		List<Tema> existentes = List.of(tema(1L, "Carreira", null), tema(2L, "Gestão de pessoas", null));

		assertThat(TemaAdminService.soOsQueExistem(List.of(" carreira ", "Inventado", "GESTÃO  DE PESSOAS", "Carreira"), existentes, 6))
			.containsExactly("Carreira", "Gestão de pessoas");
		assertThat(TemaAdminService.soOsQueExistem(List.of("Carreira", "Gestão de pessoas"), existentes, 1)).containsExactly("Carreira");
		assertThat(TemaAdminService.soOsQueExistem(null, existentes, 6)).isEmpty();
	}

	@Test
	void renomearTrocaONomeNosConteudosENaFileiraDaHome() {
		Tema produtividade = tema(5L, "Produtividade", "DESENVOLVIMENTO");
		when(temas.findById(5L)).thenReturn(Optional.of(produtividade));
		Conteudo agenda = conteudo("a-agenda-do-lider", "Produtividade", "Carreira");
		Conteudo conversas = conteudo("conversas-dificeis", "Comunicação");
		when(conteudos.findAll()).thenReturn(List.of(agenda, conversas));
		vitrine.dados(null, "", List.of("TOP10", "TEMA:Produtividade", "ORIGINAIS"), Instant.EPOCH);

		var salvo = servico.atualizar(5L, new TemaPedido("  Gestão   do tempo ", "Horas de volta na sua semana", "DESENVOLVIMENTO"));

		assertThat(salvo.nome()).isEqualTo("Gestão do tempo");
		assertThat(salvo.nomeNaHome()).isEqualTo("Horas de volta na sua semana");
		assertThat(salvo.conteudos()).isEqualTo(1);
		assertThat(salvo.naHome()).isTrue();
		assertThat(agenda.getTemas()).containsExactly("Gestão do tempo", "Carreira");
		assertThat(conversas.getTemas()).containsExactly("Comunicação");
		assertThat(vitrine.getFileiras()).containsExactly("TOP10", "TEMA:Gestão do tempo", "ORIGINAIS");
	}

	@Test
	void apagarTiraOTemaDosConteudosEAFileiraDaHome() {
		Tema influencia = tema(7L, "Influência", "VISIBILIDADE");
		when(temas.findById(7L)).thenReturn(Optional.of(influencia));
		Conteudo conteudo = conteudo("influencia-sem-cargo", "Influência", "Visibilidade");
		when(conteudos.findAll()).thenReturn(List.of(conteudo));
		vitrine.dados(null, "", List.of("TEMA:Influência", "TOP10"), Instant.EPOCH);

		servico.apagar(7L);

		assertThat(conteudo.getTemas()).containsExactly("Visibilidade");
		assertThat(vitrine.getFileiras()).containsExactly("TOP10");
		verify(temas).delete(influencia);
	}

	@Test
	void nomeRepetidoNaoEntraMasOProprioTemaPodeMudarAsMaiusculas() {
		Tema carreira = tema(1L, "carreira", "DIRECAO");
		when(temas.findFirstByNomeIgnoreCase("Carreira")).thenReturn(Optional.of(carreira));
		when(temas.findById(1L)).thenReturn(Optional.of(carreira));
		Conteudo conteudo = conteudo("fora-do-plato", "carreira");
		when(conteudos.findAll()).thenReturn(List.of(conteudo));

		assertThatThrownBy(() -> servico.criar(new TemaPedido("Carreira", "", null)))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("Já existe o tema carreira");

		servico.atualizar(1L, new TemaPedido("Carreira", "Carreira", "DIRECAO"));

		assertThat(carreira.getNome()).isEqualTo("Carreira");
		// O título igual ao nome não vale como título próprio.
		assertThat(carreira.getNomeNaHome()).isEmpty();
		assertThat(conteudo.getTemas()).containsExactly("Carreira");
	}

	@Test
	void dimensaoQueNaoExisteNoDiagnosticoNaoEntra() {
		assertThatThrownBy(() -> servico.criar(new TemaPedido("Finanças", "", "FINANCAS")))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("dimensão não existe");
	}

	@Test
	void asDimensoesVemUmaPorCodigoNaOrdemDoDiagnostico() {
		assertThat(servico.dimensoes()).extracting(DimensaoDoTema::nome).containsExactly("Direção", "Desenvolvimento", "Visibilidade");
	}

	@Test
	void aListaVemPelaDimensaoDepoisPeloNome() {
		List<Tema> lista = TemaAdminService.ordenados(List.of(tema(1L, "Visibilidade", "VISIBILIDADE"), tema(2L, "Ética", null),
				tema(3L, "Estratégia", "DIRECAO"), tema(4L, "Carreira", "DIRECAO"), tema(5L, "Autoconhecimento", "DESENVOLVIMENTO")),
				servico.dimensoes());

		assertThat(lista).extracting(Tema::getNome).containsExactly("Carreira", "Estratégia", "Autoconhecimento", "Visibilidade", "Ética");
	}

	@Test
	void aHomeSoGuardaAFileiraDeUmTemaQueExiste() {
		VitrineAdminService home = new VitrineAdminService(conteudos, mock(MentorRepository.class), mock(ColecaoRepository.class), vitrines,
				mock(FileiraPersonalizadaRepository.class), mock(ArquivosDoCatalogo.class), mock(QuemEsta.class), temas,
				mock(CategoriaRepository.class), mock(AcessoNoCadastro.class));
		when(temas.findAll()).thenReturn(List.of(tema(1L, "Carreira", "DIRECAO")));

		assertThat(home.salvarVitrine(new VitrinePedido(null, "", List.of("TEMA:carreira", "TOP10"), List.of())).fileiras())
			.containsExactly("TEMA:Carreira", "TOP10");
		assertThatThrownBy(() -> home.salvarVitrine(new VitrinePedido(null, "", List.of("TEMA:Finanças"), List.of())))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("não existe mais");
		assertThat(vitrine.getFileiras()).containsExactly("TEMA:Carreira", "TOP10");
	}

	private static Tema tema(Long id, String nome, String dimensao) {
		Tema t = new Tema(Instant.EPOCH);
		t.dados(nome, "", dimensao, Instant.EPOCH);
		ReflectionTestUtils.setField(t, "id", id);
		return t;
	}

	private static Conteudo conteudo(String slug, String... temas) {
		Conteudo c = new Conteudo(new Categoria("trilhas", 1, Instant.EPOCH), slug, slug, 2026, Instant.EPOCH, "Teste");
		c.dados(slug, slug, "", 2026, 1, List.of(temas), List.of(), List.of(), List.of(), null, false, 0);
		return c;
	}

	private static Dimensao dimensao(Long id, String codigo, String nome, int ordem) {
		Dimensao d = BeanUtils.instantiateClass(Dimensao.class);
		ReflectionTestUtils.setField(d, "id", id);
		ReflectionTestUtils.setField(d, "codigo", codigo);
		ReflectionTestUtils.setField(d, "nome", nome);
		ReflectionTestUtils.setField(d, "ordem", ordem);
		return d;
	}

}
