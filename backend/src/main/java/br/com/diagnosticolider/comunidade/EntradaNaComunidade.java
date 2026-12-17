package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.springframework.stereotype.Service;

import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.PortalService;
import br.com.diagnosticolider.portal.RankingDoPortal;

/**
 * Quem entra na comunidade e em qual. O líder entra na da empresa do diagnóstico mais recente que vale (a mesma regra
 * do ranking) ou na aberta, e ganha o seu membro no primeiro acesso; a cada acesso a comunidade dele acompanha a
 * empresa de hoje. A equipe do painel só lê, na comunidade da empresa que escolheu ver no portal (a aberta para os
 * líderes sem empresa ou antes da escolha; ?comunidade= ainda vale, das telas antigas). Gestor que não é líder não
 * entra.
 */
@Service
class EntradaNaComunidade {

	/** Quantas vezes tenta um código de perfil que ninguém tem. */
	private static final int TENTATIVAS_DO_CODIGO = 5;

	/**
	 * Quem lê e onde. membro: nulo para a equipe (só lê). empresa: o nome da empresa da comunidade (nulo na aberta).
	 */
	record Contexto(Long contaId, String nome, String foto, String comunidade, String empresa, MembroDaComunidade membro) {

		boolean equipe() {
			return membro == null;
		}

	}

	private final MembroDaComunidadeRepository membros;

	private final ConsultasDaComunidade consultas;

	private final RankingDoPortal ranking;

	private final EmpresaRepository empresas;

	private final Clock clock;

	EntradaNaComunidade(MembroDaComunidadeRepository membros, ConsultasDaComunidade consultas, RankingDoPortal ranking,
			EmpresaRepository empresas, Clock clock) {
		this.membros = membros;
		this.consultas = consultas;
		this.ranking = ranking;
		this.empresas = empresas;
		this.clock = clock;
	}

	/** Para ler: o líder na comunidade dele, a equipe na que escolheu. Quem não é nem um nem outro: 403. */
	Contexto paraLer(PortalService.Pessoa pessoa, String comunidadeEscolhida) {
		if (pessoa.equipe()) {
			String chave = comunidadeEscolhida != null && !comunidadeEscolhida.isBlank() ? comunidadeEscolhida.strip()
					: daVisao(pessoa.visao());
			Long empresaId = RegrasDaComunidade.empresaDaChave(chave);
			String empresa = empresaId == null ? null
					: empresas.findById(empresaId)
						.map(Empresa::getNome)
						.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.COMUNIDADE_NAO_ENCONTRADA));
			return new Contexto(pessoa.contaId(), pessoa.nome(), pessoa.foto(), chave, empresa, null);
		}
		if (!pessoa.lider()) {
			throw ErrosDaComunidade.proibido(ErrosDaComunidade.SO_LIDERES);
		}
		return doLider(pessoa);
	}

	/** A comunidade da empresa que a equipe escolheu ver (a aberta: os líderes sem empresa, ou ainda sem escolha). */
	private static String daVisao(PortalService.Visao visao) {
		return visao == null ? RegrasDaComunidade.ABERTA : RegrasDaComunidade.chave(visao.empresaId());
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

	/** O líder na comunidade da empresa de hoje: cria o membro no primeiro acesso e acompanha a empresa e o nome. */
	private Contexto doLider(PortalService.Pessoa pessoa) {
		Empresa empresa = ranking.empresaDoLider(pessoa.email());
		String chave = RegrasDaComunidade.chave(empresa == null ? null : empresa.getId());
		Instant agora = agora();
		MembroDaComunidade membro = membros.findById(pessoa.contaId()).orElseGet(() -> criar(pessoa, chave, agora));
		if (membro.acompanhar(chave, buscaDoMembro(pessoa.nome(), membro.getLinha(), JsonDoPerfil.temas(membro.getTemas())), agora)) {
			// As consultas da comunidade são SQL: a comunidade e o nome de hoje já precisam estar no banco.
			membros.flush();
		}
		return new Contexto(pessoa.contaId(), pessoa.nome(), pessoa.foto(), chave, empresa == null ? null : empresa.getNome(), membro);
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
