package br.com.diagnosticolider.loja;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;

/**
 * O arquivo de agenda de um encontro. Abre sem senha, porque quem o pede é o aplicativo de agenda (o e-mail, o Safari do iPhone, o Outlook):
 * o endereço é um código que não dá para adivinhar, e o arquivo diz só o nome e a hora do encontro. O link da sala fica em Meus pedidos.
 */
@RestController
class AgendaDoEncontroController {

	private static final MediaType AGENDA = new MediaType("text", "calendar", StandardCharsets.UTF_8);

	private final EncontrosDaLoja encontros;

	AgendaDoEncontroController(EncontrosDaLoja encontros) {
		this.encontros = encontros;
	}

	@GetMapping("/api/public/loja/agenda/{codigo}.ics")
	ResponseEntity<byte[]> arquivo(@PathVariable String codigo) {
		String ics = codigo(codigo) == null ? null : encontros.arquivo(codigo(codigo)).orElse(null);
		if (ics == null) {
			throw new NaoEncontradoException("Este encontro não está mais na agenda. Veja em Meus pedidos.");
		}
		return ResponseEntity.ok()
			.contentType(AGENDA)
			.cacheControl(CacheControl.noStore())
			.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename("encontro.ics").build().toString())
			.body(ics.getBytes(StandardCharsets.UTF_8));
	}

	private static UUID codigo(String texto) {
		try {
			return UUID.fromString(texto);
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

}
