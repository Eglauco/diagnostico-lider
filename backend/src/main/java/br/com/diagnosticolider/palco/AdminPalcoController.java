package br.com.diagnosticolider.palco;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.palco.PalcoDtos.DadosPalco;
import br.com.diagnosticolider.palco.PalcoDtos.PalcoItem;

/** Os palcos de uma empresa no painel: criar, encerrar, zerar as respostas de teste e a planilha. */
@RestController
@RequestMapping("/api/admin/empresas/{empresaId}/palcos")
class AdminPalcoController {

	private static final MediaType XLSX = MediaType
		.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

	private final PalcoService palcos;

	AdminPalcoController(PalcoService palcos) {
		this.palcos = palcos;
	}

	@GetMapping
	List<PalcoItem> listar(@PathVariable Long empresaId) {
		return palcos.listar(empresaId);
	}

	@PostMapping
	PalcoItem criar(@PathVariable Long empresaId, @RequestBody DadosPalco dados) {
		return palcos.criar(empresaId, dados);
	}

	@PutMapping("/{palcoId}")
	PalcoItem renomear(@PathVariable Long empresaId, @PathVariable Long palcoId, @RequestBody DadosPalco dados) {
		return palcos.renomear(empresaId, palcoId, dados);
	}

	@PostMapping("/{palcoId}/encerrar")
	PalcoItem encerrar(@PathVariable Long empresaId, @PathVariable Long palcoId) {
		return palcos.encerrar(empresaId, palcoId);
	}

	@PostMapping("/{palcoId}/reabrir")
	PalcoItem reabrir(@PathVariable Long empresaId, @PathVariable Long palcoId) {
		return palcos.reabrir(empresaId, palcoId);
	}

	@DeleteMapping("/{palcoId}")
	ResponseEntity<Void> excluir(@PathVariable Long empresaId, @PathVariable Long palcoId) {
		palcos.excluir(empresaId, palcoId);
		return ResponseEntity.noContent().build();
	}

	/** Zera as respostas (as de teste, antes da palestra): o QR Code e o telão continuam. */
	@DeleteMapping("/{palcoId}/respostas")
	PalcoItem zerar(@PathVariable Long empresaId, @PathVariable Long palcoId) {
		return palcos.zerar(empresaId, palcoId);
	}

	/** As respostas em Excel, sem identificação. */
	@GetMapping("/{palcoId}/respostas.xlsx")
	ResponseEntity<byte[]> planilha(@PathVariable Long empresaId, @PathVariable Long palcoId) {
		PalcoService.Arquivo arquivo = palcos.planilha(empresaId, palcoId);
		var disposicao = ContentDisposition.attachment().filename(arquivo.nome(), StandardCharsets.UTF_8).build();
		return ResponseEntity.ok()
			.contentType(XLSX)
			.header(HttpHeaders.CONTENT_DISPOSITION, disposicao.toString())
			.cacheControl(CacheControl.noStore())
			.body(arquivo.conteudo());
	}

}
