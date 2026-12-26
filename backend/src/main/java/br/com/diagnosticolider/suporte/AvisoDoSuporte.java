package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.portal.MensagensNoCelular;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;

/**
 * O que o celular mostra do Suporte, montado na hora de sair: quem abriu a conversa nesse meio tempo não é chamado. Diz quem falou e o que
 * aconteceu, nunca o que foi escrito: a tela bloqueada fica à vista de quem está por perto.
 */
@Component
class AvisoDoSuporte implements MensagensNoCelular {

	/** Quem escreveu há pouco está esperando: o aviso toca mesmo à noite. */
	private static final Duration ESPERANDO = Duration.ofMinutes(30);

	/** Alguém chegou à conversa. Os outros avisos (a pergunta, a hora de encerrar) têm a própria frase. */
	private static final Set<MensagemDoSuporte.Aviso> CHEGADAS = EnumSet.of(MensagemDoSuporte.Aviso.ENTROU, MensagemDoSuporte.Aviso.TROCOU,
			MensagemDoSuporte.Aviso.CONTINUOU);

	private final BancoDoSuporte banco;

	private final EquipeDoSuporte equipe;

	private final Clock clock;

	AvisoDoSuporte(BancoDoSuporte banco, EquipeDoSuporte equipe, Clock clock) {
		this.banco = banco;
		this.equipe = equipe;
		this.clock = clock;
	}

	@Override
	public Origem origem() {
		return Origem.SUPORTE;
	}

	private record Texto(String titulo, String texto) {
	}

	@Override
	@Transactional(readOnly = true)
	public Optional<MensagensNoCelular.Aviso> aviso(long conta, long atendimento, ZoneId fuso) {
		Atendimento a = banco.daConta(conta, atendimento).orElse(null);
		if (a == null) {
			return Optional.empty();
		}
		List<MensagemDoSuporte> novas = banco.mensagens(a.id, a.lidaPeloLider).stream().filter(MensagemDoSuporte::chamaOLider).toList();
		String quem = a.atendenteId == null ? "A equipe" : equipe.daId(a.atendenteId).map(Atendente::nome).orElse("A equipe");
		Texto t = texto(a, quem, novas, fuso);
		if (t == null) {
			return Optional.empty();
		}
		boolean acorda = a.ultimaDoLiderEm != null && a.ultimaDoLiderEm.plus(ESPERANDO).isAfter(clock.instant());
		return Optional.of(new MensagensNoCelular.Aviso(t.titulo(), t.texto(), String.valueOf(a.id), a.ultimaSeq, acorda));
	}

	/** Nulo: não há nada para avisar. */
	private static Texto texto(Atendimento a, String quem, List<MensagemDoSuporte> novas, ZoneId fuso) {
		String doSuporte = "A equipe".equals(quem) ? "Suporte" : quem + ", do suporte";
		if (a.encerrado()) {
			if (novas.isEmpty() || a.encerradoPor == Quem.LIDER) {
				return null;
			}
			return a.fim == Fim.INATIVIDADE ? new Texto("Encerramos o seu atendimento", "Ficamos sem a sua resposta. Se ainda precisar, continue por aqui.")
					: new Texto("Atendimento encerrado", "Conte como foi. É um toque só.");
		}
		if (a.encerraEm != null) {
			return new Texto(quem + " está esperando a sua resposta",
					"Sem ela, a conversa encerra " + HorarioDoSuporte.asHoras(a.encerraEm, fuso) + ".");
		}
		if (a.perguntouEm != null && novas.stream().anyMatch(m -> m.aviso() == MensagemDoSuporte.Aviso.PERGUNTOU)) {
			return new Texto(doSuporte, "Deu certo? Conte se o problema foi resolvido.");
		}
		if (novas.isEmpty()) {
			boolean lembrete = a.emAtendimento() && a.lembradoEm != null && a.esperandoDesde == null;
			return lembrete ? new Texto(quem + " está esperando a sua resposta", "Quando puder, continue a conversa.") : null;
		}
		List<MensagemDoSuporte> escritas = novas.stream().filter(m -> m.tipo() != Tipo.AVISO).toList();
		MensagemDoSuporte.Aviso chegada = novas.stream().map(MensagemDoSuporte::aviso).filter(CHEGADAS::contains).reduce((x, y) -> y).orElse(null);
		if (chegada != null && a.emAtendimento() && escritas.size() <= 1) {
			return switch (chegada) {
				case TROCOU -> new Texto(doSuporte, "Assumiu a sua conversa e já tem o histórico.");
				case CONTINUOU -> new Texto(doSuporte, "Voltou a falar com você.");
				default -> new Texto("Chegou a sua vez", quem + ", do suporte, entrou na sua conversa.");
			};
		}
		if (escritas.isEmpty()) {
			return null;
		}
		if (escritas.size() == 1) {
			return new Texto(doSuporte, escritas.getFirst().tipo() == Tipo.IMAGEM ? "Mandou uma imagem." : "Respondeu a sua mensagem.");
		}
		return new Texto(doSuporte, Numeros.milhar(escritas.size()) + " mensagens novas.");
	}

	@Override
	@Transactional(readOnly = true)
	public int novas(long conta) {
		return banco.atual(conta, clock.instant()).map(a -> a.lidaPeloLider >= a.ultimaSeq ? 0 : banco.novasParaOLider(a.id, a.lidaPeloLider)).orElse(0);
	}

}
