package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.suporte.Atendimento.Contexto;
import br.com.diagnosticolider.suporte.Atendimento.Origem;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.Atendimento.Situacao;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Presenca;
import br.com.diagnosticolider.suporte.HorarioDoSuporte.Intervalo;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Imagem;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;

/** Os dados que os testes do Suporte usam: uma quarta-feira, às 10h, com a Ana atendendo a Beatriz. */
final class Exemplos {

	static final Instant AS_DEZ = em("2026-12-23T10:00");

	static final Atendente ANA = new Atendente(1, "Ana Ribeiro", true, true, "Ana", null, EquipeDoSuporte.SAUDACAO, Presenca.DISPONIVEL, AS_DEZ);

	static final long BEATRIZ = 70;

	private Exemplos() {
	}

	/** A frase como o servidor a escreve: a hora presa ao "às" por um espaço que não quebra a linha. */
	static String junto(String frase) {
		return frase.replaceAll("(?<=^| )(às|à|as|a) (?=[0-9]|meia)", "$1\u00a0");
	}

	/** A hora de Brasília. */
	static Instant em(String dataEHora) {
		return LocalDateTime.parse(dataEHora).atZone(Datas.FUSO).toInstant();
	}

	static Instant depois(int minutos) {
		return AS_DEZ.plusSeconds(minutos * 60L);
	}

	/** De segunda a sexta, das 9h às 18h. */
	static HorarioDoSuporte horario() {
		return horario(true);
	}

	static HorarioDoSuporte horario(boolean ligado) {
		Map<DayOfWeek, List<Intervalo>> semana = new HashMap<>();
		for (int d = 1; d <= 5; d++) {
			semana.put(DayOfWeek.of(d), List.of(new Intervalo(540, 1080)));
		}
		return new HorarioDoSuporte(ligado, semana, Map.of(), dia -> false, null, null, null, null);
	}

	/** Na fila desde as 10h, com uma mensagem escrita. */
	static Atendimento atendimento(long id) {
		Atendimento a = new Atendimento();
		a.id = id;
		a.contaId = BEATRIZ;
		a.nome = "Beatriz Moura";
		a.assunto = "Aulas e vídeos";
		a.contexto = new Contexto(Origem.APP, "Galaxy Tab A9", "1.1.0", "Feedback que move, aula 2: Situação e impacto", "feedback-que-move", "a12", 95);
		a.situacao = Situacao.NA_FILA;
		a.abertoEm = AS_DEZ;
		a.naFilaDesde = AS_DEZ;
		a.escreveuOLider(AS_DEZ);
		a.ultimaSeq = 1;
		return a;
	}

	/** O mesmo, com a Ana desde as 10h02. */
	static Atendimento comAAna(long id) {
		Atendimento a = atendimento(id);
		a.assumir(ANA.id(), Duration.ofMinutes(2), depois(2));
		return a;
	}

	static MensagemDoSuporte texto(long seq, Quem quem, Instant quando) {
		return new MensagemDoSuporte(9, seq, new UUID(9, seq), quem, quem == Quem.EQUIPE ? ANA.id() : null, quem == Quem.EQUIPE ? "Ana" : null, Tipo.TEXTO,
				new byte[] { (byte) seq }, null, null, quando);
	}

	static MensagemDoSuporte imagem(long seq, Quem quem, Instant quando) {
		return new MensagemDoSuporte(9, seq, new UUID(9, seq), quem, quem == Quem.EQUIPE ? ANA.id() : null, quem == Quem.EQUIPE ? "Ana" : null, Tipo.IMAGEM,
				null, new Imagem("a1b2", 800, 600), null, quando);
	}

	static MensagemDoSuporte aviso(long seq, Quem quem, Aviso aviso, String nome, Instant quando) {
		return new MensagemDoSuporte(9, seq, new UUID(9, seq), quem, quem == Quem.EQUIPE ? ANA.id() : null, nome, Tipo.AVISO, null, null, aviso, quando);
	}

	static ITemplateEngine templates() {
		var resolver = new ClassLoaderTemplateResolver();
		resolver.setPrefix("templates/");
		resolver.setSuffix(".html");
		resolver.setCharacterEncoding("UTF-8");
		var templates = new SpringTemplateEngine();
		templates.setTemplateResolver(resolver);
		return templates;
	}

	/** Um relógio que o teste adianta. */
	static final class Relogio extends Clock {

		private Instant agora;

		Relogio(Instant agora) {
			this.agora = agora;
		}

		void passar(Duration quanto) {
			agora = agora.plus(quanto);
		}

		@Override
		public Instant instant() {
			return agora;
		}

		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zona) {
			return this;
		}

	}

}
