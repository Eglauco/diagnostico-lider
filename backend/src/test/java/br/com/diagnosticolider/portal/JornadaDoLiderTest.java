package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoDimensao;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.portal.JornadaDoLider.Jornada;
import br.com.diagnosticolider.portal.TentativasNoPortal.Tentativa;
import br.com.diagnosticolider.portal.UsoNoPortal.Aparelho;
import br.com.diagnosticolider.portal.UsoNoPortal.Hora;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoDaConta;
import br.com.diagnosticolider.portal.UsoNoPortal.Visita;
import br.com.diagnosticolider.questionario.Dimensao;
import br.com.diagnosticolider.questionario.FaixaResultado;

/** A Minha jornada: só o que é da própria pessoa, com as notas (sem respostas), o diagnóstico e as indicações. */
class JornadaDoLiderTest {

	/** 12h em Brasília. */
	private static final Instant AGORA = Instant.parse("2026-12-09T15:00:00Z");

	private static final String EMAIL = "simone@exemplo.test";

	private final UsoNoPortal uso = mock(UsoNoPortal.class);

	private final TentativasNoPortal tentativas = mock(TentativasNoPortal.class);

	private final IndicacoesDoPortal indicacoes = mock(IndicacoesDoPortal.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final JornadaDoLider jornada = jornada(true);

	private JornadaDoLider jornada(boolean individual) {
		return new JornadaDoLider(uso, tentativas, indicacoes, diagnosticos, new DiagnosticoIndividual(individual),
				Clock.fixed(AGORA, ZoneOffset.UTC));
	}

	@Test
	void montaOUsoAsNotasODiagnosticoEAsIndicacoesDaPropriaPessoa() {
		Instant contaDesde = Instant.parse("2026-09-01T12:00:00Z");
		var u = new UsoDaConta(contaDesde, AGORA, 1_020,
				List.of(new Hora(Instant.parse("2026-12-08T13:00:00Z"), "feedback", Aparelho.CELULAR, 600),
						new Hora(Instant.parse("2026-12-09T12:00:00Z"), "conversas", Aparelho.COMPUTADOR, 300),
						new Hora(Instant.parse("2026-12-09T13:00:00Z"), "feedback", Aparelho.COMPUTADOR, 120)),
				List.of(new Visita(Instant.parse("2026-12-09T12:10:00Z"), Instant.parse("2026-12-09T12:40:00Z"),
						Aparelho.COMPUTADOR, 300)),
				null);
		when(uso.dosEmails(eq(List.of(EMAIL)), any())).thenReturn(Map.of(EMAIL, u));
		when(tentativas.dosEmails(List.of(EMAIL))).thenReturn(Map.of(EMAIL, List.of(
				new Tentativa("conversas", 1, 1, Instant.parse("2026-12-09T12:41:00Z"), Instant.parse("2026-12-09T12:42:35Z"), 6, 10,
						Aparelho.COMPUTADOR),
				// esquecida aberta por duas horas: conta 30 min
				new Tentativa("conversas", 1, 2, Instant.parse("2026-12-09T13:00:00Z"), Instant.parse("2026-12-09T15:00:00Z"), 9, 10,
						Aparelho.CELULAR))));
		UUID atual = UUID.randomUUID();
		// o da empresa, mesmo o mais recente, não entra no portal: ele é só da empresa
		Diagnostico daEmpresa = diagnostico(UUID.randomUUID(), "2026-12-05T12:00:00Z", 80, "ASCENSAO", null, "Vale Norte");
		Diagnostico dezembro = diagnostico(atual, "2026-12-01T12:00:00Z", 55, "PLATO", null, null);
		Diagnostico setembro = diagnostico(UUID.randomUUID(), "2026-09-01T12:00:00Z", 38, "TRAVADA", null, null);
		Diagnostico trocado = diagnostico(UUID.randomUUID(), "2026-08-30T12:00:00Z", 20, "TRAVADA", UUID.randomUUID(), null);
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(daEmpresa, dezembro, setembro, trocado));
		Instant indicadaEm = Instant.parse("2026-12-05T12:00:00Z");
		when(indicacoes.doEmail(EMAIL)).thenReturn(List.of(new IndicacoesDoPortal.Indicada(EMAIL, "conversas", indicadaEm)));

		Jornada j = jornada.daPessoa(pessoa());

		verify(uso).dosEmails(List.of(EMAIL), LocalDate.of(2026, 12, 9).minusDays(1_095).atStartOfDay(Datas.FUSO).toInstant());
		assertThat(j.hoje()).isEqualTo(LocalDate.of(2026, 12, 9));
		assertThat(j.desde()).isEqualTo(contaDesde);
		assertThat(j.conteudos()).containsExactly("feedback", "conversas");
		// [dias atrás, hora em Brasília, segundos, celular, conteúdo], do dia mais antigo para o mais novo
		assertThat(j.horas()).containsExactly(new int[] { 1, 10, 600, 1, 0 }, new int[] { 0, 9, 300, 0, 1 },
				new int[] { 0, 10, 120, 0, 0 });
		assertThat(j.visitas()).containsExactly(new int[] { 0, 9, 1_800, 300, 0 });
		assertThat(j.notas()).extracting(JornadaDoLider.Nota::numero, JornadaDoLider.Nota::acertos, JornadaDoLider.Nota::segundos)
			.containsExactly(org.assertj.core.groups.Tuple.tuple(1, 6, 95), org.assertj.core.groups.Tuple.tuple(2, 9, 1_800));
		assertThat(j.diagnostico().id()).isEqualTo(atual);
		assertThat(j.diagnostico().pontuacao()).isEqualTo(55);
		assertThat(j.diagnostico().faixa()).isEqualTo("PLATO");
		assertThat(j.diagnostico().faixaMinima()).isEqualTo(40);
		assertThat(j.diagnostico().faixaMaxima()).isEqualTo(69);
		assertThat(j.diagnostico().dimensoes()).extracting(JornadaDoLider.Dimensao::codigo, JornadaDoLider.Dimensao::pontuacao)
			.containsExactly(org.assertj.core.groups.Tuple.tuple("DIRECAO", 70), org.assertj.core.groups.Tuple.tuple("VISIBILIDADE", 31));
		// a evolução: do mais antigo para o mais novo, sem o diagnóstico trocado por outra resposta e sem o da empresa
		assertThat(j.medidas()).extracting(JornadaDoLider.Medida::pontuacao).containsExactly(38, 55);
		assertThat(j.indicacoes()).containsExactly(new JornadaDoLider.Indicacao("conversas", indicadaEm));
	}

