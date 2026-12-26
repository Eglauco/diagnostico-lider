package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Predicate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.portal.MensagensNoCelular.Origem;
import br.com.diagnosticolider.portal.PushDasConversas;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EscritaDoSuporte.Autor;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;

/**
 * O que acontece quando alguém para de responder: o celular do líder toca de novo, a conversa avisada encerra na hora marcada, a esquecida
 * há dias encerra sozinha, e a que ninguém respondeu volta para a fila. Cada atendimento na própria transação, conferido de novo depois de
 * travado: o líder pode ter escrito neste instante.
 */
@Component
class InatividadeDoSuporte {

	private static final Logger log = LoggerFactory.getLogger(InatividadeDoSuporte.class);

	private final BancoDoSuporte banco;

	private final EscritaDoSuporte escrita;

	private final RegistroDoSuporte registro;

	private final AjustesDoSuporte ajustes;

	private final PresencaDoLider lideres;

	private final PushDasConversas push;

	private final TransactionTemplate transacao;

	private final Clock clock;

	InatividadeDoSuporte(BancoDoSuporte banco, EscritaDoSuporte escrita, RegistroDoSuporte registro, AjustesDoSuporte ajustes, PresencaDoLider lideres,
			PushDasConversas push, PlatformTransactionManager transacoes, Clock clock) {
		this.banco = banco;
		this.escrita = escrita;
		this.registro = registro;
		this.ajustes = ajustes;
		this.lideres = lideres;
		this.push = push;
		this.transacao = new TransactionTemplate(transacoes);
		this.clock = clock;
	}

	void conferir() {
		Instant agora = RegrasDoSuporte.agora(clock);
		AjustesDoSuporte.Geral g = ajustes.geral();
		cada(banco.vencidos(agora), a -> a.encerraEm != null && !a.encerraEm.isAfter(agora), a -> encerrar(a, agora));
		Instant lembrar = agora.minus(Duration.ofMinutes(g.lembrarEm()));
		cada(banco.paraLembrar(lembrar), a -> a.lembradoEm == null && a.perguntouEm == null && !a.recadoSemVolta() && parado(a, lembrar),
				a -> lembrar(a, agora));
		if (g.encerraSozinhoEm() > 0) {
			Instant esquecido = agora.minus(Duration.ofMinutes(g.encerraSozinhoEm())).plus(RegrasDoSuporte.AVISO_DE_FIM_DO_SISTEMA);
			cada(banco.esquecidos(esquecido), a -> parado(a, esquecido), a -> avisarDoFim(a, agora));
		}
		Instant semEscrever = agora.minus(RegrasDoSuporte.SEM_PRIMEIRA_RESPOSTA);
		cada(banco.semNinguemEscrever(semEscrever), a -> a.esperandoDesde != null && !a.esperandoDesde.isAfter(semEscrever)
				&& !a.comAtendenteDesde.isAfter(semEscrever) && (a.ultimaDaEquipeEm == null || !a.ultimaDaEquipeEm.isAfter(a.comAtendenteDesde)),
				a -> voltar(a, agora));
	}

	private static boolean parado(Atendimento a, Instant ate) {
		return a.esperandoDesde == null && a.encerraEm == null && a.ultimaDaEquipeEm != null && !a.ultimaDaEquipeEm.isAfter(ate);
	}

	private void cada(List<Long> ids, Predicate<Atendimento> aindaVale, Consumer<Atendimento> passo) {
		for (Long id : ids) {
			try {
				transacao.executeWithoutResult(s -> banco.travar(id).filter(Atendimento::emAtendimento).filter(aindaVale).ifPresent(passo));
			}
			catch (RuntimeException e) {
				log.warn("Um passo do atendimento {} falhou; tenta de novo na próxima rodada", id, e);
			}
		}
	}

	private void encerrar(Atendimento a, Instant agora) {
		MensagemDoSuporte m = escrita.aviso(a, Aviso.INATIVIDADE, Autor.SISTEMA, null, agora);
		a.encerrar(Fim.INATIVIDADE, Quem.SISTEMA, null, agora);
		registro.anotar(a, "ENCERROU", Quem.SISTEMA, null, FrasesDoSuporte.fimNoRegistro(Fim.INATIVIDADE), agora);
		escrita.concluir(a, List.of(m));
	}

	/** Quem está com a tela do Suporte aberta já viu a resposta: o celular não toca. Se sair dela, a próxima rodada lembra. */
	private void lembrar(Atendimento a, Instant agora) {
		if (a.contaId == null || lideres.naTela(a.contaId)) {
			return;
		}
		a.lembrou(agora);
		boolean tocou = push.pedirJa(Origem.SUPORTE, a.contaId, a.id, a.ultimaSeq, a.lidaPeloLider);
		registro.anotar(a, "LEMBROU", Quem.SISTEMA, null, tocou ? null : "sem um celular com os avisos ligados", agora);
		escrita.concluirNaMesa(a);
	}

	private void avisarDoFim(Atendimento a, Instant agora) {
		Instant quando = agora.plus(RegrasDoSuporte.AVISO_DE_FIM_DO_SISTEMA).plusSeconds(59).truncatedTo(ChronoUnit.MINUTES);
		String hora = HorarioDoSuporte.asHoras(quando);
		a.vaiEncerrar(quando);
		registro.anotar(a, "AVISOU", Quem.SISTEMA, null, "encerra " + hora, agora);
		escrita.concluir(a, List.of(escrita.aviso(a, Aviso.VAI_ENCERRAR, Autor.SISTEMA, hora, agora)));
	}

	private void voltar(Atendimento a, Instant agora) {
		escrita.concluir(a, List.of(escrita.paraAFila(a, Autor.SISTEMA, "quem estava com a conversa não escreveu em 10 minutos", agora)));
	}

}
