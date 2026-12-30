package br.com.diagnosticolider.portal;

import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.PortalDtos.AceitarTermos;
import br.com.diagnosticolider.portal.PortalDtos.Cadastro;
import br.com.diagnosticolider.portal.PortalDtos.Entrar;
import br.com.diagnosticolider.portal.PortalDtos.Estado;
import br.com.diagnosticolider.portal.PortalDtos.ExcluirConta;
import br.com.diagnosticolider.portal.PortalDtos.MudarEstado;
import br.com.diagnosticolider.portal.PortalDtos.NovaSenha;
import br.com.diagnosticolider.portal.PortalDtos.PedirCodigo;
import br.com.diagnosticolider.portal.PortalDtos.PessoaDto;
import br.com.diagnosticolider.portal.PortalDtos.Sessao;
import br.com.diagnosticolider.portal.PortalDtos.TentativaEnviada;
import br.com.diagnosticolider.portal.PortalDtos.Uso;
import br.com.diagnosticolider.temporeal.TempoReal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * A API do Portal do Líder. Entrar, criar o acesso e trocar a senha não precisam de conta; o resto
 * recebe a {@link PortalService.Pessoa} do cookie (sem cookie válido, 401). As chamadas que alteram
 * dados levam o token CSRF, como no painel.
 */
@RestController
@RequestMapping("/api/portal")
class PortalController {

	private final PortalService portal;

	private final UsoNoPortal uso;

	private final IndicacoesDoPortal indicacoes;

	private final TentativasNoPortal tentativas;

	private final JornadaDoLider jornada;

	private final AvisosDoPortal avisos;

	private final ExclusaoDaConta exclusao;

	private final EstadoDoLider estadoDoLider;

	private final TempoReal tempoReal;

	private final AcessoAosExclusivos acesso;

	PortalController(PortalService portal, UsoNoPortal uso, IndicacoesDoPortal indicacoes, TentativasNoPortal tentativas,
			JornadaDoLider jornada, AvisosDoPortal avisos, ExclusaoDaConta exclusao, EstadoDoLider estadoDoLider, TempoReal tempoReal,
			AcessoAosExclusivos acesso) {
		this.portal = portal;
		this.uso = uso;
		this.indicacoes = indicacoes;
		this.tentativas = tentativas;
		this.jornada = jornada;
		this.avisos = avisos;
		this.exclusao = exclusao;
		this.estadoDoLider = estadoDoLider;
		this.tempoReal = tempoReal;
		this.acesso = acesso;
	}

	/** Quem está neste aparelho (null: ninguém). Também entrega o cookie XSRF-TOKEN do login. */
	@GetMapping("/sessao")
	Sessao sessao(HttpServletRequest request, HttpServletResponse response, CsrfToken csrf) {
		csrf.getToken();
		String token = CookiePortal.ler(request);
		var pessoa = portal.pessoa(token).orElse(null);
		if (pessoa == null) {
			if (token != null) {
				CookiePortal.apagar(request, response);
			}
			return new Sessao(null);
		}
		if (pessoa.renovado()) {
			CookiePortal.gravar(request, response, token);
		}
		return sessaoDe(pessoa);
	}

	/** Manda o código (criar o acesso ou trocar a senha). Para quem não tem acesso, responde igual. */
	@PostMapping("/codigo")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void pedirCodigo(@RequestBody @Validated PedirCodigo pedido, HttpServletRequest request) {
		portal.pedirCodigo(pedido.email(), pedido.finalidade(), request.getRemoteAddr());
	}

	@PostMapping("/cadastro")
	Sessao criar(@RequestBody @Validated Cadastro pedido, HttpServletRequest request, HttpServletResponse response) {
		var entrada = portal.criarConta(pedido.email(), pedido.codigo(), pedido.senha(), pedido.nome(),
				request.getRemoteAddr(), request.getHeader(HttpHeaders.USER_AGENT), false, pedido.termos());
		CookiePortal.gravar(request, response, entrada.token());
		return sessaoDe(entrada.pessoa());
	}

	@PostMapping("/entrar")
	Sessao entrar(@RequestBody @Validated Entrar pedido, HttpServletRequest request, HttpServletResponse response) {
		var entrada = portal.entrar(pedido.email(), pedido.senha(), request.getRemoteAddr(),
				request.getHeader(HttpHeaders.USER_AGENT));
		CookiePortal.gravar(request, response, entrada.token());
		return sessaoDe(entrada.pessoa());
	}

	@PostMapping("/senha")
	Sessao redefinirSenha(@RequestBody @Validated NovaSenha pedido, HttpServletRequest request,
			HttpServletResponse response) {
		var entrada = portal.redefinirSenha(pedido.email(), pedido.codigo(), pedido.senha(), request.getRemoteAddr(),
				request.getHeader(HttpHeaders.USER_AGENT));
		// Os outros aparelhos saíram da conta: as linhas do tempo real deles também.
		tempoReal.fechar(entrada.pessoa().contaId());
		CookiePortal.gravar(request, response, entrada.token());
		return sessaoDe(entrada.pessoa());
	}

