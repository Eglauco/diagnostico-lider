package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.springframework.stereotype.Service;

import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.portal.PortalService;
import br.com.diagnosticolider.portal.RankingDoPortal;

/**
 * Quem entra na comunidade, que é uma só para os líderes de todas as empresas e os que vieram sem empresa (desde
 * 19/12/2026). O líder ganha o seu membro no primeiro acesso, e a cada acesso o membro guarda a empresa de onde ele
 * veio (a do diagnóstico mais recente que vale, a mesma regra do ranking), que aparece ao lado do nome. A equipe do
 * painel só lê. Gestor que não é líder não entra.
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

	private final RankingDoPortal ranking;

	private final Clock clock;

	EntradaNaComunidade(MembroDaComunidadeRepository membros, ConsultasDaComunidade consultas, RankingDoPortal ranking,
			Clock clock) {
		this.membros = membros;
		this.consultas = consultas;
		this.ranking = ranking;
		this.clock = clock;
	}

	/**
	 * Para ler: o líder e a equipe, na comunidade de todos. Quem não é nem um nem outro: 403. comunidadeEscolhida: o
	 * ?comunidade= das telas antigas, que não escolhe mais nada.
	 */
	Contexto paraLer(PortalService.Pessoa pessoa, String comunidadeEscolhida) {
		if (pessoa.equipe()) {
			return new Contexto(pessoa.contaId(), pessoa.nome(), pessoa.foto(), RegrasDaComunidade.ABERTA, null);
		}
		if (!pessoa.lider()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
		return doLider(pessoa);
	}

	/** Para aceitar os combinados: só o líder (a equipe só lê). */
	Contexto paraAceitarRegras(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		return doLider(pessoa);
	}

	/** Para escrever (publicar, responder, reagir, seguir, salvar o perfil): o líder que já aceitou os combinados. */
	Contexto paraEscrever(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		Contexto c = doLider(pessoa);
		if (!c.membro().aceitouRegras()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.ACEITE_AS_REGRAS);
		}
		return c;
	}

	/**
	 * Para denunciar: o líder, mesmo antes de aceitar os combinados (quem só lê também pode ver algo errado). A equipe
	 * não denuncia: ela modera pelo painel.
	 */
	Contexto paraDenunciar(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
		return doLider(pessoa);
	}

	/**
	 * Para perguntar ao mentor e marcar "Eu também": o líder, mesmo antes de aceitar os combinados (a pergunta fica na
	 * aula, não no mural). A equipe só lê.
	 */
	Contexto paraPerguntar(PortalService.Pessoa pessoa) {
		exigirLider(pessoa);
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

	private static void exigirLider(PortalService.Pessoa pessoa) {
		if (pessoa.equipe()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.EQUIPE_SO_LE);
		}
		if (!pessoa.lider()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
	}

	/** O líder na comunidade de todos: cria o membro no primeiro acesso e acompanha a empresa de onde veio e o nome. */
	private Contexto doLider(PortalService.Pessoa pessoa) {
		Empresa empresa = ranking.empresaDoLider(pessoa.email());
		String chave = RegrasDaComunidade.ABERTA;
		Instant agora = agora();
		MembroDaComunidade membro = membros.findById(pessoa.contaId()).orElseGet(() -> criar(pessoa, chave, agora));
		if (membro.acompanhar(empresa == null ? null : empresa.getId(),
				buscaDoMembro(pessoa.nome(), membro.getLinha(), JsonDoPerfil.temas(membro.getTemas())), agora)) {
			// As consultas da comunidade são SQL: a empresa e o nome de hoje já precisam estar no banco.
			membros.flush();
		}
		return new Contexto(pessoa.contaId(), pessoa.nome(), pessoa.foto(), chave, membro);
	}

	/** O membro do primeiro acesso, com um código de perfil que ninguém tem (dois acessos ao mesmo tempo criam um só). */
	private MembroDaComunidade criar(PortalService.Pessoa pessoa, String chave, Instant agora) {
		String busca = buscaDoMembro(pessoa.nome(), "", List.of());
		for (int i = 0; i < TENTATIVAS_DO_CODIGO; i++) {
			consultas.inserirMembro(pessoa.contaId(), RegrasDaComunidade.novoCodigo(pessoa.nome()), chave, busca, agora);
			var criado = membros.findById(pessoa.contaId());
			if (criado.isPresent()) {
				return criado.get();
			}
		}
		throw new IllegalStateException("Não foi possível criar o membro da comunidade da conta " + pessoa.contaId());
	}

}
