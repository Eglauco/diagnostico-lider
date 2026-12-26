package br.com.diagnosticolider.mensagens;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** As Mensagens no painel: as chaves gerais, os números e as mensagens de uma denúncia. A equipe nunca abre uma conversa. */
@RestController
@RequestMapping("/api/admin/mensagens")
class MensagensAdminController {

	private final PainelDasMensagens painel;

	MensagensAdminController(PainelDasMensagens painel) {
		this.painel = painel;
	}

	@GetMapping("/geral")
	ChavesGerais.Geral geral() {
		return painel.geral();
	}

	@PutMapping("/geral")
	ChavesGerais.Geral trocar(@RequestBody PainelDasMensagens.Chaves novas) {
		return painel.trocar(novas);
	}

	@GetMapping("/numeros")
	PainelDasMensagens.Numeros numeros() {
		return painel.numeros();
	}

	/** Quem está sem trocar mensagens por decisão da equipe. */
	@GetMapping("/pausadas")
	List<PainelDasMensagens.Pausada> pausadas() {
		return painel.pausadas();
	}

	/** Acaba com a pausa antes do prazo (id: o da denúncia). */
	@PostMapping("/pausadas/{id}/liberar")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void liberar(@PathVariable long id) {
		painel.liberar(id);
	}

	/** Um POST, e não um GET: abrir as mensagens grava quem abriu. */
	@PostMapping("/denuncias/{id}/abrir")
	List<PainelDasMensagens.Denunciada> abrir(@PathVariable long id) {
		return painel.daDenuncia(id);
	}

}