	/** Quem já tem conta aceita os Termos de uso (site e app). */
	@PostMapping("/termos")
	Sessao aceitarTermos(PortalService.Pessoa pessoa, @RequestBody @Validated AceitarTermos pedido, HttpServletRequest request) {
		return sessaoDe(portal.aceitarTermos(pessoa, pedido.versao(), CookiePortal.peloApp(request)));
	}

	/**
	 * Exclui a conta com o código do e-mail: a página pública /excluir-conta (o Google pede um caminho na web, sem o
	 * app). Quem não tem conta nunca recebe o código, então a resposta não revela quem tem.
	 */
	@PostMapping("/excluir-conta")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void excluirConta(@RequestBody @Validated ExcluirConta pedido, HttpServletRequest request) {
		exclusao.excluir(pedido.email(), pedido.codigo(), request.getRemoteAddr(), false);
	}

	@PostMapping("/sair")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void sair(HttpServletRequest request, HttpServletResponse response) {
		String token = CookiePortal.ler(request);
		portal.sair(token);
		tempoReal.fecharAcesso(token);
		CookiePortal.apagar(request, response);
	}

	@GetMapping("/estado")
	Estado estado(PortalService.Pessoa pessoa) {
		return new Estado(portal.estado(pessoa));
	}

	/** Junta só o que mudou neste aparelho e devolve o estado já com o que os outros fizeram. */
	@PatchMapping("/estado")
	Estado mudarEstado(PortalService.Pessoa pessoa, @RequestBody MudarEstado pedido) {
		Estado junto = new Estado(estadoDoLider.mudar(pessoa.contaId(), pedido.mudancas()));
		// Começou ou concluiu um conteúdo: o sino se atualiza na próxima leitura.
		avisos.mudou(pessoa.contaId());
		return junto;
	}

	/** O estado inteiro de uma vez: só para as abas do site abertas desde antes do PATCH. */
	@PutMapping("/estado")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void salvarEstado(PortalService.Pessoa pessoa, @RequestBody Estado estado) {
		portal.salvarEstado(pessoa, estado.dados());
		// Começou ou concluiu um conteúdo, mudou a meta ou a pausa: o sino se atualiza na próxima leitura.
		avisos.mudou(pessoa.contaId());
	}

	/**
	 * O aviso do portal: o tempo assistido numa aula (o player manda a cada 30 s enquanto o vídeo toca)
	 * ou só que a pessoa está no portal (abrir e navegar mantêm a visita aberta).
	 */
	@PostMapping("/uso")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void uso(PortalService.Pessoa pessoa, @RequestBody @Validated Uso aviso) {
		// Um exclusivo sem o plano não soma estudo: o tempo vale pontos e o certificado.
		if (acesso.assiste(pessoa, aviso.conteudo())) {
			uso.registrar(pessoa.contaId(), aviso.conteudo(), aviso.aula(), aviso.segundos(), aviso.aparelho());
		}
	}

	/**
	 * Terminou a avaliação de um módulo: a nota é calculada aqui, com o gabarito, e a tentativa fica
	 * guardada (o painel do administrador vê na aba Avaliações). Devolve os acertos, o total e o número da tentativa.
	 */
	@PostMapping("/tentativas")
	TentativasNoPortal.Resultado tentativa(PortalService.Pessoa pessoa, @RequestBody @Validated TentativaEnviada t) {
		acesso.exigir(pessoa, t.conteudo());
		TentativasNoPortal.Resultado resultado = tentativas.registrar(pessoa.contaId(), t.chave(), t.conteudo(), t.modulo(),
				t.duracao(), t.aparelho(),
				t.respostas().stream().map(r -> new TentativasNoPortal.Enviada(r.pergunta(), r.alternativa(), r.segundos())).toList());
		// A revisão sugerida e o certificado dependem da nota: o sino se atualiza na próxima leitura.
		avisos.mudou(pessoa.contaId());
		return resultado;
	}

	/**
	 * A Minha jornada de quem está conectado: o próprio uso do portal, as notas das avaliações (só as
	 * notas), os diagnósticos e as indicações do gestor. Nunca de outra pessoa: não recebe id.
	 */
	@GetMapping("/jornada")
	JornadaDoLider.Jornada jornada(PortalService.Pessoa pessoa) {
		return jornada.daPessoa(pessoa);
	}

	/** A pessoa conectada, com os conteúdos que o gestor indicou a ela. */
	private Sessao sessaoDe(PortalService.Pessoa pessoa) {
		return new Sessao(PessoaDto.de(pessoa, indicacoes.conteudosDoEmail(pessoa.email()), acesso.naSessao(pessoa).orElse(null)));
	}

	/** O convite do fim do diagnóstico: o e-mail e o nome já preenchidos, e se a conta já existe. */
	@GetMapping("/convite/{diagnostico}")
	PortalService.Convite convite(@PathVariable UUID diagnostico) {
		return portal.convite(diagnostico);
	}

}
