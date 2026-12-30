package br.com.diagnosticolider.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.AulaNoMapa;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.convite.ParticipacaoService.LiderDoPortal;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.portal.AtividadeNoPortal;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Atividade;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Estado;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Prova;
import br.com.diagnosticolider.admin.FichaDoLider.ConteudoFeito;

/** A ficha do líder no painel: onde parou, quanto já fez e os interesses, com os nomes do catálogo. */
class FichasDosLideresTest {

	private static final ConteudoNoMapa TRILHA = new ConteudoNoMapa("Visibilidade sem vaidade", "Trilha",
			List.of(new AulaNoMapa("a1", "Abertura"), new AulaNoMapa("a2", "O palco"), new AulaNoMapa("a3", "A plateia"),
					new AulaNoMapa("a4", "O fim")));

	private static final ConteudoNoMapa PALESTRA = new ConteudoNoMapa("Conversas difíceis", "Palestra",
			List.of(new AulaNoMapa("a9", "Conversas difíceis")));

	private static final ConteudoNoMapa SO_COM_PROVA = new ConteudoNoMapa("Feedback que muda", "Trilha",
			List.of(new AulaNoMapa("a5", "Abertura")));

	/** Quem criou a conta direto não tem resultado, e com o diagnóstico individual desligado o de quem fez não aparece. */
	@Test
	void oResultadoSoApareceComODiagnosticoIndividualLigado() {
		Diagnostico feito = mock(Diagnostico.class, RETURNS_DEEP_STUBS);
		when(feito.getPontuacao()).thenReturn(55);
		var participacao = mock(ParticipacaoService.class);
		when(participacao.lideresDoPortal()).thenReturn(List.of(new LiderDoPortal(-12L, "ana@exemplo.com", "Ana", null, Instant.EPOCH, feito),
				new LiderDoPortal(-1_000_000_007L, "bia@exemplo.com", "Bia", null, Instant.EPOCH, null)));
		var portal = mock(AtividadeNoPortal.class);
		when(portal.dosEmails(any())).thenReturn(Map.of());

		var ligado = new FichasDosLideres(participacao, portal, mock(CatalogoService.class), new DiagnosticoIndividual(true)).deTodos();
		var desligado = new FichasDosLideres(participacao, portal, mock(CatalogoService.class), new DiagnosticoIndividual(false)).deTodos();

		assertThat(ligado.getFirst().resultado().pontuacao()).isEqualTo(55);
		assertThat(ligado.getLast().resultado()).isNull();
		assertThat(desligado).extracting(FichaDoLider::id).containsExactly(-12L, -1_000_000_007L);
		assertThat(desligado).extracting(FichaDoLider::resultado).containsOnlyNulls();
	}

	@Test
	void aulasAnterioresContamComoVistasEAAtualPelaParteAssistida() {
		// Parou na metade da 3ª de 4 aulas: 2,5 de 4.
		ConteudoFeito feito = FichasDosLideres.conteudoFeito(TRILHA, new Progresso("a3", 300.0, 600.0, 1_000L, null, null));

		assertThat(feito.aula()).isEqualTo("A plateia");
		assertThat(feito.aulaNumero()).isEqualTo(3);
		assertThat(feito.aulas()).isEqualTo(4);
		assertThat(feito.parte()).isEqualTo(63);
		assertThat(feito.concluido()).isFalse();
		assertThat(feito.quando()).isEqualTo(Instant.ofEpochMilli(1_000));
	}

	@Test
	void soChegaAOsCemQuandoTerminaOTitulo() {
		ConteudoFeito quase = FichasDosLideres.conteudoFeito(TRILHA, new Progresso("a4", 599.9, 600.0, 1L, null, null));
		ConteudoFeito terminou = FichasDosLideres.conteudoFeito(TRILHA, new Progresso("a4", 600.0, 600.0, 1L, true, null));

		assertThat(quase.parte()).isEqualTo(99);
		assertThat(quase.concluidoEm()).isNull();
		assertThat(terminou.parte()).isEqualTo(100);
		assertThat(terminou.concluido()).isTrue();
	}

