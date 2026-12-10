package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

class ConteudoAdminServiceTest {

	private static final Categoria TRILHAS = new Categoria("trilhas", 1, Instant.EPOCH);

	private static final Categoria PALESTRAS = new Categoria("palestras", 2, Instant.EPOCH);

	@Test
	void enderecoSaiDoNomeSemAcentoNemSimbolo() {
		assertThat(ConteudoAdminService.slugDe("Destrave a sua carreira!")).isEqualTo("destrave-a-sua-carreira");
		assertThat(ConteudoAdminService.slugDe("  Liderança & Comunicação 2.0  ")).isEqualTo("lideranca-comunicacao-2-0");
		assertThat(ConteudoAdminService.slugDe("Ação: o que fazer já?")).isEqualTo("acao-o-que-fazer-ja");
		assertThat(ConteudoAdminService.slugDe("!!!")).isEqualTo("conteudo");
	}

	@Test
	void enderecoLongoParaNos70CaracteresSemHifenNoFim() {
		String slug = ConteudoAdminService.slugDe("Um nome de conteúdo muito comprido para caber inteiro no endereço da página do portal");
		assertThat(slug).hasSizeLessThanOrEqualTo(70).doesNotEndWith("-").startsWith("um-nome-de-conteudo-muito-comprido");
	}

	@Test
	void rascunhoNaoTemPendencia() {
		assertThat(ConteudoAdminService.pendencias(trilha(""), Conteudo.Estado.RASCUNHO)).isEmpty();
	}

	@Test
	void publicarPedeResumoCapaEAulas() {
		assertThat(ConteudoAdminService.pendencias(trilha(""), Conteudo.Estado.PUBLICADO)).containsExactly("o resumo", "a capa", "pelo menos uma aula");
	}

	@Test
	void anunciarComoEmBrevePedeSoResumoECapa() {
		Conteudo c = trilha("Um jeito simples de dar e pedir feedback.");
		c.exemplo("foto-de-exemplo", null);
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.EM_BREVE)).isEmpty();
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).containsExactly("pelo menos uma aula");
	}

	@Test
	void trilhaPedeOVideoDeCadaAulaEAulasEmTodosOsModulos() {
		Conteudo c = trilha("Um jeito simples de dar e pedir feedback.");
		c.exemplo("foto-de-exemplo", null);
		Modulo dar = modulo(c, 1, "Dar feedback");
		aula(dar, 1, "76979871");
		aula(dar, 2, null);
		Modulo pedir = modulo(c, 2, "Pedir feedback");
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).containsExactly("o vídeo de 1 aula", "aulas em todos os módulos");

		aula(pedir, 1, null);
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).containsExactly("o vídeo de 2 aulas");
	}

	@Test
	void trilhaCompletaPodePublicar() {
		Conteudo c = trilha("Um jeito simples de dar e pedir feedback.");
		c.exemplo("foto-de-exemplo", null);
		aula(modulo(c, 1, "Dar feedback"), 1, "76979871");
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).isEmpty();
	}

	@Test
	void oConteudoDeUmVideoSoPedeOVideo() {
		Conteudo c = new Conteudo(PALESTRAS, "A curva da carreira", "a-curva-da-carreira", 2026, Instant.EPOCH, "Teste");
		c.dados("A curva da carreira", "a-curva-da-carreira", "Toda carreira desenha uma curva.", 2026, 1, List.of(), List.of(), List.of(),
				List.of(), null, false, 50, "");
		c.exemplo("foto-de-exemplo", null);
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).containsExactly("pelo menos uma aula");

		aula(modulo(c, 1, "Módulo 1"), 1, null);
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).containsExactly("o vídeo");
	}

	@Test
	void qualquerCategoriaPodeTerMaisDeUmModulo() {
		// Sem a regra antiga da palestra (um vídeo só): a categoria só agrupa.
		Conteudo c = new Conteudo(PALESTRAS, "A curva da carreira", "a-curva-da-carreira", 2026, Instant.EPOCH, "Teste");
		c.dados("A curva da carreira", "a-curva-da-carreira", "Toda carreira desenha uma curva.", 2026, 1, List.of(), List.of(), List.of(),
				List.of(), null, false, 50, "");
		c.exemplo("foto-de-exemplo", null);
		aula(modulo(c, 1, "A curva"), 1, "76979871");
		Modulo vazio = modulo(c, 2, "Perguntas da plateia");
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).containsExactly("aulas em todos os módulos");

		aula(vazio, 1, "76979872");
		assertThat(ConteudoAdminService.pendencias(c, Conteudo.Estado.PUBLICADO)).isEmpty();
	}

	private static Conteudo trilha(String resumo) {
		Conteudo c = new Conteudo(TRILHAS, "Feedback que move", "feedback-que-move", 2026, Instant.EPOCH, "Teste");
		c.dados("Feedback que move", "feedback-que-move", resumo, 2026, 1, List.of(), List.of(), List.of(), List.of(), null, false, 50, "");
		return c;
	}

	private static Modulo modulo(Conteudo c, int ordem, String nome) {
		Modulo m = new Modulo(c, ordem, nome);
		c.getModulos().add(m);
		return m;
	}

	private static void aula(Modulo m, int ordem, String vimeo) {
		Aula a = new Aula(m, ordem, "Aula " + ordem);
		a.dados(ordem, "Aula " + ordem, "", vimeo, null, vimeo == null ? 0 : 62, null);
		m.getAulas().add(a);
	}

}
