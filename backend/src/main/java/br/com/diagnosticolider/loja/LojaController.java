package br.com.diagnosticolider.loja;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.PortalService;

/** A Store do Portal do Líder (/api/portal/loja): só da conta conectada. */
@RestController
@RequestMapping("/api/portal/loja")
class LojaController {

	private final LojaDoLider loja;

	LojaController(LojaDoLider loja) {
		this.loja = loja;
	}

	@GetMapping
	LojaDtos.Vitrine vitrine(PortalService.Pessoa pessoa) {
		return loja.vitrine(pessoa);
	}

	@GetMapping("/pedidos")
	List<LojaDtos.Pedido> pedidos(PortalService.Pessoa pessoa) {
		return loja.pedidos(pessoa);
	}

	@GetMapping("/extrato")
	LojaDtos.Extrato extrato(PortalService.Pessoa pessoa) {
		return loja.extrato(pessoa);
	}

	@PostMapping("/trocas")
	LojaDtos.TrocaFeita trocar(@RequestBody LojaDtos.PedidoDeTroca pedido, PortalService.Pessoa pessoa) {
		return loja.trocar(pessoa, pedido);
	}

	@PostMapping("/pedidos/{numero}/cancelar")
	LojaDtos.TrocaFeita cancelar(@PathVariable Long numero, PortalService.Pessoa pessoa) {
		return loja.cancelar(pessoa, numero);
	}

	@PutMapping("/meta")
	ResponseEntity<Void> meta(@RequestBody LojaDtos.Meta pedido, PortalService.Pessoa pessoa) {
		loja.meta(pessoa, pedido.item());
		return ResponseEntity.noContent().build();
	}

	@PutMapping("/avisos/{item}")
	ResponseEntity<Void> aviso(@PathVariable String item, @RequestBody LojaDtos.Aviso pedido, PortalService.Pessoa pessoa) {
		loja.aviso(pessoa, item, pedido.ligado());
		return ResponseEntity.noContent().build();
	}

	@DeleteMapping("/endereco")
	ResponseEntity<Void> esquecerEndereco(PortalService.Pessoa pessoa) {
		loja.esquecerEndereco(pessoa);
		return ResponseEntity.noContent().build();
	}

}
