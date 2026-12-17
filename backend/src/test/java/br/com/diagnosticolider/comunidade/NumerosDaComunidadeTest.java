package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.VALE;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.comunidade.NumerosDaComunidade.ComunidadeDaEmpresa;
import br.com.diagnosticolider.comunidade.NumerosDaComunidade.ConteudoConversado;
import br.com.diagnosticolider.comunidade.NumerosDaComunidade.Mes;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.rh.AcessoRhService;

/** Os números da comunidade no Portal do Gestor: o mês de Brasília, só a partir de 5 e os conteúdos mais conversados. */
class NumerosDaComunidadeTest {

	/** 1º de dezembro de 2026, 0h em Brasília. */
	private static final Instant DEZEMBRO = Instant.parse("2026-12-01T03:00:00Z");

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final ConsultasDosNumeros numeros = mock(ConsultasDosNumeros.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final EmpresaRepository empresas = mock(EmpresaRepository.class);

	private final NumerosDaComunidade numerosDaComunidade = new NumerosDaComunidade(consultas, numeros, catalogo, empresas,
			Clock.fixed(AGORA, ZoneOffset.UTC));

	@Test
	void oMesVaiDoDia1AMeiaNoiteDeBrasiliaAteAgora() {
		assertThat(NumerosDaComunidade.mes(AGORA)).isEqualTo(new Mes("dezembro de 2026", DEZEMBRO, AGORA));
		// 30/11, 23h59 em Brasília (já 1º/12 em UTC): ainda novembro.
		Instant fimDeNovembro = Instant.parse("2026-12-01T02:59:59Z");
		assertThat(NumerosDaComunidade.mes(fimDeNovembro))
			.isEqualTo(new Mes("novembro de 2026", Instant.parse("2026-11-01T03:00:00Z"), fimDeNovembro));
		assertThat(NumerosDaComunidade.mes(DEZEMBRO)).isEqualTo(new Mes("dezembro de 2026", DEZEMBRO, DEZEMBRO));
		Instant janeiro = Instant.parse("2027-01-01T03:00:00Z");
		assertThat(NumerosDaComunidade.mes(janeiro)).isEqualTo(new Mes("janeiro de 2027", janeiro, janeiro));
	}

	@Test
	void cadaNumeroSoAPartirDe5ESoNoMesDaComunidadeDaEmpresa() {
		when(empresas.existsById(12L)).thenReturn(true);
		when(consultas.lideres(VALE)).thenReturn(5L);
		when(numeros.ativos(VALE, DEZEMBRO, AGORA)).thenReturn(4L);
		when(numeros.conversas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 12, 4 });
		when(numeros.perguntas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 5, 3 });
		Map<String, Long> porConteudo = new LinkedHashMap<>();
		porConteudo.put("reunioes-que-rendem", 9L);
		porConteudo.put("feedback-que-move", 7L);
		porConteudo.put("conteudo-apagado", 6L);
		porConteudo.put("delegar-sem-medo", 5L);
		porConteudo.put("a-curva-da-carreira", 5L);
		porConteudo.put("conversas-dificeis", 5L);
		when(numeros.conversasPorConteudo(VALE, DEZEMBRO, AGORA, 5)).thenReturn(porConteudo);
		when(catalogo.nomes(porConteudo.keySet())).thenReturn(Map.of("reunioes-que-rendem", "Reuniões que rendem", "feedback-que-move",
				"Feedback que move", "delegar-sem-medo", "Delegar sem medo", "a-curva-da-carreira", "A curva da carreira",
				"conversas-dificeis", "Conversas difíceis"));

		ComunidadeDaEmpresa c = numerosDaComunidade.daEmpresa(12L);

