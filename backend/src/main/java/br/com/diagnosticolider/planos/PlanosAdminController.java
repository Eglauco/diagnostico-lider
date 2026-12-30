package br.com.diagnosticolider.planos;

import java.util.List;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.pagamentos.Periodo;

/** Os planos no painel do administrador. Quais conteúdos são exclusivos se muda em {@code /api/admin/conteudos}. */
@RestController
@RequestMapping("/api/admin/planos")
class PlanosAdminController {

	private final PlanosDoPainel painel;

	PlanosAdminController(PlanosDoPainel painel) {
		this.painel = painel;
	}

	@GetMapping
	PainelDtos.Painel painel() {
		return painel.painel();
	}

	@PutMapping("/configuracao")
	PainelDtos.Painel configurar(@RequestBody PainelDtos.Configurar pedido) {
		return painel.configurar(pedido);
	}

	@PutMapping("/plano/{codigo}")
	PainelDtos.Painel salvar(@PathVariable String codigo, @RequestBody PainelDtos.DadosDoPlano pedido) {
		return painel.salvar(codigo, pedido);
	}

	@PutMapping("/plano/{codigo}/precos/{periodo}")
	PainelDtos.Painel mudarPreco(@PathVariable String codigo, @PathVariable Periodo periodo, @RequestBody PainelDtos.NovoPreco pedido) {
		return painel.mudarPreco(codigo, periodo, pedido.centavos());
	}

	@DeleteMapping("/plano/{codigo}/precos/{periodo}")
	PainelDtos.Painel tirarPreco(@PathVariable String codigo, @PathVariable Periodo periodo) {
		return painel.tirarPreco(codigo, periodo);
	}

	// ------------------------------------------------------------------ pessoas

	@GetMapping("/pessoas")
	PainelDtos.Pessoas pessoas(@RequestParam(defaultValue = "assinando") String filtro, @RequestParam(defaultValue = "") String busca,
			@RequestParam(defaultValue = "0") int pagina) {
		return painel.pessoas(filtro, busca, pagina);
	}

	@GetMapping("/pessoas/{conta}")
	PainelDtos.Ficha ficha(@PathVariable long conta) {
		return painel.ficha(conta);
	}

	@GetMapping("/contas")
	List<PainelDtos.ContaAchada> contas(@RequestParam(defaultValue = "") String busca) {
		return painel.contas(busca);
	}

	@PostMapping("/cortesias")
	PainelDtos.Ficha darCortesia(@RequestBody PainelDtos.DarCortesia pedido) {
		return painel.darCortesia(pedido);
	}

	@DeleteMapping("/cortesias/{id}")
	PainelDtos.Ficha encerrarCortesia(@PathVariable long id) {
		return painel.encerrarCortesia(id);
	}

	// ------------------------------------------------------------------ assinaturas

	@PostMapping("/assinaturas/{id}/conferir")
	PainelDtos.Ficha conferir(@PathVariable long id) {
		return painel.conferir(id);
	}

	@PostMapping("/assinaturas/{id}/cancelar")
	PainelDtos.Ficha cancelar(@PathVariable long id, @RequestBody PainelDtos.Porque pedido) {
		return painel.cancelar(id, pedido.motivo());
	}

	@PostMapping("/assinaturas/{id}/devolver")
	PainelDtos.Ficha devolver(@PathVariable long id, @RequestBody PainelDtos.Porque pedido) {
		return painel.devolver(id, pedido.motivo());
	}

	// ------------------------------------------------------------------ o que espera a equipe

	@PostMapping("/pedidos/de-novo")
	PainelDtos.Painel pedirDeNovo() {
		return painel.pedirDeNovo();
	}

	@PostMapping("/avisos/{id}/repetir")
	PainelDtos.Painel repetirAviso(@PathVariable long id) {
		return painel.repetirAviso(id);
	}

}
