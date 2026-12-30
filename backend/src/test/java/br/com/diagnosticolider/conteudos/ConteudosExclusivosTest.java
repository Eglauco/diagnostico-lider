package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.conteudos.ConteudoDtos.AulaDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CatalogoDoPortal;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MaterialFechado;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TituloDoPortal;
import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Acesso;
import tools.jackson.databind.json.JsonMapper;

/** A trava dos conteúdos exclusivos: o que uma conta sem o plano recebe do catálogo. O que sai daqui, qualquer pessoa consegue ver. */
class ConteudosExclusivosTest {

	private static final Acesso GRATUITO = new Acesso(true, false, Set.of());

	private static final Acesso COMPLETO = new Acesso(true, true, Set.of());

	private final ConteudoRepository conteudos = mock(ConteudoRepository.class);

	private final ArquivosDoCatalogo arquivos = mock(ArquivosDoCatalogo.class);

	private final CatalogoService servico = new CatalogoService(conteudos, mock(ColecaoRepository.class), mock(VitrineRepository.class),
			mock(FileiraPersonalizadaRepository.class), arquivos, mock(TemaRepository.class), mock(CategoriaRepository.class));

	private final Conteudo exclusivo = conteudo("fora-do-plato", 10);

	private final Conteudo aberto = conteudo("feedback-que-move", 20);

	@BeforeEach
	void montar() {
		exclusivo.exclusivo(true, Instant.EPOCH);
		when(conteudos.findByEstadoIn(anyCollection())).thenReturn(List.of(exclusivo, aberto));
		when(arquivos.url(anyString())).thenAnswer(i -> "https://arquivos.exemplo.test/" + i.getArgument(0));
	}

	@Test
	void semOPlanoNadaDoExclusivoSaiDoServidor() {
		String tudo = JsonMapper.builder().build().writeValueAsString(servico.catalogo(GRATUITO));

		// Nenhuma aula, nem a primeira: os vídeos (código e chave), os materiais e as perguntas.
		assertThat(tudo).doesNotContain("900011", "codigo11", "roteiro-11.pdf", "900012", "codigo12", "roteiro-12.pdf", "900013", "codigo13",
				"Pergunta do fora-do-plato", "Resposta certa do fora-do-plato");
		// O trailer dele e o que é gratuito continuam inteiros.
		assertThat(tudo).contains("8000010", "900021", "900022", "900023", "roteiro-21.pdf", "Pergunta do feedback-que-move");
	}

	@Test
	void semOPlanoOConteudoContinuaAMostraComAsAulas() {
		TituloDoPortal t = titulo(servico.catalogo(GRATUITO), "fora-do-plato");
		List<AulaDoPortal> aulas = t.modulos().getFirst().aulas();

		assertThat(t.exclusivo()).isTrue();
		assertThat(t.bloqueado()).isTrue();
		assertThat(aulas).extracting(AulaDoPortal::nome).containsExactly("Aula 1", "Aula 2", "Aula 3");
		assertThat(aulas).allSatisfy(a -> {
			assertThat(a.video()).isNull();
			assertThat(a.segundos()).isEqualTo(600);
			assertThat(a.materiais()).isEmpty();
		});
		assertThat(aulas).flatExtracting(AulaDoPortal::materiaisFechados).extracting(MaterialFechado::nome)
			.containsExactly("Roteiro da aula 1", "Roteiro da aula 2", "Roteiro da aula 3");
		assertThat(t.modulos().getFirst().perguntas()).isEmpty();
		assertThat(t.modulos().getFirst().perguntasFechadas()).isEqualTo(1);
		assertThat(t.video()).isNotNull();
	}

	@Test
	void comOPlanoTudoAbreEAMarcaFicaSoParaATelaSaber() {
		TituloDoPortal t = titulo(servico.catalogo(COMPLETO), "fora-do-plato");

		assertThat(t.exclusivo()).isTrue();
		assertThat(t.bloqueado()).isFalse();
		assertThat(t.modulos().getFirst().aulas()).allSatisfy(a -> {
			assertThat(a.video()).isNotNull();
			assertThat(a.materiais()).hasSize(1);
			assertThat(a.materiaisFechados()).isEmpty();
		});
		assertThat(t.modulos().getFirst().perguntas()).hasSize(1);
	}

	/** Quem já tinha começado quando o conteúdo virou exclusivo termina de graça. */
	@Test
	void quemJaTinhaComecadoContinua() {
		CatalogoDoPortal c = servico.catalogo(new Acesso(true, false, Set.of("fora-do-plato")));

		assertThat(titulo(c, "fora-do-plato").bloqueado()).isFalse();
		assertThat(titulo(c, "fora-do-plato").modulos().getFirst().aulas()).allSatisfy(a -> assertThat(a.video()).isNotNull());
	}

	/** Com a chave geral desligada, nenhuma tela fala de plano, nem com conteúdos já marcados no painel. */
	@Test
	void comAChaveDesligadaNinguemPercebe() {
		assertThat(servico.catalogo(Acesso.TUDO).titulos()).allSatisfy(t -> {
			assertThat(t.exclusivo()).isFalse();
			assertThat(t.bloqueado()).isFalse();
			assertThat(t.modulos().getFirst().aulas()).allSatisfy(a -> assertThat(a.video()).isNotNull());
		});
	}

	// ------------------------------------------------------------------ apoio

	private static TituloDoPortal titulo(CatalogoDoPortal c, String slug) {
		return c.titulos().stream().filter(t -> t.id().equals(slug)).findFirst().orElseThrow();
	}

	/** Um módulo com 3 aulas (vídeo e um material em cada uma) e 1 pergunta. */
	private static Conteudo conteudo(String slug, int base) {
		Categoria trilhas = new Categoria("trilhas", 1, Instant.EPOCH);
		Conteudo c = new Conteudo(trilhas, "Conteúdo " + slug, slug, 2026, Instant.EPOCH, "Teste");
		ReflectionTestUtils.setField(c, "id", (long) base);
		ReflectionTestUtils.setField(c, "estado", Conteudo.Estado.PUBLICADO);
		ReflectionTestUtils.setField(c, "trailer", new Video(Provedor.PANDA, "80000" + base, "vz-0a1b2c3d-e4f"));
		Modulo m = new Modulo(c, 1, "Módulo 1");
		for (int n = 1; n <= 3; n++) {
			Aula a = new Aula(m, n, "Aula " + n);
			ReflectionTestUtils.setField(a, "id", (long) base + n);
			a.dados(n, "Aula " + n, "", new Video(Provedor.PANDA, "9000" + (base + n), "codigo" + (base + n)), 600, null);
			a.getMateriais().add(new Material(a, 1, "Roteiro da aula " + n, "roteiro-" + (base + n) + ".pdf", "pdf", 1000, Instant.EPOCH));
			m.getAulas().add(a);
		}
		Pergunta p = new Pergunta(m, 1, "Pergunta do " + slug);
		p.getAlternativas().add(new Alternativa(p, 1, "Resposta certa do " + slug, true));
		m.getPerguntas().add(p);
		c.getModulos().add(m);
		return c;
	}

}
