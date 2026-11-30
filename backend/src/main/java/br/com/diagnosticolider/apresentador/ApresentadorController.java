package br.com.diagnosticolider.apresentador;

import java.io.IOException;
import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import jakarta.validation.constraints.Size;

/** A marca de quem apresenta: o painel lê e muda; a logo é servida pelo backend quando está no disco. */
@RestController
class ApresentadorController {

	private final ApresentadorService service;

	ApresentadorController(ApresentadorService service) {
		this.service = service;
	}

	record Dados(@Size(max = 80, message = "Use até 80 caracteres no nome.") String nome,
			@Size(max = 120, message = "Use até 120 caracteres no site.") String site) {
	}

	@GetMapping("/api/admin/apresentador")
	ApresentadorService.Marca marca() {
		return service.marca();
	}

	/** Nome e site: o que vier vazio fica sem. */
	@PutMapping("/api/admin/apresentador")
	ApresentadorService.Marca atualizar(@RequestBody @Validated Dados pedido) {
		return service.atualizar(new ApresentadorService.Dados(pedido.nome(), pedido.site()));
	}

	/** O painel envia um PNG já preparado (reduzido e sem bordas sobrando), como a logo das empresas. */
	@PutMapping(value = "/api/admin/apresentador/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ApresentadorService.Marca enviarLogo(@RequestPart("arquivo") MultipartFile arquivo) throws IOException {
		return service.gravarLogo(arquivo.getBytes());
	}

	@DeleteMapping("/api/admin/apresentador/logo")
	ApresentadorService.Marca removerLogo() {
		return service.removerLogo();
	}

	@GetMapping("/api/public/apresentador/logo-v{versao}.png")
	ResponseEntity<byte[]> logo(@PathVariable int versao) {
		return service.lerLogo(versao)
			.map(png -> ResponseEntity.ok()
				.contentType(MediaType.IMAGE_PNG)
				.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
				.body(png))
			.orElseGet(() -> ResponseEntity.notFound().build());
	}

}
