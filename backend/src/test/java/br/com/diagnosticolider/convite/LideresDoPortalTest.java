package br.com.diagnosticolider.convite;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.convite.ParticipacaoService.LiderDoPortal;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoDimensao;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.portal.ContasDeTeste;

/**
 * Os líderes do Desenvolvimento do painel, um por e-mail: quem fez o diagnóstico individual, quem criou a conta direto (no app ou no site) e
 * os das empresas com a conta de antes da separação.
 */
class LideresDoPortalTest {

	private static final Instant DIA_20 = Instant.parse("2026-12-20T12:00:00Z");

	private static final Instant DIA_30 = Instant.parse("2026-12-30T12:00:00Z");

	private final LideresSemEmpresa semEmpresa = mock(LideresSemEmpresa.class);

	private final ConviteRepository convites = mock(ConviteRepository.class);

	private final ContasDeTeste contasDeTeste = mock(ContasDeTeste.class);

	private final ParticipacaoService servico = servico(false);

	@Test
	void quemCriaAContaDiretoEntraNaLista() {
		List<LiderDoPortal> ana = List.of(respondeu(-12, "ana@exemplo.com", DIA_20, 40));
		when(semEmpresa.responderam()).thenReturn(ana);
		when(semEmpresa.comCadastroDireto()).thenReturn(List.of(direto(7, "bia@exemplo.com"), direto(8, "ana@exemplo.com")));

		// Ana está nos dois: fica com a resposta. Quem chegou por último vem primeiro.
		assertThat(servico.lideresDoPortal()).extracting(LiderDoPortal::id).containsExactly(-1_000_000_007L, -12L);

		var lideres = servico.aoVivoDeTodos().grupos().getFirst().lideres();
		assertThat(lideres).extracting(ParticipacaoAoVivo.Lider::id, ParticipacaoAoVivo.Lider::nome, ParticipacaoAoVivo.Lider::cargo,
				ParticipacaoAoVivo.Lider::situacao, ParticipacaoAoVivo.Lider::respondeuEm)
			.containsExactly(tuple(-1_000_000_007L, "bia", null, "RESPONDEU", DIA_30),
					tuple(-12L, "ana", "Coordenação", "RESPONDEU", DIA_20));
	}

	/** Bia criou a conta dela e também respondeu pela empresa; a conta do Caio nasceu do diagnóstico da empresa, antes da separação. */
	@Test
	void aContaCriadaDiretoNaoSeMisturaComARespostaPelaEmpresa() {
		List<Convite> respondidos = List.of(convite(31, "bia@exemplo.com"), convite(32, "Caio@exemplo.com"), convite(33, "davi@exemplo.com"));
		when(convites.respondidosDeTodasAsEmpresas()).thenReturn(respondidos);
		when(semEmpresa.comCadastroDireto()).thenReturn(List.of(direto(7, "bia@exemplo.com")));
		when(semEmpresa.comConta(Set.of("caio@exemplo.com", "davi@exemplo.com"))).thenReturn(Set.of("caio@exemplo.com"));

		assertThat(servico.lideresDoPortal()).extracting(LiderDoPortal::id).containsExactly(-1_000_000_007L, 32L);
	}

	@Test
	void aEquipeEAsContasDeTesteFicamDeFora() {
		when(semEmpresa.comCadastroDireto()).thenReturn(List.of(direto(7, "bia@exemplo.com"), direto(8, "equipe@exemplo.com"), direto(9, "rev@exemplo.com")));
		when(semEmpresa.daEquipe(any())).thenReturn(Set.of("equipe@exemplo.com"));
		when(contasDeTeste.dosEmails(any())).thenReturn(Set.of("rev@exemplo.com"));

		assertThat(servico.lideresDoPortal()).extracting(LiderDoPortal::email).containsExactly("bia@exemplo.com");
	}

	@Test
	void aMediaDasDimensoesSoExisteComODiagnosticoIndividualLigado() {
		List<LiderDoPortal> anaECaio = List.of(respondeu(-12, "ana@exemplo.com", DIA_20, 40), respondeu(-13, "caio@exemplo.com", DIA_20, 61));
		when(semEmpresa.responderam()).thenReturn(anaECaio);
		when(semEmpresa.comCadastroDireto()).thenReturn(List.of(direto(7, "bia@exemplo.com")));

		assertThat(servico(true).dimensoesDeTodos()).containsExactly(new LideresSemEmpresa.MediaDaDimensao("PRESENCA", "Presença", 51, 2));
		assertThat(servico.dimensoesDeTodos()).isEmpty();
	}

	private ParticipacaoService servico(boolean individual) {
		return new ParticipacaoService(convites, null, null, null, null, null, Clock.fixed(DIA_30, ZoneOffset.UTC), null, null, null, semEmpresa,
				contasDeTeste, new DiagnosticoIndividual(individual));
	}

	private static LiderDoPortal direto(long conta, String email) {
		return new LiderDoPortal(ParticipacaoService.idDaConta(conta), email, email.split("@")[0], null, DIA_30, null);
	}

	private static LiderDoPortal respondeu(long id, String email, Instant quando, int presenca) {
		return LiderDoPortal.doDiagnostico(id, diagnostico(email, quando, presenca));
	}

	private static Convite convite(long id, String email) {
		Diagnostico d = diagnostico(email, DIA_20, 50);
		Convite c = mock(Convite.class, RETURNS_DEEP_STUBS);
		when(c.getId()).thenReturn(id);
		when(c.status()).thenReturn(StatusConvite.CONCLUIDO);
		when(c.getDiagnostico()).thenReturn(d);
		when(c.getCampanha().getEmpresa().getId()).thenReturn(5L);
		return c;
	}

	private static Diagnostico diagnostico(String email, Instant quando, int presenca) {
		DiagnosticoDimensao nota = mock(DiagnosticoDimensao.class, RETURNS_DEEP_STUBS);
		when(nota.getDimensao().getCodigo()).thenReturn("PRESENCA");
		when(nota.getDimensao().getNome()).thenReturn("Presença");
		when(nota.getPontuacao()).thenReturn(presenca);
		Diagnostico d = mock(Diagnostico.class, RETURNS_DEEP_STUBS);
		when(d.getRespondente().getEmail()).thenReturn(email);
		when(d.getRespondente().getNome()).thenReturn(email.split("@")[0]);
		when(d.getConcluidoEm()).thenReturn(quando);
		when(d.cargoDescrito()).thenReturn("Coordenação");
		when(d.dimensoesOrdenadas()).thenReturn(List.of(nota));
		return d;
	}

}
