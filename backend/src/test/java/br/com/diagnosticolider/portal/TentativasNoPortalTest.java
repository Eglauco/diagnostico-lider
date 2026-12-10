package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.AlternativaDoGabarito;
import br.com.diagnosticolider.conteudos.CatalogoService.PerguntaDoGabarito;
import br.com.diagnosticolider.portal.TentativasNoPortal.AlternativaVista;
import br.com.diagnosticolider.portal.TentativasNoPortal.Enviada;
import br.com.diagnosticolider.portal.TentativasNoPortal.Resposta;
import br.com.diagnosticolider.portal.TentativasNoPortal.Resultado;
import br.com.diagnosticolider.portal.TentativasNoPortal.Tentativa;
import br.com.diagnosticolider.portal.TentativasNoPortal.TentativaComRespostas;
import br.com.diagnosticolider.portal.UsoNoPortal.Aparelho;
import tools.jackson.databind.json.JsonMapper;

/** As tentativas das avaliações: corrigidas no servidor, guardadas uma a uma e numeradas módulo a módulo. */
class TentativasNoPortalTest {

	private static final Instant AGORA = Instant.parse("2026-12-08T15:00:00Z");

	private static final List<PerguntaDoGabarito> GABARITO = List.of(
			pergunta("p1", "Qual é o primeiro passo?", "q11", "q10", "q11", "q12"),
			pergunta("p2", "E depois?", "q20", "q20", "q21", "q22"),
			pergunta("p3", "E por fim?", "q31", "q30", "q31", "q32"));

	private final JsonMapper json = JsonMapper.builder().build();

	private final TentativaPortalRepository repositorio = mock(TentativaPortalRepository.class);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final TentativasNoPortal tentativas = new TentativasNoPortal(repositorio, contas, catalogo, json,
			Clock.fixed(AGORA, ZoneOffset.UTC));

	@Test
	void corrigeComOGabaritoDoServidorEGuardaOTempoEOAparelho() {
		UUID chave = UUID.randomUUID();
		when(repositorio.findByContaIdAndChave(7L, chave)).thenReturn(Optional.empty());
		when(catalogo.gabarito("conversas", 2)).thenReturn(GABARITO);
		when(repositorio.countByContaIdAndConteudoAndModulo(7L, "conversas", 2)).thenReturn(1L);

		Resultado resultado = tentativas.registrar(7L, chave, "conversas", 2, 95, Aparelho.CELULAR,
				List.of(new Enviada("p1", "q11", 20),
						// a alternativa de outra pergunta não vale: é erro e não fica gravada
						new Enviada("p2", "q31", 40),
						new Enviada("p3", "q31", 99_999),
						// uma pergunta que não é deste módulo fica de fora
						new Enviada("p9", "q90", 5)));

		assertThat(resultado).isEqualTo(new Resultado(2, 3, 2));
		ArgumentCaptor<TentativaPortal> gravada = ArgumentCaptor.forClass(TentativaPortal.class);
		verify(repositorio).save(gravada.capture());
		TentativaPortal t = gravada.getValue();
		assertThat(t.getContaId()).isEqualTo(7L);
		assertThat(t.getAcertos()).isEqualTo(2);
		assertThat(t.getTotal()).isEqualTo(3);
		assertThat(t.getIniciadaEm()).isEqualTo(AGORA.minusSeconds(95));
		assertThat(t.getTerminadaEm()).isEqualTo(AGORA);
		assertThat(t.getAparelho()).isEqualTo(Aparelho.CELULAR);
		Resposta[] respostas = json.readValue(t.getRespostas(), Resposta[].class);
		assertThat(respostas).extracting(Resposta::pergunta, Resposta::alternativa, Resposta::certa, Resposta::segundos)
			.containsExactly(tuple("p1", "q11", true, 20), tuple("p2", null, false, 40),
					tuple("p3", "q31", true, TentativasNoPortal.MAIOR_TEMPO_POR_PERGUNTA));
		// e a pergunta como o líder viu, para o painel do administrador mostrar mesmo depois que o conteúdo mudar
		assertThat(respostas[0].enunciado()).isEqualTo("Qual é o primeiro passo?");
		assertThat(respostas[0].alternativas()).extracting(AlternativaVista::id, AlternativaVista::texto, AlternativaVista::certa)
			.containsExactly(tuple("q10", "Texto q10", false), tuple("q11", "Texto q11", true), tuple("q12", "Texto q12", false));
		assertThat(respostas[0].explicacao()).isEqualTo("Porque sim.");
	}

