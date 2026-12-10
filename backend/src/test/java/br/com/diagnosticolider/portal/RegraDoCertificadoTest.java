package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.conteudos.CatalogoService.ModuloAvaliado;
import br.com.diagnosticolider.portal.RegraDoCertificado.Avaliacao;
import br.com.diagnosticolider.portal.RegraDoCertificado.Falta;
import br.com.diagnosticolider.portal.RegraDoCertificado.Nota;

/** Quem ganha o certificado: concluir e tirar 7,0 na melhor tentativa de cada módulo com avaliação. */
class RegraDoCertificadoTest {

	private static final Instant CONCLUIU = Instant.parse("2026-12-01T13:00:00Z");

	private static final List<ModuloAvaliado> DOIS_MODULOS = List.of(new ModuloAvaliado(1, "Abrir a conversa"),
			new ModuloAvaliado(2, "Sustentar o desconforto"));

	@Test
	void semAvaliacaoBastaConcluir() {
		Avaliacao a = RegraDoCertificado.avaliar(CONCLUIU, List.of(), List.of());

		assertThat(a.ganhou()).isTrue();
		assertThat(a.cumpriuEm()).isEqualTo(CONCLUIU);
		assertThat(a.faltam()).isEmpty();
	}

	@Test
	void quemNaoConcluiuNaoGanhaMesmoComAsNotas() {
		Avaliacao a = RegraDoCertificado.avaliar(null, DOIS_MODULOS,
				List.of(nota(1, "2026-11-20T10:00:00Z", 9, 10), nota(2, "2026-11-21T10:00:00Z", 8, 10)));

		assertThat(a.concluiu()).isFalse();
		assertThat(a.ganhou()).isFalse();
		assertThat(a.cumpriuEm()).isNull();
	}

	@Test
	void faltaOModuloSemNotaSeteComAMelhorNotaDeleOuNenhuma() {
		Avaliacao a = RegraDoCertificado.avaliar(CONCLUIU, DOIS_MODULOS,
				List.of(nota(1, "2026-11-20T10:00:00Z", 6, 10), nota(1, "2026-11-22T10:00:00Z", 5, 10)));

		assertThat(a.concluiu()).isTrue();
		assertThat(a.ganhou()).isFalse();
		assertThat(a.faltam()).containsExactly(new Falta(1, "Abrir a conversa", 60), new Falta(2, "Sustentar o desconforto", null));
	}

	@Test
	void cumpriuQuandoVeioAPrimeiraNotaSeteDoUltimoModulo() {
		Avaliacao a = RegraDoCertificado.avaliar(CONCLUIU, DOIS_MODULOS,
				List.of(nota(1, "2026-11-20T10:00:00Z", 8, 10), nota(2, "2026-12-03T10:00:00Z", 6, 10),
						nota(2, "2026-12-04T10:00:00Z", 7, 10), nota(2, "2026-12-06T10:00:00Z", 10, 10)));

		assertThat(a.ganhou()).isTrue();
		// A primeira nota 7,0 do módulo 2 veio depois da conclusão: vale a data dela, não a da nota 10.
		assertThat(a.cumpriuEm()).isEqualTo(Instant.parse("2026-12-04T10:00:00Z"));
	}

	@Test
	void notasDeAntesDaConclusaoDeixamAConclusaoComoAData() {
		Avaliacao a = RegraDoCertificado.avaliar(CONCLUIU, DOIS_MODULOS,
				List.of(nota(1, "2026-11-20T10:00:00Z", 7, 10), nota(2, "2026-11-25T10:00:00Z", 3, 3)));

		assertThat(a.cumpriuEm()).isEqualTo(CONCLUIU);
	}

	@Test
	void aNotaTemUmaCasaComoOPortalArredonda() {
		assertThat(RegraDoCertificado.emDecimos(7, 10)).isEqualTo(70);
		assertThat(RegraDoCertificado.emDecimos(2, 3)).isEqualTo(67);
		assertThat(RegraDoCertificado.emDecimos(139, 200)).isEqualTo(70);
		assertThat(RegraDoCertificado.emDecimos(13, 19)).isEqualTo(68);
		assertThat(RegraDoCertificado.emDecimos(5, 0)).isZero();
		// 6,9 não passa; 6,95 arredonda para 7,0 e passa, como no portal.
		assertThat(RegraDoCertificado.avaliar(CONCLUIU, List.of(new ModuloAvaliado(1, "M")), List.of(nota(1, "2026-11-20T10:00:00Z", 69, 100)))
			.ganhou()).isFalse();
		assertThat(RegraDoCertificado.avaliar(CONCLUIU, List.of(new ModuloAvaliado(1, "M")), List.of(nota(1, "2026-11-20T10:00:00Z", 139, 200)))
			.ganhou()).isTrue();
	}

	private static Nota nota(int modulo, String em, int acertos, int total) {
		return new Nota(modulo, Instant.parse(em), acertos, total);
	}

}