	@Test
	void quemAindaNaoUsouOPortalNemFezODiagnosticoRecebeTudoVazio() {
		when(uso.dosEmails(eq(List.of(EMAIL)), any())).thenReturn(Map.of());
		when(tentativas.dosEmails(List.of(EMAIL))).thenReturn(Map.of());
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of());
		when(indicacoes.doEmail(EMAIL)).thenReturn(List.of());

		Jornada j = jornada.daPessoa(pessoa());

		assertThat(j.desde()).isNull();
		assertThat(j.horas()).isEmpty();
		assertThat(j.visitas()).isEmpty();
		assertThat(j.notas()).isEmpty();
		assertThat(j.diagnostico()).isNull();
		assertThat(j.medidas()).isEmpty();
	}

	/** O site e o app escondem a curva e as sugestões dela sozinhos quando o servidor não manda nada. */
	@Test
	void comODiagnosticoIndividualDesligadoAJornadaVaiSemEle() {
		when(uso.dosEmails(eq(List.of(EMAIL)), any())).thenReturn(Map.of());
		when(tentativas.dosEmails(List.of(EMAIL))).thenReturn(Map.of());
		when(indicacoes.doEmail(EMAIL)).thenReturn(List.of());

		Jornada j = jornada(false).daPessoa(pessoa());

		assertThat(j.diagnostico()).isNull();
		assertThat(j.medidas()).isEmpty();
		verify(diagnosticos, never()).concluidosDoEmail(any());
	}

	private static PortalService.Pessoa pessoa() {
		return new PortalService.Pessoa(7L, EMAIL, "Simone Cardoso", true, false, "PLATO", "Platô", "Visibilidade",
				"VISIBILIDADE", false, null);
	}

	private static Diagnostico diagnostico(UUID id, String em, int pontuacao, String faixa, UUID substituidoPor, String empresa) {
		Diagnostico d = mock(Diagnostico.class);
		when(d.getId()).thenReturn(id);
		when(d.getConcluidoEm()).thenReturn(Instant.parse(em));
		when(d.getPontuacao()).thenReturn(pontuacao);
		when(d.getSubstituidoPor()).thenReturn(substituidoPor);
		FaixaResultado f = mock(FaixaResultado.class);
		when(f.getCodigo()).thenReturn(faixa);
		when(f.getTitulo()).thenReturn(faixa.equals("PLATO") ? "Carreira em platô" : "Carreira travada");
		when(f.getPontuacaoMinima()).thenReturn(faixa.equals("PLATO") ? 40 : 0);
		when(f.getPontuacaoMaxima()).thenReturn(faixa.equals("PLATO") ? 69 : 39);
		when(d.getFaixa()).thenReturn(f);
		// os mocks das dimensões nascem antes: criar mock no meio de um when() deixa o stubbing pela metade
		List<DiagnosticoDimensao> dimensoes = List.of(dimensao("DIRECAO", "Direção", 70), dimensao("VISIBILIDADE", "Visibilidade", 31));
		when(d.dimensoesOrdenadas()).thenReturn(dimensoes);
		if (empresa != null) {
			Empresa e = mock(Empresa.class);
			when(e.getNome()).thenReturn(empresa);
			when(d.getEmpresa()).thenReturn(e);
		}
		return d;
	}

	private static DiagnosticoDimensao dimensao(String codigo, String nome, int pontuacao) {
		Dimensao dimensao = mock(Dimensao.class);
		when(dimensao.getCodigo()).thenReturn(codigo);
		when(dimensao.getNome()).thenReturn(nome);
		when(dimensao.getDescricao()).thenReturn("A descrição de " + nome + ".");
		DiagnosticoDimensao dd = mock(DiagnosticoDimensao.class);
		when(dd.getDimensao()).thenReturn(dimensao);
		when(dd.getPontuacao()).thenReturn(pontuacao);
		return dd;
	}

}
