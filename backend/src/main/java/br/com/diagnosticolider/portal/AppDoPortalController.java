package br.com.diagnosticolider.portal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.PortalDtos.Cadastro;
import br.com.diagnosticolider.portal.PortalDtos.Entrar;
import br.com.diagnosticolider.portal.PortalDtos.ExcluirConta;
import br.com.diagnosticolider.portal.PortalDtos.NovaSenha;
import br.com.diagnosticolider.portal.PortalDtos.PedirCodigo;
import br.com.diagnosticolider.portal.PortalDtos.PessoaDto;
import br.com.diagnosticolider.temporeal.TempoReal;
import jakarta.servlet.http.HttpServletRequest;

/**
 * O que é só do app Liderança Adulta (Android e iOS). O resto da API é a mesma do site (/api/portal), com o token
 * no cabeçalho {@code Authorization: Bearer} no lugar do cookie ({@link CookiePortal}).
 * <p>
 * Aqui o app entra, cria a conta (direto, sem o diagnóstico: decisão do dono em 21/12/2026), troca a senha
 * esquecida e sai. O token volta no corpo da resposta, nunca em cookie, e o app o guarda no cofre do aparelho. Nada
 * aqui lê cookie, por isso o CSRF não se aplica a /api/app (SegurancaConfig).
 * <p>
 * Os contratos só crescem: campo novo é opcional e nada se renomeia, porque versões antigas do app seguem em uso por
 * meses. O que mudar de forma incompatível ganha /api/app/v2.
 */
@RestController
@RequestMapping("/api/app/v1")
class AppDoPortalController {

	/** O que o app manda para dizer qual aparelho é (o User-Agent do app não diz nada útil). */
	static final String CABECALHO_DO_APARELHO = "X-App-Aparelho";

	private static final int MAXIMO_APARELHO = 120;

	private final PortalService portal;

	private final IndicacoesDoPortal indicacoes;

	private final ExclusaoDaConta exclusao;

	private final TempoReal tempoReal;

	private final AcessoAosExclusivos acesso;

	private final String versaoMinima;

	private final String versaoRecomendada;

	private final String aviso;

	AppDoPortalController(PortalService portal, IndicacoesDoPortal indicacoes, ExclusaoDaConta exclusao, TempoReal tempoReal,
			AcessoAosExclusivos acesso,
			@Value("${app.aplicativo.versao-minima:1.0.0}") String versaoMinima,
			@Value("${app.aplicativo.versao-recomendada:1.0.0}") String versaoRecomendada,
			@Value("${app.aplicativo.aviso:}") String aviso) {
		this.portal = portal;
		this.indicacoes = indicacoes;
		this.exclusao = exclusao;
		this.tempoReal = tempoReal;
		this.acesso = acesso;
		this.versaoMinima = versaoMinima;
		this.versaoRecomendada = versaoRecomendada;
		this.aviso = aviso == null || aviso.isBlank() ? null : aviso.strip();
	}

	/**
	 * O token do aparelho e quem entrou. pessoa: o mesmo formato de /api/portal/sessao.
	 */
	record SessaoDoApp(String token, PessoaDto pessoa) {
	}

	/**
	 * A configuração que o app lê ao abrir. Abaixo da versão mínima, o app pede para atualizar; abaixo da
	 * recomendada, avisa. aviso: um recado de manutenção (null: nenhum).
	 */
	record ConfiguracaoDoApp(String versaoMinima, String versaoRecomendada, String aviso) {
	}

	@GetMapping("/config")
	ResponseEntity<ConfiguracaoDoApp> configuracao() {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(5)).cachePublic())
			.body(new ConfiguracaoDoApp(versaoMinima, versaoRecomendada, aviso));
	}

	/** O código por e-mail: criar o acesso (qualquer e-mail, no app), trocar a senha esquecida ou excluir a conta. */
	@PostMapping("/codigo")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void pedirCodigo(@RequestBody @Validated PedirCodigo pedido, HttpServletRequest request) {
		portal.pedirCodigo(pedido.email(), pedido.finalidade(), request.getRemoteAddr(), true);
	}

	@PostMapping("/cadastro")
	SessaoDoApp criar(@RequestBody @Validated Cadastro pedido, HttpServletRequest request) {
		return sessaoDe(portal.criarConta(pedido.email(), pedido.codigo(), pedido.senha(), pedido.nome(),
				request.getRemoteAddr(), aparelho(request), true, pedido.termos()));
	}

	@PostMapping("/entrar")
	SessaoDoApp entrar(@RequestBody @Validated Entrar pedido, HttpServletRequest request) {
		return sessaoDe(portal.entrar(pedido.email(), pedido.senha(), request.getRemoteAddr(), aparelho(request), true));
	}

	@PostMapping("/senha")
	SessaoDoApp redefinirSenha(@RequestBody @Validated NovaSenha pedido, HttpServletRequest request) {
		var entrada = portal.redefinirSenha(pedido.email(), pedido.codigo(), pedido.senha(), request.getRemoteAddr(), aparelho(request), true);
		// Os outros aparelhos saíram da conta: as linhas do tempo real deles também.
		tempoReal.fechar(entrada.pessoa().contaId());
		return sessaoDe(entrada);
	}

	/**
	 * Exclui a conta (Meu perfil, no app) com o código que foi por e-mail. Os aparelhos conectados saem junto: depois
	 * disso, o token deste aparelho não vale mais.
	 */
	@PostMapping("/excluir-conta")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void excluirConta(@RequestBody @Validated ExcluirConta pedido, HttpServletRequest request) {
		exclusao.excluir(pedido.email(), pedido.codigo(), request.getRemoteAddr(), true);
	}

	/** Sai deste aparelho: o token deixa de valer na hora. */
	@PostMapping("/sair")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void sair(HttpServletRequest request) {
		String token = CookiePortal.ler(request);
		portal.sair(token);
		tempoReal.fecharAcesso(token);
	}

	private SessaoDoApp sessaoDe(PortalService.Entrada entrada) {
		var pessoa = entrada.pessoa();
		return new SessaoDoApp(entrada.token(),
				PessoaDto.de(pessoa, indicacoes.conteudosDoEmail(pessoa.email()), acesso.naSessao(pessoa).orElse(null)));
	}

	/** "App · iPhone 16 · iOS 26.2": o que a pessoa reconhece na lista de aparelhos. */
	private static String aparelho(HttpServletRequest request) {
		String doApp = request.getHeader(CABECALHO_DO_APARELHO);
		String descricao = "App · " + (doApp == null || doApp.isBlank() ? request.getHeader(HttpHeaders.USER_AGENT) : doApp.strip());
		return descricao.length() > MAXIMO_APARELHO ? descricao.substring(0, MAXIMO_APARELHO) : descricao;
	}

}
