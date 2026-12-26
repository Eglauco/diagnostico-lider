package br.com.diagnosticolider.mensagens;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.portal.PortalService;
import br.com.diagnosticolider.portal.TermosDeUso;

/** Quem usa as Mensagens: os líderes e os mentores. A equipe do painel não entra (e nunca lê uma conversa). */
@Component
class EntradaNasMensagens {

	static final String SO_LIDERES = "As mensagens são para os líderes e os mentores do portal.";

	/** Quem está usando agora, o que escolheu e as chaves gerais. */
	record Contexto(LideresDaComunidade.Eu eu, Ajuste ajuste, ChavesGerais.Geral geral, Instant agora) {

		long conta() {
			return eu.contaId();
		}

		Contexto com(LideresDaComunidade.Eu outro, Ajuste novo) {
			return new Contexto(outro, novo, geral, agora);
		}

	}

	private final LideresDaComunidade lideres;

	private final BancoDasConversas conversas;

	private final ChavesGerais chaves;

	private final Clock clock;

	EntradaNasMensagens(LideresDaComunidade lideres, BancoDasConversas conversas, ChavesGerais chaves, Clock clock) {
		this.lideres = lideres;
		this.conversas = conversas;
		this.chaves = chaves;
		this.clock = clock;
	}

	/** A pessoa tem as Mensagens: é líder ou mentor, e a equipe não tirou tudo do ar. */
	boolean usa(PortalService.Pessoa pessoa) {
		return chaves.agora().ligadas() && doPortal(pessoa);
	}

	/** Quem não usa: 403. Cria o perfil da pessoa na comunidade, se é a primeira vez. */
	Contexto entrar(PortalService.Pessoa pessoa) {
		if (!doPortal(pessoa)) {
			throw ErrosDasMensagens.proibido(SO_LIDERES);
		}
		ChavesGerais.Geral geral = chaves.agora();
		if (!geral.ligadas()) {
			throw ErrosDasMensagens.proibido(RegrasDasMensagens.FORA_DO_AR);
		}
		LideresDaComunidade.Eu eu = lideres.entrar(pessoa);
		return new Contexto(eu, conversas.ajuste(eu.contaId()), geral, agora());
	}

	/**
	 * Para o que a outra pessoa vai ver (escrever, reagir, aceitar a conversa, combinar): só quem já aceitou os Termos de uso. Ler,
	 * apagar, recusar, denunciar e bloquear não dependem deles.
	 */
	Contexto paraConversar(PortalService.Pessoa pessoa) {
		Contexto c = entrar(pessoa);
		if (pessoa.aceitarTermos()) {
			throw ErrosDasMensagens.proibido(TermosDeUso.FALTA_ACEITAR);
		}
		return c;
	}

	/** Agora, na precisão do banco (micros). */
	Instant agora() {
		return clock.instant().truncatedTo(ChronoUnit.MICROS);
	}

	private static boolean doPortal(PortalService.Pessoa pessoa) {
		return pessoa.mentor() || (pessoa.lider() && !pessoa.equipe());
	}

}