	@Test
	void aPerguntaSemRespostaEErroEOTempoDaProvaTemTeto() {
		UUID chave = UUID.randomUUID();
		when(repositorio.findByContaIdAndChave(7L, chave)).thenReturn(Optional.empty());
		when(catalogo.gabarito("conversas", 1)).thenReturn(GABARITO);

		Resultado resultado = tentativas.registrar(7L, chave, "conversas", 1, 86_400, null,
				List.of(new Enviada("p1", "q11", -3)));

		assertThat(resultado).isEqualTo(new Resultado(1, 3, 1));
		ArgumentCaptor<TentativaPortal> gravada = ArgumentCaptor.forClass(TentativaPortal.class);
		verify(repositorio).save(gravada.capture());
		assertThat(gravada.getValue().getIniciadaEm()).isEqualTo(AGORA.minusSeconds(TentativasNoPortal.MAIOR_DURACAO));
		assertThat(gravada.getValue().getAparelho()).isEqualTo(Aparelho.COMPUTADOR);
		assertThat(json.readValue(gravada.getValue().getRespostas(), Resposta[].class)).extracting(Resposta::certa, Resposta::segundos)
			.containsExactly(tuple(true, 0), tuple(false, 0), tuple(false, 0));
	}

	@Test
	void aMesmaChaveDeNovoDevolveOQueJaFoiGravadoSemGravarOutra() {
		UUID chave = UUID.randomUUID();
		TentativaPortal primeira = tentativa(1L, "conversas", 2, AGORA.minusSeconds(7_200), 1);
		TentativaPortal deOutroModulo = tentativa(2L, "conversas", 3, AGORA.minusSeconds(3_600), 3);
		TentativaPortal reenviada = tentativa(3L, "conversas", 2, AGORA.minusSeconds(60), 3);
		when(repositorio.findByContaIdAndChave(7L, chave)).thenReturn(Optional.of(reenviada));
		when(repositorio.findByContaIdInOrderByTerminadaEmAscIdAsc(List.of(7L)))
			.thenReturn(List.of(primeira, deOutroModulo, reenviada));

		assertThat(tentativas.registrar(7L, chave, "conversas", 2, 30, Aparelho.COMPUTADOR, List.of()))
			.isEqualTo(new Resultado(3, 3, 2));
		verify(repositorio, never()).save(any());
		verify(catalogo, never()).gabarito(anyString(), anyInt());
	}

	@Test
	void umaAvaliacaoQueSaiuDoPortalNaoGravaNada() {
		UUID chave = UUID.randomUUID();
		when(repositorio.findByContaIdAndChave(7L, chave)).thenReturn(Optional.empty());
		when(catalogo.gabarito("rascunho", 1)).thenReturn(List.of());

		assertThatThrownBy(() -> tentativas.registrar(7L, chave, "rascunho", 1, 30, Aparelho.CELULAR,
				List.of(new Enviada("p1", "q11", 20))))
			.isInstanceOf(NaoEncontradoException.class);
		verify(repositorio, never()).save(any());
	}