	@Test
	void reverUmConcluidoNaoTiraAConclusaoNemMudaADataDela() {
		// Concluiu aos 5 s e, aos 9 s, revia a 2ª aula.
		ConteudoFeito revendo = FichasDosLideres.conteudoFeito(TRILHA, new Progresso("a2", 120.0, 600.0, 9_000L, true, 5_000L));

		assertThat(revendo.concluido()).isTrue();
		assertThat(revendo.parte()).isEqualTo(100);
		assertThat(revendo.concluidoEm()).isEqualTo(Instant.ofEpochMilli(5_000));
		assertThat(revendo.quando()).isEqualTo(Instant.ofEpochMilli(9_000));
	}

	@Test
	void noConcluidoDeAntesAConclusaoFoiNoQuando() {
		ConteudoFeito antigo = FichasDosLideres.conteudoFeito(TRILHA, new Progresso("a4", 600.0, 600.0, 7_000L, true, null));

		assertThat(antigo.concluidoEm()).isEqualTo(Instant.ofEpochMilli(7_000));
	}

	@Test
	void cadaAulaVistaContaSozinha() {
		// Viu a 1ª, a 3ª e a 4ª e está na metade da 2ª: 3,5 de 4. Rever a 3ª não muda a conta.
		ConteudoFeito pulou = FichasDosLideres.conteudoFeito(TRILHA,
				new Progresso("a2", 300.0, 600.0, 1L, null, null, List.of("a1", "a3", "a4")));
		ConteudoFeito revendo = FichasDosLideres.conteudoFeito(TRILHA,
				new Progresso("a3", 60.0, 600.0, 2L, null, null, List.of("a1", "a3", "a4", "a77")));

		assertThat(pulou.aulaNumero()).isEqualTo(2);
		assertThat(pulou.parte()).isEqualTo(88);
		assertThat(revendo.aulaNumero()).isEqualTo(3);
		assertThat(revendo.parte()).isEqualTo(75);
		assertThat(revendo.concluido()).isFalse();
	}

	@Test
	void registroSemAulaFicaNoComeco() {
		assertThat(FichasDosLideres.conteudoFeito(TRILHA, new Progresso(null, 10.0, 60.0, 1L, null, null)).parte()).isZero();
	}

	@Test
	void aulaQueSaiuDoConteudoVoltaParaOComeco() {
		ConteudoFeito feito = FichasDosLideres.conteudoFeito(TRILHA, new Progresso("a77", 10.0, null, 1L, null, null));

		assertThat(feito.aulaNumero()).isEqualTo(1);
		assertThat(feito.parte()).isZero();
	}

	@Test
	void oQueOPortalGuardaViraAFichaComOsNomesDoCatalogo() {
		var estado = new Estado(List.of("conversas", "saiu-do-catalogo"), Map.of("visibilidade", "amei", "conversas", "nao"),
				Map.of("visibilidade", new Progresso("a2", 0.0, 0.0, 2_000L, null, null)),
				Map.of("visibilidade:2", new Prova(1, 3, 3_000L), "visibilidade:1", new Prova(3, 3, 1_500L), "feedback:1",
						new Prova(1, 1, 8_000L)));

		FichaDoLider.NoPortal portal = FichasDosLideres.noPortal(new Atividade(Instant.EPOCH, Instant.ofEpochMilli(9_000), estado),
				Map.of("visibilidade", TRILHA, "conversas", PALESTRA, "feedback", SO_COM_PROVA));

		// Só onde parou: as notas das avaliações não entram (nem a data delas, nem o título em que só fez a
		// avaliação), ficam na aba Avaliações.
		assertThat(portal.conteudos()).extracting(ConteudoFeito::nome).containsExactly("Visibilidade sem vaidade");
		ConteudoFeito trilha = portal.conteudos().get(0);
		assertThat(trilha.parte()).isEqualTo(25);
		assertThat(trilha.quando()).isEqualTo(Instant.ofEpochMilli(2_000));
		assertThat(portal.naLista()).containsExactly("Conversas difíceis");
		assertThat(portal.gostou()).containsExactly("Visibilidade sem vaidade");
		assertThat(portal.ultimoAcesso()).isEqualTo(Instant.ofEpochMilli(9_000));
	}

	@Test
	void quemNaoCriouAContaNaoTemPortalNaFicha() {
		assertThat(FichasDosLideres.noPortal(null, Map.of())).isNull();
	}

}