		assertThat(c).isEqualTo(new ComunidadeDaEmpresa("dezembro de 2026", 5, null, 12, null, 5, null,
				List.of(new ConteudoConversado("Reuniões que rendem", 9), new ConteudoConversado("Feedback que move", 7),
						new ConteudoConversado("A curva da carreira", 5), new ConteudoConversado("Conversas difíceis", 5),
						new ConteudoConversado("Delegar sem medo", 5))));
	}

	@Test
	void comMenosDe5LideresNaComunidadeNenhumNumeroAparece() {
		when(empresas.existsById(12L)).thenReturn(true);
		when(consultas.lideres(VALE)).thenReturn(4L);
		when(numeros.conversas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 17, 9 });
		when(numeros.perguntas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 6, 5 });

		ComunidadeDaEmpresa c = numerosDaComunidade.daEmpresa(12L);

		assertThat(c).isEqualTo(new ComunidadeDaEmpresa("dezembro de 2026", null, null, null, null, null, null, List.of()));
		verifyNoInteractions(numeros, catalogo);
	}

	@Test
	void comunidadeVaziaNaoMostraNumeroNenhum() {
		when(empresas.existsById(12L)).thenReturn(true);
		when(numeros.conversas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 0, 0 });
		when(numeros.perguntas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 0, 0 });
		when(numeros.conversasPorConteudo(VALE, DEZEMBRO, AGORA, 5)).thenReturn(Map.of());

		ComunidadeDaEmpresa c = numerosDaComunidade.daEmpresa(12L);

		assertThat(c).isEqualTo(new ComunidadeDaEmpresa("dezembro de 2026", null, null, null, null, null, null, List.of()));
		verifyNoInteractions(catalogo);
	}

	@Test
	void osMaisConversadosSoComCincoOuMaisEAteCinco() {
		Map<String, Long> porConteudo = new LinkedHashMap<>();
		porConteudo.put("um", 4L);
		porConteudo.put("dois", 8L);
		porConteudo.put("tres", 6L);
		porConteudo.put("quatro", 6L);
		porConteudo.put("cinco", 7L);
		porConteudo.put("seis", 5L);
		porConteudo.put("sete", 5L);
		Map<String, String> nomes = Map.of("um", "Um", "dois", "Dois", "tres", "Três", "quatro", "Quatro", "cinco", "Cinco", "seis", "Seis",
				"sete", "Sete");

		assertThat(NumerosDaComunidade.maisConversados(porConteudo, nomes)).containsExactly(new ConteudoConversado("Dois", 8),
				new ConteudoConversado("Cinco", 7), new ConteudoConversado("Quatro", 6), new ConteudoConversado("Três", 6),
				new ConteudoConversado("Seis", 5));
	}

	@Test
	void empresaQueNaoExisteE404() {
		Throwable e = catchThrowable(() -> numerosDaComunidade.daEmpresa(99L));

		assertThat(e).isInstanceOf(NaoEncontradoException.class);
		verifyNoInteractions(numeros, consultas);
	}

	@Test
	void oGestorSoVeAEmpresaQueAcompanha() {
		ComunidadeNoDesenvolvimentoController controller = new ComunidadeNoDesenvolvimentoController(numerosDaComunidade);
		AcessoRhService.Gestor gestor = new AcessoRhService.Gestor(1L, "gestor@exemplo.test",
				List.of(new AcessoRhService.EmpresaDoGestor(12L, "Vale Norte", "vale-norte")), false, false);

		assertThat(catchThrowable(() -> controller.doGestor(7L, gestor))).isInstanceOf(NaoEncontradoException.class);
		verifyNoInteractions(empresas, numeros);

		when(empresas.existsById(12L)).thenReturn(true);
		when(numeros.conversas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 0, 0 });
		when(numeros.perguntas(VALE, DEZEMBRO, AGORA)).thenReturn(new long[] { 0, 0 });
		when(numeros.conversasPorConteudo(VALE, DEZEMBRO, AGORA, 5)).thenReturn(Map.of());
		assertThat(controller.doGestor(12L, gestor).mes()).isEqualTo("dezembro de 2026");
		verify(empresas).existsById(12L);
		verify(empresas, never()).existsById(7L);
	}

}
