package br.com.diagnosticolider.mensagens;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.mensagens.MensagensDtos.Ajustar;
import br.com.diagnosticolider.mensagens.MensagensDtos.Ajustes;
import br.com.diagnosticolider.mensagens.MensagensDtos.Busca;
import br.com.diagnosticolider.mensagens.MensagensDtos.Contador;
import br.com.diagnosticolider.mensagens.MensagensDtos.ContarComoFoi;
import br.com.diagnosticolider.mensagens.MensagensDtos.ConversaAberta;
import br.com.diagnosticolider.mensagens.MensagensDtos.DenunciarMensagens;
import br.com.diagnosticolider.mensagens.MensagensDtos.Editar;
import br.com.diagnosticolider.mensagens.MensagensDtos.Escrever;
import br.com.diagnosticolider.mensagens.MensagensDtos.Gravada;
import br.com.diagnosticolider.mensagens.MensagensDtos.Inicio;
import br.com.diagnosticolider.mensagens.MensagensDtos.Item;
import br.com.diagnosticolider.mensagens.MensagensDtos.Junto;
import br.com.diagnosticolider.mensagens.MensagensDtos.Leitura;
import br.com.diagnosticolider.mensagens.MensagensDtos.Mudancas;
import br.com.diagnosticolider.mensagens.MensagensDtos.Opcoes;
import br.com.diagnosticolider.mensagens.MensagensDtos.PaginaDeMensagens;
import br.com.diagnosticolider.mensagens.MensagensDtos.ParaQuem;
import br.com.diagnosticolider.mensagens.MensagensDtos.PerguntaSugerida;
import br.com.diagnosticolider.mensagens.MensagensDtos.Rascunho;
import br.com.diagnosticolider.mensagens.MensagensDtos.Reagir;
import br.com.diagnosticolider.mensagens.MensagensDtos.ResponderOlhares;
import br.com.diagnosticolider.mensagens.MensagensDtos.SituacaoNaTela;
import br.com.diagnosticolider.portal.PortalService.Pessoa;

/**
 * As Mensagens entre líderes, no site e no app. A conversa é o código do perfil da outra pessoa. Tudo o que grava passa por aqui; o
 * tempo real (/api/portal/tempo-real) só avisa.
 */
@RestController
@RequestMapping("/api/portal/mensagens")
class MensagensController {

	private final EntradaNasMensagens entrada;

	private final LeituraDasMensagens leitura;

	private final EscritaDasMensagens escrita;

	private final CartoesDaConversa cartoes;

	private final AjustesDasMensagens ajustes;

	private final DenunciasDeMensagens denuncias;

	MensagensController(EntradaNasMensagens entrada, LeituraDasMensagens leitura, EscritaDasMensagens escrita, CartoesDaConversa cartoes,
			AjustesDasMensagens ajustes, DenunciasDeMensagens denuncias) {
		this.entrada = entrada;
		this.leitura = leitura;
		this.escrita = escrita;
		this.cartoes = cartoes;
		this.ajustes = ajustes;
		this.denuncias = denuncias;
	}

	// ------------------------------------------------------------------ a lista e os ajustes

	@GetMapping
	Inicio inicio(Pessoa pessoa) {
		return leitura.inicio(entrada.entrar(pessoa));
	}

	@GetMapping("/contador")
	Contador contador(Pessoa pessoa) {
		return leitura.contador(pessoa);
	}

	@GetMapping("/ajustes")
	Ajustes ajustes(Pessoa pessoa) {
		return ajustes.ler(entrada.entrar(pessoa));
	}

	@PutMapping("/ajustes")
	Ajustes mudarAjustes(Pessoa pessoa, @RequestBody Ajustar novo) {
		return ajustes.mudar(pessoa, entrada.entrar(pessoa), novo);
	}

	@GetMapping("/pessoas")
	ParaQuem pessoas(Pessoa pessoa, @RequestParam(required = false) String tema, @RequestParam(required = false) String busca) {
		return leitura.pessoas(entrada.entrar(pessoa), tema, busca);
	}

	@GetMapping("/busca")
	Busca busca(Pessoa pessoa, @RequestParam(defaultValue = "") String q, @RequestParam(required = false) String codigo) {
		return leitura.busca(entrada.entrar(pessoa), q, codigo);
	}

	@GetMapping("/pergunta")
	PerguntaSugerida pergunta(Pessoa pessoa, @RequestParam String conteudo) {
		entrada.entrar(pessoa);
		return leitura.pergunta(conteudo);
	}

	// ------------------------------------------------------------------ uma conversa

	@GetMapping("/{codigo}")
	ConversaAberta conversa(Pessoa pessoa, @PathVariable String codigo) {
		return leitura.conversa(entrada.entrar(pessoa), codigo);
	}

