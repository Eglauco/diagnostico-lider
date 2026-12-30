package br.com.diagnosticolider.conteudos;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.portal.PortalService;
import jakarta.validation.constraints.NotBlank;

/** A página do player do app e as aulas exclusivas ({@link BilhetesDoPlayer}). */
@RestController
class PlayerDoAppController {

	record PedidoDoPlayer(@NotBlank(message = "Escolha o conteúdo.") String conteudo, @NotBlank(message = "Escolha a aula.") String aula) {
	}

	record BilheteDoPlayer(String bilhete) {
	}

	private final BilhetesDoPlayer bilhetes;

	PlayerDoAppController(BilhetesDoPlayer bilhetes) {
		this.bilhetes = bilhetes;
	}

	/** O app vai abrir uma aula exclusiva. */
	@PostMapping("/api/portal/player")
	BilheteDoPlayer emitir(PortalService.Pessoa pessoa, @RequestBody @Validated PedidoDoPlayer pedido) {
		return new BilheteDoPlayer(bilhetes.emitir(pessoa, pedido.conteudo(), pedido.aula()));
	}

	/** A página troca o bilhete pelo vídeo. */
	@GetMapping("/api/public/player/bilhete/{bilhete}")
	ResponseEntity<BilhetesDoPlayer.Video> trocar(@PathVariable String bilhete) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(bilhetes.trocar(bilhete).orElseThrow(() -> new NaoEncontradoException("Este endereço já não vale. Abra a aula de novo.")));
	}

	/** A página foi aberta só com o código do vídeo: 204 se ele é aberto, 403 se é de uma aula exclusiva. */
	@GetMapping("/api/public/player/video/{video}")
	ResponseEntity<Void> livre(@PathVariable String video) {
		return ResponseEntity.status(bilhetes.livre(video) ? HttpStatus.NO_CONTENT : HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore()).build();
	}

}
