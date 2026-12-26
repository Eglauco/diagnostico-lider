package br.com.diagnosticolider.suporte;

import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.Locale;
import java.util.Optional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.ContaDaEspera.Faixa;
import br.com.diagnosticolider.suporte.SuporteDtos.Funcionamento;

/**
 * As frases que o líder lê sobre a fila e o horário, montadas aqui para o site, o app e o painel dizerem igual. O tempo é sempre o que
 * costuma levar, nunca uma promessa.
 */
final class FrasesDoSuporte {

	/** pilula: a frase curta da barra que acompanha o líder. demorou: passou do tempo que a tela tinha dito. */
	record NaFila(String titulo, String espera, String pilula, boolean demorou) {
	}

	private FrasesDoSuporte() {
	}

	/**
	 * posicao: 1 é o próximo. ninguem: ninguém da equipe está disponível agora. faixa vazia com alguém disponível: passa de uma hora.
	 */
	static NaFila naFila(int posicao, HorarioDoSuporte horario, boolean recado, boolean ninguem, Optional<Faixa> faixa, boolean demorou, Instant agora) {
		if (!horario.ligado()) {
			return new NaFila("O seu lugar está guardado", "O Suporte está fora do ar agora. Respondemos assim que voltar.", null, false);
		}
		if (!horario.aberto(agora)) {
			Instant volta = horario.volta(agora);
			return new NaFila(recado ? "Recado guardado" : "O seu lugar está guardado",
					volta == null ? "Estamos fechados agora. Respondemos assim que a equipe voltar."
							: "Estamos fechados agora. Voltamos " + HorarioDoSuporte.quando(volta, agora) + ".",
					null, false);
		}
		int naFrente = posicao - 1;
		String titulo = naFrente <= 0 ? "Sua vez é a próxima"
				: naFrente == 1 ? "Há 1 pessoa na sua frente" : "Há " + Numeros.milhar(naFrente) + " pessoas na sua frente";
		String pilula = naFrente <= 0 ? "Sua vez é a próxima" : Numeros.milhar(posicao) + "º lugar na fila";
		if (ninguem) {
			return new NaFila(titulo, "Ninguém da equipe está disponível agora. O seu lugar está guardado.", pilula, demorou);
		}
		if (demorou) {
			return new NaFila(titulo, "Está demorando mais que o normal. O seu lugar continua guardado.", pilula, true);
		}
		return new NaFila(titulo, faixa.map(f -> "Costuma levar " + f.frase() + ".")
			.orElse("Hoje a espera está maior que o normal. Pode sair: avisamos quando chegar a sua vez."), pilula, false);
	}

	/** "Hoje, a espera média é de 4 minutos." Nula: poucos atendimentos para dizer. */
	static String media(MediasDoSuporte.Medias m) {
		if (m.espera() == null) {
			return null;
		}
		String tempo = ContaDaEspera.tempo(m.espera());
		return m.deHoje() ? "Hoje, a espera média é de " + tempo + "." : "Nos últimos dias, a espera média foi de " + tempo + ".";
	}

	static String atendendo(int quantos) {
		return quantos == 0 ? null : quantos == 1 ? "1 pessoa atendendo agora" : Numeros.milhar(quantos) + " pessoas atendendo agora";
	}

	static Funcionamento funcionamento(HorarioDoSuporte horario, Instant agora) {
		if (!horario.ligado()) {
			return new Funcionamento(false, "Fora do ar agora", "O Suporte volta em breve.", null, null, horario.paraOLider());
		}
		if (horario.aberto(agora)) {
			Instant fecha = horario.fecha(agora);
			return new Funcionamento(true, "Atendendo agora", ateQuando(fecha, agora), null, fecha, horario.paraOLider());
		}
		Instant volta = horario.volta(agora);
		return new Funcionamento(false, "Fechado agora", volta == null ? "Deixe a sua mensagem: respondemos assim que a equipe voltar."
				: "Voltamos " + HorarioDoSuporte.quando(volta, agora) + ".", volta, null, horario.paraOLider());
	}

	/** "Hoje, até as 18h.", "Até a 0h43." (esta noite) ou "Até amanhã, às 13h.". Quem passa mais de um dia sem fechar atende dia e noite. */
	private static String ateQuando(Instant fecha, Instant agora) {
		if (fecha == null || fecha.isAfter(agora.plus(Duration.ofDays(1)))) {
			return "Atendemos dia e noite.";
		}
		ZonedDateTime f = fecha.atZone(Datas.FUSO);
		String ate = HorarioDoSuporte.ateAs(fecha);
		if (f.toLocalDate().equals(agora.atZone(Datas.FUSO).toLocalDate())) {
			return "Hoje, " + ate + ".";
		}
		return f.getHour() < 6 ? "A" + ate.substring(1) + "." : "Até amanhã, " + HorarioDoSuporte.asHoras(fecha) + ".";
	}

	/** O que fica guardado, dito a quem vai escrever. Com os prazos de verdade: eles mudam em Suporte, Ajustes. */
	static String registro(AjustesDoSuporte.Geral g) {
		return "Sua conversa com a equipe fica registrada para resolver o seu pedido e servir de comprovante para você e para nós. Guardamos o texto por "
				+ prazo(g.guardaDaConversa()) + " e as imagens por " + prazo(g.guardaDasImagens())
				+ " depois do encerramento. Só a equipe autorizada abre, e cada acesso fica anotado.";
	}

	/** 60: "5 anos"; 6: "6 meses"; 18: "1 ano e 6 meses". */
	static String prazo(int meses) {
		int anos = meses / 12;
		int resto = meses % 12;
		String a = anos == 0 ? "" : anos == 1 ? "1 ano" : anos + " anos";
		String m = resto == 0 ? "" : resto == 1 ? "1 mês" : resto + " meses";
		return a.isEmpty() ? m : m.isEmpty() ? a : a + " e " + m;
	}

	/** Como o atendimento acabou, para a lista de quem pediu ajuda. */
	static String fim(Fim fim) {
		return switch (fim) {
			case RESOLVIDO -> "Resolvido";
			case NAO_RESOLVIDO -> "Encerrado";
			case INATIVIDADE -> "Encerrado sem a sua resposta";
			case DESISTENCIA -> "Você saiu da fila";
		};
	}

	/** O mesmo, com o que a própria pessoa contou: quem disse que não resolveu não lê "Resolvido". */
	static String fim(Fim fim, boolean faltouResolver) {
		return fim(fim == Fim.RESOLVIDO && faltouResolver ? Fim.NAO_RESOLVIDO : fim);
	}

	/** O mesmo, para a equipe. */
	static String fimParaAEquipe(Fim fim) {
		return switch (fim) {
			case RESOLVIDO -> "Resolvido";
			case NAO_RESOLVIDO -> "Não resolvido";
			case INATIVIDADE -> "Sem resposta do líder";
			case DESISTENCIA -> "Saiu da fila";
		};
	}

	/** O mesmo, no meio de uma linha do registro. */
	static String fimNoRegistro(Fim fim) {
		String frase = fimParaAEquipe(fim);
		return frase.substring(0, 1).toLowerCase(Locale.ROOT) + frase.substring(1);
	}

}