	@GetMapping("/{codigo}/situacao")
	SituacaoNaTela situacao(Pessoa pessoa, @PathVariable String codigo) {
		return leitura.situacao(entrada.entrar(pessoa), codigo);
	}

	@GetMapping("/{codigo}/mensagens")
	PaginaDeMensagens pagina(Pessoa pessoa, @PathVariable String codigo, @RequestParam(required = false) Long antesDe,
			@RequestParam(required = false) Long desde) {
		return leitura.pagina(entrada.entrar(pessoa), codigo, antesDe, desde);
	}

	@GetMapping("/{codigo}/mudancas")
	Mudancas mudancas(Pessoa pessoa, @PathVariable String codigo, @RequestParam(defaultValue = "0") long desde) {
		return leitura.mudancas(entrada.entrar(pessoa), codigo, desde);
	}

	@PutMapping("/{codigo}/leitura")
	Contador ler(Pessoa pessoa, @PathVariable String codigo, @RequestBody Leitura pedido) {
		return escrita.ler(entrada.entrar(pessoa), codigo, pedido.ate() == null ? 0 : pedido.ate());
	}

	@PutMapping("/{codigo}/opcoes")
	Item opcoes(Pessoa pessoa, @PathVariable String codigo, @RequestBody Opcoes pedido) {
		return escrita.opcoes(entrada.entrar(pessoa), codigo, pedido);
	}

	@PutMapping("/{codigo}/rascunho")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void rascunho(Pessoa pessoa, @PathVariable String codigo, @RequestBody Rascunho pedido) {
		escrita.rascunho(entrada.entrar(pessoa), codigo, pedido.texto());
	}

	@DeleteMapping("/{codigo}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void limpar(Pessoa pessoa, @PathVariable String codigo) {
		escrita.limpar(entrada.entrar(pessoa), codigo);
	}

	@PostMapping("/{codigo}/aceitar")
	ConversaAberta aceitar(Pessoa pessoa, @PathVariable String codigo) {
		return escrita.aceitar(entrada.paraConversar(pessoa), codigo);
	}

	@PostMapping("/{codigo}/recusar")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void recusar(Pessoa pessoa, @PathVariable String codigo) {
		escrita.recusar(entrada.entrar(pessoa), codigo);
	}

	@PostMapping("/{codigo}/denuncias")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void denunciar(Pessoa pessoa, @PathVariable String codigo, @RequestBody DenunciarMensagens pedido) {
		denuncias.denunciar(entrada.entrar(pessoa), codigo, pedido);
	}

	// ------------------------------------------------------------------ as mensagens

	@PostMapping("/{codigo}/mensagens")
	Gravada escrever(Pessoa pessoa, @PathVariable String codigo, @RequestBody Escrever pedido) {
		return escrita.escrever(entrada.paraConversar(pessoa), codigo, pedido);
	}

	@PutMapping("/{codigo}/mensagens/{seq}")
	Gravada editar(Pessoa pessoa, @PathVariable String codigo, @PathVariable long seq, @RequestBody Editar pedido) {
		return escrita.editar(entrada.paraConversar(pessoa), codigo, seq, pedido.texto());
	}

	@DeleteMapping("/{codigo}/mensagens/{seq}")
	Gravada apagar(Pessoa pessoa, @PathVariable String codigo, @PathVariable long seq) {
		return escrita.apagar(entrada.entrar(pessoa), codigo, seq);
	}

	@PutMapping("/{codigo}/mensagens/{seq}/reacao")
	Gravada reagir(Pessoa pessoa, @PathVariable String codigo, @PathVariable long seq, @RequestBody Reagir pedido) {
		return escrita.reagir(entrada.paraConversar(pessoa), codigo, seq, pedido.reacao());
	}

	// ------------------------------------------------------------------ os cartões

	@PutMapping("/combinados/{id}/junto")
	Gravada junto(Pessoa pessoa, @PathVariable String id, @RequestBody Junto pedido) {
		return cartoes.junto(entrada.paraConversar(pessoa), id, Boolean.TRUE.equals(pedido.junto()));
	}

	@PostMapping("/combinados/{id}/resposta")
	Gravada comoFoi(Pessoa pessoa, @PathVariable String id, @RequestBody ContarComoFoi pedido) {
		return cartoes.responder(entrada.paraConversar(pessoa), id, pedido);
	}

	@PostMapping("/olhares/{id}/resposta")
	Gravada olhar(Pessoa pessoa, @PathVariable String id, @RequestBody ResponderOlhares pedido) {
		return cartoes.olhar(entrada.paraConversar(pessoa), id, pedido.texto());
	}

}
