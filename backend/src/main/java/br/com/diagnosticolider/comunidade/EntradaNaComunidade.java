package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.springframework.stereotype.Service;

import br.com.diagnosticolider.portal.PortalService;
import br.com.diagnosticolider.portal.TermosDeUso;

/**
 * Quem entra na comunidade, que é uma só para todos os líderes do portal (desde 19/12/2026), sem empresa nenhuma (desde
 * 20/12/2026). O líder ganha o seu membro no primeiro acesso. O mentor (V56) participa como um líder, com o nome e a foto
 * do cadastro dele e o selo de mentor, mesmo se também for da equipe. A equipe do painel só lê.
 */
@Service
class EntradaNaComunidade {

	/** Quantas vezes tenta um código de perfil que ninguém tem. */
	private static final int TENTATIVAS_DO_CODIGO = 5;

	/** Quem lê e onde (a comunidade de todos). membro: nulo para a equipe (só lê). */
	record Contexto(Long contaId, String nome, String foto, String comunidade, MembroDaComunidade membro) {

		boolean equipe() {
			return membro == null;
		}

	}

	private final MembroDaComunidadeRepository membros;

	private final ConsultasDaComunidade consultas;

	private final Clock clock;

	EntradaNaComunidade(MembroDaComunidadeRepository membros, ConsultasDaComunidade consultas, Clock clock) {
		this.membros = membros;
		this.consultas = consultas;
		this.clock = clock;
	}

	/**
	 * Para ler: o líder e a equipe, na comunidade de todos. Quem não é nem um nem outro: 403. comunidadeEscolhida: o
	 * ?comunidade= das telas antigas, que não escolhe mais nada.
	 */
	Contexto paraLer(PortalService.Pessoa pessoa, String comunidadeEscolhida) {
		if (pessoa.equipe() && !pessoa.mentor()) {
			return new Contexto(pessoa.contaId(), pessoa.nome(), pessoa.foto(), RegrasDaComunidade.de(pessoa), null);
		}
		if (!pessoa.lider() && !pessoa.mentor()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
		return doLider(pessoa);
	}

	/** Para aceitar os combinados: só o líder que aceitou os Termos de uso (a equipe só lê). */
	Contexto paraAceitarRegras(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		exigirTermos(pessoa);
		return doLider(pessoa);
	}

	/**
	 * Para escrever (publicar, responder, reagir, seguir, salvar o perfil): o líder que já aceitou os Termos de uso e os
	 * combinados.
	 */
	Contexto paraEscrever(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		exigirTermos(pessoa);
		Contexto c = doLider(pessoa);
		if (!c.membro().aceitouRegras()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.ACEITE_AS_REGRAS);
		}
		return c;
	}

	/**
	 * Para denunciar, bloquear e apagar o que é seu: o líder, mesmo antes de aceitar os Termos e os combinados (quem só lê
	 * também pode ver algo errado, e ninguém precisa aceitar nada para se proteger ou para sair). A equipe não denuncia:
	 * ela modera pelo painel.
	 */
	Contexto paraDenunciar(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		return doLider(pessoa);
	}

	/**
	 * Para perguntar ao mentor e marcar "Eu também": o líder que aceitou os Termos de uso, mesmo antes de aceitar os
	 * combinados (a pergunta fica na aula, não no mural). A equipe só lê.
	 */
	Contexto paraPerguntar(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		exigirTermos(pessoa);
		return doLider(pessoa);
	}

	/** Agora, na precisão do banco (micros): o cursor do mural compara o que o banco guarda. */
	Instant agora() {
		return clock.instant().truncatedTo(ChronoUnit.MICROS);
	}

	/** O que a busca de líderes lê do membro: o nome, a linha e os temas, normalizados. */
	static String buscaDoMembro(String nome, String linha, List<String> temas) {
		return TermosDaBusca.normalizar(nome, linha, String.join(" ", temas));
	}

	/** Escrever, perguntar e marcar: o líder e o mentor. */
	static void exigirLider(PortalService.Pessoa pessoa) {
		if (pessoa.mentor()) {
			return;
		}
		if (pessoa.equipe()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.EQUIPE_SO_LE);
		}
		if (!pessoa.lider()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
	}

	/** Nada do que os outros veem sai antes dos Termos de uso (a Apple e o Google pedem). A tela do aceite leva a pessoa até eles. */
	private static void exigirTermos(PortalService.Pessoa pessoa) {
		if (pessoa.aceitarTermos()) {
			throw ErrosDaComunidade.proibido(TermosDeUso.FALTA_ACEITAR);
		}
	}

	/** O líder na comunidade dele (a de todos, ou a das contas de teste): cria o membro no primeiro acesso e acompanha o nome. */
	private Contexto doLider(PortalService.Pessoa pessoa) {
		String chave = RegrasDaComunidade.de(pessoa);
		Instant agora = agora();
		MembroDaComunidade membro = membros.findById(pessoa.contaId()).orElseGet(() -> criar(pessoa, chave, agora));
		if (membro.acompanhar(chave, buscaDoMembro(pessoa.nomePublico(), membro.getLinha(), JsonDoPerfil.temas(membro.getTemas())), agora)) {
			// As consultas da comunidade são SQL: o nome de hoje já precisa estar no banco.
			membros.flush();
		}
		return new Contexto(pessoa.contaId(), pessoa.nomePublico(), pessoa.foto(), chave, membro);
	}

	/** O membro do primeiro acesso, com um código de perfil que ninguém tem (dois acessos ao mesmo tempo criam um só). */
	private MembroDaComunidade criar(PortalService.Pessoa pessoa, String chave, Instant agora) {
		String busca = buscaDoMembro(pessoa.nomePublico(), "", List.of());
		for (int i = 0; i < TENTATIVAS_DO_CODIGO; i++) {
			consultas.inserirMembro(pessoa.contaId(), RegrasDaComunidade.novoCodigo(pessoa.nomePublico()), chave, busca, agora);
			var criado = membros.findById(pessoa.contaId());
			if (criado.isPresent()) {
				return criado.get();
			}
		}
		throw new IllegalStateException("Não foi possível criar o membro da comunidade da conta " + pessoa.contaId());
	}

}
