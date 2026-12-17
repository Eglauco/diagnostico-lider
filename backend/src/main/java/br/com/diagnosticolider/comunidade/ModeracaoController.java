package br.com.diagnosticolider.comunidade;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.ModeracaoDtos.Contestar;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Denunciar;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Moderacao;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As denúncias no portal (/api/portal/comunidade): denunciar, a página da decisão sobre uma publicação sua (só para
 * quem escreveu) e o pedido de revisão.
 */
@RestController
@RequestMapping("/api/portal/comunidade")
class ModeracaoController {

	private final ModeracaoDaComunidade moderacao;

	ModeracaoController(ModeracaoDaComunidade moderacao) {
		this.moderacao = moderacao;
	}

	@PostMapping("/denuncias")
	ResponseEntity<Void> denunciar(@RequestBody Denunciar pedido, PortalService.Pessoa pessoa) {
		moderacao.denunciar(pessoa, pedido);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/contestacoes")
	ResponseEntity<Void> contestar(@RequestBody Contestar pedido, PortalService.Pessoa pessoa) {
		moderacao.contestar(pessoa, pedido);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/moderacao/{id}")
	Moderacao decisao(@PathVariable String id, PortalService.Pessoa pessoa) {
		return moderacao.decisao(pessoa, id);
	}

}