	@Test
	void oPainelLeAsTentativasNumeradasModuloAModuloSoDeContasAtivas() {
		ContaPortal ana = conta(7L, "ana@valenorte.example", true);
		ContaPortal saiu = conta(8L, "saiu@valenorte.example", false);
		when(contas.findByEmailIn(Set.of("ana@valenorte.example", "saiu@valenorte.example"))).thenReturn(List.of(ana, saiu));
		TentativaPortal t1 = tentativa(1L, "conversas", 1, AGORA.minusSeconds(9_000), 1);
		TentativaPortal t2 = tentativa(2L, "conversas", 2, AGORA.minusSeconds(6_000), 3);
		TentativaPortal t3 = tentativa(3L, "conversas", 1, AGORA.minusSeconds(3_000), 3);
		when(repositorio.findByContaIdInOrderByTerminadaEmAscIdAsc(Set.of(7L))).thenReturn(List.of(t1, t2, t3));

		Map<String, List<Tentativa>> porEmail = tentativas
			.dosEmails(List.of(" Ana@ValeNorte.example", "saiu@valenorte.example", " "));

		assertThat(porEmail).containsOnlyKeys("ana@valenorte.example");
		assertThat(porEmail.get("ana@valenorte.example"))
			.extracting(Tentativa::conteudo, Tentativa::modulo, Tentativa::numero, Tentativa::acertos)
			.containsExactly(tuple("conversas", 1, 1, 1), tuple("conversas", 2, 1, 3), tuple("conversas", 1, 2, 3));
		assertThat(tentativas.dosEmails(List.of(" "))).isEmpty();
	}

	@Test
	void oPainelDoAdministradorLeAsRespostasEAsAntigasGanhamOTextoDeHojeSemMudarACorrecao() {
		when(contas.findByEmailIn(Set.of("ana@valenorte.example"))).thenReturn(List.of(conta(7L, "ana@valenorte.example", true)));
		// de antes de guardar a pergunta: acertou a p1, errou a p2 marcando a que hoje é a certa e a p9 saiu do conteúdo
		TentativaPortal antiga = tentativa(1L, "conversas", 2, AGORA.minusSeconds(7_200), 1);
		ReflectionTestUtils.setField(antiga, "respostas", "[{\"pergunta\":\"p1\",\"alternativa\":\"q11\",\"certa\":true,\"segundos\":20},"
				+ "{\"pergunta\":\"p2\",\"alternativa\":\"q20\",\"certa\":false,\"segundos\":5},"
				+ "{\"pergunta\":\"p9\",\"alternativa\":null,\"certa\":false,\"segundos\":0}]");
		// a de hoje, com a pergunta guardada junto (o conteúdo mudou depois)
		TentativaPortal nova = tentativa(2L, "conversas", 2, AGORA.minusSeconds(60), 0);
		ReflectionTestUtils.setField(nova, "respostas", json.writeValueAsString(List.of(new Resposta("p1", "q10", false, 8, "Como era",
				List.of(new AlternativaVista("q10", "Antes", false), new AlternativaVista("q11", "Certa antes", true)), "Explicação antes"))));
		when(repositorio.findByContaIdInOrderByTerminadaEmAscIdAsc(Set.of(7L))).thenReturn(List.of(antiga, nova));
		when(catalogo.perguntasDos(Set.of("conversas"))).thenReturn(Map.of("p1", GABARITO.get(0), "p2", GABARITO.get(1)));

		List<TentativaComRespostas> detalhe = tentativas.doEmailNoDetalhe(" Ana@ValeNorte.example");

		assertThat(detalhe).extracting(d -> d.tentativa().numero()).containsExactly(1, 2);
		List<Resposta> antigas = detalhe.get(0).respostas();
		assertThat(antigas).extracting(Resposta::enunciado).containsExactly("Qual é o primeiro passo?", "E depois?", null);
		// acertou: a certa é a que marcou
		assertThat(antigas.get(0).alternativas()).extracting(AlternativaVista::certa).containsExactly(false, true, false);
		// errou marcando a que hoje é a certa: não se sabe mais qual era
		assertThat(antigas.get(1).alternativas()).extracting(AlternativaVista::certa).containsExactly(false, false, false);
		assertThat(antigas.get(2).alternativas()).isNull();
		// a nova fica como o líder viu
		Resposta comoViu = detalhe.get(1).respostas().get(0);
		assertThat(comoViu.enunciado()).isEqualTo("Como era");
		assertThat(comoViu.alternativas()).extracting(AlternativaVista::texto).containsExactly("Antes", "Certa antes");
		assertThat(comoViu.explicacao()).isEqualTo("Explicação antes");
		assertThat(tentativas.doEmailNoDetalhe("outra@valenorte.example")).isEmpty();
	}

