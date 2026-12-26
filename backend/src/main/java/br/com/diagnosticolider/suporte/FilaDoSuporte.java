package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.suporte.ContaDaEspera.Faixa;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;

/** O retrato da fila num instante: a ordem, quem está atendendo e quanto costuma levar. */
@Component
class FilaDoSuporte {

	/**
	 * fila: na ordem de atender. atendendo: quem está disponível agora. vagas: as conversas que essas pessoas cuidam ao mesmo tempo;
	 * ocupadas: as que já estão acontecendo com elas (sem contar a do líder que parou de responder).
	 */
	record Retrato(List<Atendimento> fila, List<Atendente> atendendo, int vagas, int ocupadas, MediasDoSuporte.Medias medias, HorarioDoSuporte horario,
			boolean aberto, Instant agora) {

		/** 1: o próximo. 0: não está na fila. */
		int posicao(long id) {
			for (int i = 0; i < fila.size(); i++) {
				if (fila.get(i).id == id) {
					return i + 1;
				}
			}
			return 0;
		}

		Optional<Faixa> faixa(int posicao) {
			return aberto ? ContaDaEspera.faixa(posicao, vagas, ocupadas, medias.duracao()) : Optional.empty();
		}

		/** Até quando a faixa que a tela diz vale: em tempo de atendimento, e não de relógio (o que falta depois do fechamento fica para a volta). */
		Optional<Instant> promessa(int posicao) {
			return faixa(posicao).map(f -> horario.depoisDe(Duration.ofMinutes(f.teto()), agora));
		}

		/** O lugar de quem está voltando para a fila: antes de quem nunca foi atendido e depois de quem já tinha voltado. */
		int lugarDeQuemVolta(Atendimento a) {
			return 1 + (int) fila.stream()
				.filter(x -> x.voltou && x.id != a.id)
				.filter(x -> x.naFilaDesde.isBefore(a.naFilaDesde) || x.naFilaDesde.equals(a.naFilaDesde) && x.id < a.id)
				.count();
		}

		/** Alguém espera na tela, e não um recado para quando der. */
		List<Atendimento> aoVivo() {
			return fila.stream().filter(a -> !a.recado || a.voltou).toList();
		}

	}

	private final BancoDoSuporte banco;

	private final EquipeDoSuporte equipe;

	private final AjustesDoSuporte ajustes;

	private final MediasDoSuporte medias;

	private final Clock clock;

	FilaDoSuporte(BancoDoSuporte banco, EquipeDoSuporte equipe, AjustesDoSuporte ajustes, MediasDoSuporte medias, Clock clock) {
		this.banco = banco;
		this.equipe = equipe;
		this.ajustes = ajustes;
		this.medias = medias;
		this.clock = clock;
	}

	Retrato agora() {
		return agora(banco.conversando());
	}

	/** conversando: os atendimentos com alguém, para quem já os leu. */
	Retrato agora(List<Atendimento> conversando) {
		Instant agora = RegrasDoSuporte.agora(clock);
		AjustesDoSuporte.DeAgora a = ajustes.agora();
		HorarioDoSuporte horario = a.horario();
		List<Atendimento> fila = OrdemDaFila.emOrdem(banco.naFila(),
				r -> horario.expediente(r.naFilaDesde, agora).compareTo(RegrasDoSuporte.RECADO_ATRASADO) >= 0);
		List<Atendente> atendendo = equipe.atendentes().stream().filter(Atendente::disponivel).toList();
		Duration parou = Duration.ofMinutes(a.geral().podeEncerrarEm());
		int ocupadas = (int) conversando.stream()
			.filter(c -> atendendo.stream().anyMatch(p -> p.id() == c.atendenteId))
			.filter(c -> c.silencio(agora).map(s -> s.compareTo(parou) < 0).orElse(true))
			.count();
		return new Retrato(fila, atendendo, atendendo.size() * a.geral().porPessoa(), ocupadas, medias.agora(), horario, horario.aberto(agora), agora);
	}

}
