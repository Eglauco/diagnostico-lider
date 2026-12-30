package br.com.diagnosticolider.revisores;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;

import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade;
import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade.Elenco;
import br.com.diagnosticolider.mensagens.DemonstracaoDasMensagens;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.ComAulas;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Conta;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Guardada;

/** Quem é quem na demonstração: a conta dos revisores é de um líder que também é mentor, e quem responde a ela é um colega. */
class MontadorDaDemonstracaoTest {

	private static final Instant AGORA = Instant.parse("2026-12-10T15:00:00Z");

	private static final Demonstracao TEXTOS = Demonstracao.ler();

	private static final Guardada GUARDADA = new Guardada(TEXTOS.conta().email(), TEXTOS.conta().nome(), "hash", "123456", null, null, null, null);

	private final DemonstracaoDoPortal portal = mock(DemonstracaoDoPortal.class);

	private final DemonstracaoDaComunidade comunidade = mock(DemonstracaoDaComunidade.class);

	private final DemonstracaoDasMensagens mensagens = mock(DemonstracaoDasMensagens.class);

	private final MontadorDaDemonstracao montador = new MontadorDaDemonstracao(portal, comunidade, mensagens, mock(PasswordEncoder.class));

	/** As contas que o portal criou, pelo e-mail. */
	private final Map<String, Conta> criadas = new HashMap<>();

	private static String email(String chave) {
		return TEXTOS.colegas().stream().filter(c -> c.chave().equals(chave)).findFirst().orElseThrow().email();
	}

	@BeforeEach
	void montar() {
		when(portal.criar(any())).thenAnswer(i -> {
			Conta c = i.getArgument(0);
			criadas.put(c.email(), c);
			return 100L + criadas.size();
		});
		when(portal.mentor(anyString(), eq(GUARDADA.email()), any())).thenReturn(7L);
		when(portal.mentor(anyString(), eq(email("cris")), any())).thenReturn(8L);
		when(portal.conteudos()).thenReturn(List.of());
	}

	@Test
	void aContaDosRevisoresEDeUmLiderQueTambemEMentor() {
		assertThat(montador.montar(GUARDADA, AGORA)).isEqualTo(101L);

		Conta dela = criadas.get(GUARDADA.email());
		// A conta nasce como a de um líder; o papel de mentor vem do acesso com o mesmo e-mail.
		assertThat(dela.mentor()).isFalse();
		assertThat(dela.termos()).isTrue();
		assertThat(dela.acessou()).isNull();
		assertThat(dela.hash()).isEqualTo("hash");
		verify(portal).estudar(101L, GUARDADA.nome(), TEXTOS.conta().estudo(), 0, AGORA);

		var elenco = ArgumentCaptor.forClass(Elenco.class);
		verify(comunidade).perguntar(eq(TEXTOS.perguntas()), elenco.capture(), any(), eq(AGORA));
		assertThat(elenco.getValue().pessoas()).hasSize(TEXTOS.colegas().size() + 1);
		assertThat(elenco.getValue().pessoas().get(Demonstracao.REVISOR)).satisfies(p -> {
			assertThat(p.conta()).isEqualTo(101L);
			assertThat(p.mentor()).isEqualTo(7L);
		});
		assertThat(elenco.getValue().pessoas().get("cris").mentor()).isEqualTo(8L);
		assertThat(elenco.getValue().pessoas().values()).filteredOn(p -> p.mentor() != null).hasSize(2);
		// As conversas são dela com os colegas: ela mesma não está na lista de com quem falar.
		verify(mensagens).conversar(eq(101L), eq(TEXTOS.mensagens()), argThat(c -> !c.containsKey(Demonstracao.REVISOR)
				&& c.containsKey("bianca")), any(), eq(AGORA));
	}

	@Test
	void osColegasChegaramAntesEOMentorNaoEstuda() {
		montador.montar(GUARDADA, AGORA);

		assertThat(criadas).hasSize(TEXTOS.colegas().size() + 1);
		Instant desde = criadas.get(GUARDADA.email()).desde();
		assertThat(criadas.values()).filteredOn(c -> !c.email().equals(GUARDADA.email())).allSatisfy(c -> assertThat(c.desde()).isBefore(desde));
		assertThat(criadas.get(email("cris")).mentor()).isTrue();
		assertThat(criadas.values()).filteredOn(Conta::mentor).hasSize(1);
		verify(portal, times(TEXTOS.colegas().size())).estudar(anyLong(), anyString(), any(), anyInt(), eq(AGORA));
		verify(portal, never()).estudar(anyLong(), anyString(), isNull(), anyInt(), any());
	}

	/** Uma dúvida de feedback não pode cair numa aula de currículo: os textos falam primeiro dos conteúdos que eles escolheram. */
	@Test
	@SuppressWarnings("unchecked")
	void osTextosFalamDosConteudosQueEscolheram() {
		List<String> escolhidos = TEXTOS.conteudos();
		when(portal.conteudos())
			.thenReturn(Stream.of("um-curto", escolhidos.get(1), "outro", escolhidos.get(0)).map(s -> new ComAulas(s, s, List.of())).toList());

		montador.montar(GUARDADA, AGORA);

		ArgumentCaptor<List<ComAulas>> usados = ArgumentCaptor.captor();
		verify(comunidade).perguntar(eq(TEXTOS.perguntas()), any(), usados.capture(), eq(AGORA));
		assertThat(usados.getValue()).extracting(ComAulas::slug)
			.containsExactly(escolhidos.get(0), escolhidos.get(1), "um-curto", "outro");
	}

	/** A conta que volta de uma exclusão encontra os colegas onde estavam. */
	@Test
	void quemJaExisteNaoNasceDeNovo() {
		Map<String, Long> deAntes = new HashMap<>();
		TEXTOS.colegas().forEach(c -> deAntes.put(c.email(), 500L + deAntes.size()));
		when(portal.doDominio(Demonstracao.DOS_COLEGAS)).thenReturn(deAntes);

		montador.montar(GUARDADA, AGORA);

		assertThat(criadas).containsOnlyKeys(GUARDADA.email());
		verify(portal, times(1)).estudar(anyLong(), anyString(), any(), anyInt(), any());
	}

	@Test
	void desmontarTiraAContaEOsColegas() {
		when(portal.doDominio(Demonstracao.DOS_COLEGAS)).thenReturn(Map.of("a", 1L, "b", 2L));

		montador.desmontar(90L);
		montador.desmontar(null);

		verify(portal).excluir(90L);
		verify(portal, times(2)).excluir(1L);
		verify(portal, times(2)).excluir(2L);
	}

}
