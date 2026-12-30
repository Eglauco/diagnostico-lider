package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Estudo;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Aula;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Conteudo;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Feito;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Prova;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Uso;
import br.com.diagnosticolider.portal.EstudoDeDemonstracao.Visita;

class EstudoDeDemonstracaoTest {

	private static final Instant AGORA = Instant.parse("2026-12-27T15:30:00Z");

	private static final Estudo PRINCIPAL = new Estudo(2, 1, List.of(0.6, 0.2), "07:20", 3, 3, null, true);

	/** Uma trilha com avaliação (dois módulos de três aulas) e uma palestra de uma aula, alternadas. */
	private static List<Conteudo> catalogo(int quantos) {
		List<Conteudo> conteudos = new ArrayList<>();
		for (int i = 0; i < quantos; i++) {
			String c = "c" + i;
			conteudos.add(i % 2 == 0
					? new Conteudo(c, List.of(new Aula(c + "a1", 1500, 1), new Aula(c + "a2", 1400, 1), new Aula(c + "a3", 1600, 1),
							new Aula(c + "a4", 1300, 2), new Aula(c + "a5", 1800, 2), new Aula(c + "a6", 1500, 2)), Set.of(1, 2))
					: new Conteudo(c, List.of(new Aula(c + "a1", 2750, 1)), Set.of()));
		}
		return conteudos;
	}

	private static Map<String, Integer> tempoPorAula(Feito feito) {
		Map<String, Integer> tempo = new HashMap<>();
		feito.usos().forEach(u -> tempo.merge(u.aula(), u.segundos(), Integer::sum));
		return tempo;
	}

	@Test
	@DisplayName("Conclui os conteúdos do plano por inteiro e para no meio dos outros")
	void concluiEPara() {
		List<Conteudo> noAr = catalogo(10);
		Feito feito = EstudoDeDemonstracao.montar(noAr, PRINCIPAL, 0, true, AGORA);

		assertThat(feito.progresso().entrySet().stream().filter(p -> p.getValue().concluidoEm() != null).map(Map.Entry::getKey))
			.containsExactlyInAnyOrder("c0", "c1", "c2");
		assertThat(feito.progresso()).hasSize(5);
		Map<String, Integer> tempo = tempoPorAula(feito);
		noAr.subList(0, 3).forEach(c -> c.aulas().forEach(a -> assertThat(tempo).containsEntry(a.id(), a.segundos())));
		// Parou na 4ª aula de um e na 2ª do outro: nenhum dos dois chegou ao fim.
		assertThat(feito.progresso().get("c4").aula()).isEqualTo("c4a4");
		assertThat(feito.progresso().get("c4").segundos()).isBetween(1, 1299);
		assertThat(feito.progresso().get("c6").aula()).isEqualTo("c6a2");
		// As aulas vistas são as que ela viu até o fim: no concluído, todas.
		assertThat(feito.progresso().get("c4").vistas()).containsExactly("c4a1", "c4a2", "c4a3");
		assertThat(feito.progresso().get("c6").vistas()).containsExactly("c6a1");
		assertThat(feito.progresso().get("c0").vistas()).containsExactlyElementsOf(noAr.getFirst().aulas().stream().map(a -> a.id()).toList());
	}

	@Test
	@DisplayName("Faz a avaliação de cada módulo que fechou, e só uma vez não passa de primeira")
	void avaliacoes() {
		Feito feito = EstudoDeDemonstracao.montar(catalogo(10), PRINCIPAL, 0, true, AGORA);

		assertThat(feito.provas().stream().filter(p -> !p.passou())).hasSize(1);
		assertThat(feito.provas().stream().filter(Prova::passou).map(p -> p.conteudo() + ":" + p.modulo()))
			.containsExactlyInAnyOrder("c0:1", "c0:2", "c2:1", "c2:2", "c4:1");
		assertThat(feito.provas().getFirst().passou()).isFalse();
		assertThat(feito.provas().get(1).inicio()).isAfter(feito.provas().getFirst().fim());
	}

	@ParameterizedTest
	@ValueSource(strings = { "2026-12-27T15:30:00Z", "2027-01-01T03:10:00Z", "2027-01-01T14:00:00Z", "2027-01-05T02:00:00Z",
			"2027-01-20T23:59:00Z", "2027-03-01T12:00:00Z" })
	@DisplayName("Em qualquer dia, as sessões ficam em ordem, sem uma em cima da outra e nunca no futuro")
	void datas(String quando) {
		Instant agora = Instant.parse(quando);
		for (int vez = 0; vez < 8; vez++) {
			Feito feito = EstudoDeDemonstracao.montar(catalogo(10), PRINCIPAL, vez, vez == 0, agora);
			List<Visita> visitas = feito.visitas();
			for (int i = 1; i < visitas.size(); i++) {
				assertThat(visitas.get(i).inicio()).isAfter(visitas.get(i - 1).fim());
			}
			assertThat(visitas.getLast().fim()).isBeforeOrEqualTo(agora.minus(Duration.ofHours(3)));
			assertThat(visitas.getFirst().inicio()).isAfter(agora.minus(Duration.ofDays(EstudoDeDemonstracao.DIAS + 1)));
			assertThat(feito.usos()).allSatisfy(u -> {
				assertThat(u.segundos()).isBetween(1, 3600);
				assertThat(u.hora().toEpochMilli() % 3_600_000).isZero();
			});
			assertThat(feito.usos().stream().map(u -> u.hora() + u.conteudo() + u.aula() + u.aparelho())).doesNotHaveDuplicates();
		}
	}

	@Test
	@DisplayName("O estudo mais novo cai no mês corrente, para a conta ter pontos no ranking do mês")
	void noMes() {
		Instant agora = Instant.parse("2027-01-08T18:00:00Z");
		Feito feito = EstudoDeDemonstracao.montar(catalogo(10), PRINCIPAL, 0, true, agora);

		LocalDate concluiu = feito.progresso().get("c2").concluidoEm().atZone(Datas.FUSO).toLocalDate();
		assertThat(concluiu).isAfterOrEqualTo(LocalDate.of(2027, 1, 1));
		assertThat(feito.usos().stream().filter(u -> !u.hora().atZone(Datas.FUSO).toLocalDate().isBefore(LocalDate.of(2027, 1, 1)))
			.mapToInt(Uso::segundos)
			.sum()).isGreaterThan(9000);
	}

	@Test
	@DisplayName("Com poucos conteúdos no ar, sobra sempre um em andamento; sem nenhum, a conta só fica vazia")
	void poucos() {
		assertThat(EstudoDeDemonstracao.montar(List.of(), PRINCIPAL, 0, true, AGORA).progresso()).isEmpty();

		Feito um = EstudoDeDemonstracao.montar(catalogo(1), PRINCIPAL, 0, true, AGORA);
		assertThat(um.progresso().get("c0").concluidoEm()).isNotNull();

		Feito tres = EstudoDeDemonstracao.montar(catalogo(3), PRINCIPAL, 0, true, AGORA);
		assertThat(tres.progresso()).hasSize(3);
		assertThat(tres.progresso().values().stream().filter(p -> p.concluidoEm() != null)).hasSize(2);
	}

}