	@Test
	void oPainelDeUmConteudoLeSoAsTentativasDeleEAsRespostasSoDaPrimeiraDeCadaModulo() {
		when(contas.findByEmailIn(Set.of("ana@valenorte.example"))).thenReturn(List.of(conta(7L, "ana@valenorte.example", true)));
		TentativaPortal primeira = tentativa(1L, "conversas", 1, AGORA.minusSeconds(7_200), 1);
		ReflectionTestUtils.setField(primeira, "respostas", json.writeValueAsString(List.of(new Resposta("p1", "q10", false, 8, "Como era",
				List.of(new AlternativaVista("q10", "Antes", false), new AlternativaVista("q11", "Certa", true)), null))));
		TentativaPortal deOutro = tentativa(2L, "feedback", 1, AGORA.minusSeconds(3_600), 2);
		TentativaPortal segunda = tentativa(3L, "conversas", 1, AGORA.minusSeconds(60), 3);
		when(repositorio.findByContaIdInOrderByTerminadaEmAscIdAsc(Set.of(7L))).thenReturn(List.of(primeira, deOutro, segunda));

		assertThat(tentativas.noConteudo(List.of(" Ana@ValeNorte.example"), "conversas").get("ana@valenorte.example"))
			.extracting(Tentativa::numero, Tentativa::acertos)
			.containsExactly(tuple(1, 1), tuple(2, 3));
		List<TentativaComRespostas> primeiras = tentativas.primeirasNoConteudo(List.of(" Ana@ValeNorte.example"), "conversas")
			.get("ana@valenorte.example");
		assertThat(primeiras).extracting(t -> t.tentativa().numero()).containsExactly(1);
		assertThat(primeiras.get(0).respostas()).extracting(Resposta::pergunta, Resposta::enunciado).containsExactly(tuple("p1", "Como era"));
		// quem não fez avaliação do conteúdo fica de fora
		assertThat(tentativas.noConteudo(List.of(" Ana@ValeNorte.example"), "outro")).isEmpty();
		assertThat(tentativas.primeirasNoConteudo(List.of(" Ana@ValeNorte.example"), "outro")).isEmpty();
	}

	private static PerguntaDoGabarito pergunta(String id, String enunciado, String certa, String... alternativas) {
		return new PerguntaDoGabarito(id, enunciado,
				Arrays.stream(alternativas).map(a -> new AlternativaDoGabarito(a, "Texto " + a, a.equals(certa))).toList(), "Porque sim.");
	}

	private static TentativaPortal tentativa(Long id, String conteudo, int modulo, Instant terminadaEm, int acertos) {
		TentativaPortal t = new TentativaPortal(7L, UUID.randomUUID(), conteudo, modulo, terminadaEm.minusSeconds(120),
				terminadaEm, acertos, 3, Aparelho.CELULAR, "[]");
		ReflectionTestUtils.setField(t, "id", id);
		return t;
	}

	private static ContaPortal conta(Long id, String email, boolean ativa) {
		ContaPortal c = new ContaPortal(email, "Líder", "hash", AGORA);
		ReflectionTestUtils.setField(c, "id", id);
		ReflectionTestUtils.setField(c, "ativa", ativa);
		return c;
	}

}
