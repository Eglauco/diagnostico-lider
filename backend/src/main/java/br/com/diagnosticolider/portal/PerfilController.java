package br.com.diagnosticolider.portal;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.PortalDtos.DadosDoPerfil;
import br.com.diagnosticolider.portal.PortalDtos.PerfilSalvo;
import br.com.diagnosticolider.portal.PortalDtos.PessoaDto;
import br.com.diagnosticolider.portal.PortalDtos.Sessao;
import br.com.diagnosticolider.portal.PortalDtos.TrocarSenha;
import br.com.diagnosticolider.temporeal.TempoReal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Meu perfil do Portal do Líder (/api/portal/perfil): o nome, o WhatsApp, a foto e a senha de quem está
 * conectado. O que muda o topo do portal (o nome, a foto) volta com a pessoa atualizada.
 */
@RestController
@RequestMapping("/api/portal/perfil")
class PerfilController {

	private final PerfilDoPortal perfis;

	private final PortalService portal;

	private final IndicacoesDoPortal indicacoes;

	private final TempoReal tempoReal;

	private final AcessoAosExclusivos acesso;

	PerfilController(PerfilDoPortal perfis, PortalService portal, IndicacoesDoPortal indicacoes, TempoReal tempoReal, AcessoAosExclusivos acesso) {
		this.perfis = perfis;
		this.portal = portal;
		this.indicacoes = indicacoes;
		this.tempoReal = tempoReal;
		this.acesso = acesso;
	}

	@GetMapping
	PerfilDoPortal.Perfil perfil(PortalService.Pessoa pessoa) {
		return perfis.perfil(pessoa);
	}

	@PutMapping
	PerfilSalvo salvar(@RequestBody @Validated DadosDoPerfil pedido, PortalService.Pessoa pessoa) {
		return salvo(perfis.salvarDados(pessoa, pedido.nome(), pedido.whatsapp()));
	}

	/** A foto quadrada em duas larguras (128 e 480), já em JPEG. */
	@PutMapping(value = "/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	PerfilSalvo trocarFoto(@RequestPart("tamanho128") MultipartFile pequena, @RequestPart("tamanho480") MultipartFile grande,
			PortalService.Pessoa pessoa) throws IOException {
		return salvo(perfis.trocarFoto(pessoa, Map.of(128, pequena.getBytes(), 480, grande.getBytes())));
	}

	@DeleteMapping("/foto")
	PerfilSalvo tirarFoto(PortalService.Pessoa pessoa) {
		return salvo(perfis.tirarFoto(pessoa));
	}

	/**
	 * A foto, só para a dona da conta. O endereço muda a cada foto nova (a chave), então o navegador
	 * guarda esta por muito tempo, só para ele (private).
	 */
	@GetMapping("/foto/{chave}/{largura}.jpg")
	ResponseEntity<byte[]> foto(@PathVariable String chave, @PathVariable int largura, PortalService.Pessoa pessoa) {
		return perfis.foto(pessoa, chave, largura)
			.map(jpeg -> ResponseEntity.ok()
				.contentType(MediaType.IMAGE_JPEG)
				.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate().immutable())
				.body(jpeg))
			.orElseGet(() -> ResponseEntity.notFound().cacheControl(CacheControl.noStore()).build());
	}

	/**
	 * Trocar a senha com a senha atual. Os outros aparelhos saem; este recebe um acesso novo no cookie
	 * e continua conectado.
	 */
	@PutMapping("/senha")
	Sessao trocarSenha(@RequestBody @Validated TrocarSenha pedido, PortalService.Pessoa pessoa, HttpServletRequest request,
			HttpServletResponse response) {
		var entrada = portal.trocarSenha(pessoa, pedido.senhaAtual(), pedido.novaSenha(), request.getRemoteAddr(),
				request.getHeader(HttpHeaders.USER_AGENT), CookiePortal.ler(request), CookiePortal.peloApp(request));
		// Os outros aparelhos saíram: as linhas do tempo real também (este volta sozinho, com o acesso novo).
		tempoReal.fechar(pessoa.contaId());
		CookiePortal.gravar(request, response, entrada.token());
		return new Sessao(pessoaDto(entrada.pessoa()));
	}

	private PerfilSalvo salvo(PerfilDoPortal.Salvo salvo) {
		return new PerfilSalvo(salvo.perfil(), pessoaDto(salvo.pessoa()));
	}

	private PessoaDto pessoaDto(PortalService.Pessoa pessoa) {
		return PessoaDto.de(pessoa, indicacoes.conteudosDoEmail(pessoa.email()), acesso.naSessao(pessoa).orElse(null));
	}

}
