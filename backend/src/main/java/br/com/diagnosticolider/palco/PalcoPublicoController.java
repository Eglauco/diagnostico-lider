package br.com.diagnosticolider.palco;

import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.palco.PalcoDtos.AoVivo;
import br.com.diagnosticolider.palco.PalcoDtos.PalcoPublico;
import br.com.diagnosticolider.palco.PalcoDtos.Responder;
import br.com.diagnosticolider.palco.PalcoDtos.Resultado;
import br.com.diagnosticolider.palco.PalcoDtos.Telao;
import jakarta.servlet.http.HttpServletRequest;

/**
 * O Modo Palco sem login: o celular da plateia (/p/{codigo}) e o telão (/telao/{chave}), que abre
 * em qualquer computador do evento só com a chave.
 */
@RestController
@RequestMapping("/api/public")
class PalcoPublicoController {

	private final PalcoService palcos;

	private final ProtecaoPalco protecao;

	PalcoPublicoController(PalcoService palcos, ProtecaoPalco protecao) {
		this.palcos = palcos;
		this.protecao = protecao;
	}

	@GetMapping("/palcos/{codigo}")
	PalcoPublico abrir(@PathVariable String codigo) {
		return palcos.abrir(codigo);
	}

	@PostMapping("/palcos/{codigo}/respostas")
	Resultado responder(@PathVariable String codigo, @RequestBody Responder pedido, HttpServletRequest request) {
		protecao.conferir(request.getRemoteAddr());
		return palcos.responder(codigo, pedido);
	}

	@GetMapping("/palcos/{codigo}/respostas/{id}")
	Resultado resultado(@PathVariable String codigo, @PathVariable UUID id) {
		return palcos.resultado(codigo, id);
	}

	@GetMapping("/telao/{chave}")
	Telao telao(@PathVariable String chave) {
		return palcos.telao(chave);
	}

	/** O telão busca a cada poucos segundos: nada de cache no caminho. */
	@GetMapping("/telao/{chave}/ao-vivo")
	ResponseEntity<AoVivo> aoVivo(@PathVariable String chave) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(palcos.aoVivo(chave));
	}

}
