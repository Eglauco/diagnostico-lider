package br.com.diagnosticolider.suporte;

import java.io.IOException;
import java.time.Duration;
import java.util.Optional;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.diagnosticolider.portal.CookiePortal;
import br.com.diagnosticolider.portal.PortalService.Pessoa;
import br.com.diagnosticolider.suporte.SuporteDtos.Abrir;
import br.com.diagnosticolider.suporte.SuporteDtos.Agora;
import br.com.diagnosticolider.suporte.SuporteDtos.Avaliar;
import br.com.diagnosticolider.suporte.SuporteDtos.Conversa;
import br.com.diagnosticolider.suporte.SuporteDtos.Encerrar;
import br.com.diagnosticolider.suporte.SuporteDtos.Escrever;
import br.com.diagnosticolider.suporte.SuporteDtos.Estado;
import br.com.diagnosticolider.suporte.SuporteDtos.Inicio;
import br.com.diagnosticolider.suporte.SuporteDtos.Ler;
import br.com.diagnosticolider.suporte.SuporteDtos.Lista;
import br.com.diagnosticolider.suporte.SuporteDtos.Responder;
import jakarta.servlet.http.HttpServletRequest;

/**
 * O Suporte de quem está conectado ao portal, no site e no app. Tudo o que grava devolve o estado e as mensagens depois da última que o
 * aparelho já tem (?depois=), e a tela junta sempre do mesmo jeito.
 */
@RestController
@RequestMapping("/api/portal/suporte")
class SuporteController {

	private final SuporteDoLider suporte;

	private final ImagensDoSuporte imagens;

	private final CopiaDoAtendimento copia;

	private final LiderNaTela naTela;

	SuporteController(SuporteDoLider suporte, ImagensDoSuporte imagens, CopiaDoAtendimento copia, LiderNaTela naTela) {
		this.suporte = suporte;
		this.imagens = imagens;
		this.copia = copia;
		this.naTela = naTela;
	}

	@GetMapping
	Inicio inicio(Pessoa p) {
		return suporte.inicio(p);
	}

	/** O que a barra que acompanha o líder precisa. */
	@GetMapping("/agora")
	Agora agora(Pessoa p) {
		return suporte.agora(p);
	}

	@GetMapping("/atendimentos")
	Lista lista(Pessoa p, @RequestParam(required = false) Long antes) {
		return suporte.lista(p, antes);
	}

	@PostMapping("/atendimentos")
	Conversa abrir(Pessoa p, @RequestBody Abrir pedido, HttpServletRequest request) {
		return suporte.abrir(p, CookiePortal.peloApp(request), pedido);
	}

	/** aqui: a tela está aberta e visível (para quem consulta de tempos em tempos, sem a linha do tempo real). */
	@GetMapping("/atendimentos/{id}")
	Conversa conversa(Pessoa p, @PathVariable long id, @RequestParam(defaultValue = "0") long depois, @RequestParam(defaultValue = "false") boolean aqui) {
		if (aqui) {
			naTela.chegou(p.contaId());
		}
		return suporte.conversa(p, id, depois);
	}

	@PostMapping("/atendimentos/{id}/mensagens")
	Conversa escrever(Pessoa p, @PathVariable long id, @RequestBody Escrever pedido, @RequestParam(defaultValue = "0") long depois) {
		return suporte.escrever(p, id, pedido, depois);
	}

	@PostMapping(value = "/atendimentos/{id}/imagens", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	Conversa imagem(Pessoa p, @PathVariable long id, @RequestPart("arquivo") MultipartFile arquivo, @RequestParam String chave,
			@RequestParam(defaultValue = "0") long depois) throws IOException {
		suporte.antesDaImagem(p, id);
		return imagens.enviar(id, arquivo.getBytes(), imagem -> suporte.imagem(p, id, chave, imagem, depois));
	}

	/** Só para quem é do atendimento. A imagem de um endereço nunca muda: o navegador guarda. */
	@GetMapping("/atendimentos/{id}/imagens/{chave}.jpg")
	ResponseEntity<byte[]> imagem(Pessoa p, @PathVariable long id, @PathVariable String chave) {
		return jpeg(suporte.temImagem(p, id, chave) ? imagens.ler(id, chave) : Optional.empty());
	}

	@PutMapping("/atendimentos/{id}/leitura")
	Estado ler(Pessoa p, @PathVariable long id, @RequestBody Ler pedido) {
		return suporte.ler(p, id, pedido.ate());
	}

	@PostMapping("/atendimentos/{id}/resolveu")
	Conversa resolveu(Pessoa p, @PathVariable long id, @RequestBody Responder pedido, @RequestParam(defaultValue = "0") long depois) {
		return suporte.resolveu(p, id, Boolean.TRUE.equals(pedido.sim()), depois);
	}

	@PostMapping("/atendimentos/{id}/encerrar")
	Conversa encerrar(Pessoa p, @PathVariable long id, @RequestBody Encerrar pedido, @RequestParam(defaultValue = "0") long depois) {
		return suporte.encerrar(p, id, pedido.resolveu(), depois);
	}

	@PostMapping("/atendimentos/{id}/reabrir")
	Conversa reabrir(Pessoa p, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		return suporte.reabrir(p, id, depois);
	}

	@PutMapping("/atendimentos/{id}/avaliacao")
	Estado avaliar(Pessoa p, @PathVariable long id, @RequestBody Avaliar pedido) {
		return suporte.avaliar(p, id, pedido);
	}

	@PostMapping("/atendimentos/{id}/copia")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void copia(Pessoa p, @PathVariable long id) {
		copia.paraOLider(p, id);
	}

	/** A foto de quem atende. */
	@GetMapping("/equipe/{usuario}/{chave}.jpg")
	ResponseEntity<byte[]> rosto(Pessoa p, @PathVariable long usuario, @PathVariable String chave) {
		return jpeg(imagens.rosto(usuario, chave));
	}

	static ResponseEntity<byte[]> jpeg(Optional<byte[]> bytes) {
		return bytes.map(b -> ResponseEntity.ok()
			.contentType(MediaType.IMAGE_JPEG)
			.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate().immutable())
			.body(b)).orElseGet(() -> ResponseEntity.notFound().cacheControl(CacheControl.noStore()).build());
	}

}
