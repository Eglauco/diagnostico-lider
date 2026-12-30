package br.com.diagnosticolider.loja;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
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

/** A Store no painel do administrador (/api/admin/loja): a chave geral, os pedidos, os itens, os encontros e os créditos. */
@RestController
@RequestMapping("/api/admin/loja")
class LojaAdminController {

	private static final MediaType XLSX = MediaType
		.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

	private final LojaDoPainel painel;

	private final EncontrosDaLoja encontros;

	private final PlanilhaDaLoja planilha;

	LojaAdminController(LojaDoPainel painel, EncontrosDaLoja encontros, PlanilhaDaLoja planilha) {
		this.painel = painel;
		this.encontros = encontros;
		this.planilha = planilha;
	}

	@GetMapping
	LojaDtos.Resumo resumo() {
		return painel.resumo();
	}

	@PutMapping("/configuracao")
	LojaDtos.Resumo configurar(@RequestBody LojaDtos.Configuracao pedido) {
		return painel.ligarTrocas(pedido.trocasLigadas());
	}

	// ------------------------------------------------------------------ pedidos

	@GetMapping("/pedidos")
	List<LojaDtos.PedidoNaFila> fila(@RequestParam(required = false) String situacao, @RequestParam(required = false) String busca,
			@RequestParam(required = false) Long item) {
		return painel.fila(situacao, busca, item);
	}

	@GetMapping("/pedidos.xlsx")
	ResponseEntity<byte[]> planilha(@RequestParam(required = false) String situacao, @RequestParam(required = false) String busca,
			@RequestParam(required = false) Long item) {
		return ResponseEntity.ok()
			.contentType(XLSX)
			.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("pedidos-da-loja.xlsx").build().toString())
			.body(planilha.gerar(situacao, busca, item));
	}

	@GetMapping("/pedidos/{id}")
	LojaDtos.PedidoNoPainel pedido(@PathVariable Long id) {
		return painel.pedido(id);
	}

	@PostMapping("/pedidos/{id}/aprovar")
	LojaDtos.PedidoNoPainel aprovar(@PathVariable Long id) {
		return painel.aprovar(id);
	}

	@PostMapping("/pedidos/{id}/recusar")
	LojaDtos.PedidoNoPainel recusar(@PathVariable Long id, @RequestBody LojaDtos.Motivo pedido) {
		return painel.recusar(id, pedido.motivo());
	}

	@PostMapping("/pedidos/{id}/avancar")
	LojaDtos.PedidoNoPainel avancar(@PathVariable Long id, @RequestBody LojaDtos.Avanco pedido) {
		return painel.avancar(id, pedido.rastreio(), pedido.previsto());
	}

	@PostMapping("/pedidos/{id}/cancelar")
	LojaDtos.PedidoNoPainel cancelar(@PathVariable Long id, @RequestBody LojaDtos.Motivo pedido) {
		return painel.cancelar(id, pedido.motivo());
	}

	@PutMapping("/pedidos/{id}/rastreio")
	LojaDtos.PedidoNoPainel rastreio(@PathVariable Long id, @RequestBody LojaDtos.Rastreio pedido) {
		return painel.rastreio(id, pedido.rastreio());
	}

	@PutMapping("/pedidos/{id}/previsao")
	LojaDtos.PedidoNoPainel previsao(@PathVariable Long id, @RequestBody LojaDtos.Previsao pedido) {
		return painel.previsao(id, pedido.previsto());
	}

	@PostMapping("/pedidos/{id}/notas")
	LojaDtos.PedidoNoPainel nota(@PathVariable Long id, @RequestBody LojaDtos.Nota pedido) {
		return painel.nota(id, pedido.texto());
	}

	// ------------------------------------------------------------------ itens

	@GetMapping("/itens")
	List<LojaDtos.ItemNaLista> itens() {
		return painel.itens();
	}

	@GetMapping("/itens/{id}")
	LojaDtos.ItemNoPainel item(@PathVariable Long id) {
		return painel.item(id);
	}

	@PostMapping("/itens")
	@ResponseStatus(HttpStatus.CREATED)
	LojaDtos.ItemNoPainel criar(@RequestBody LojaDtos.CadastroDoItem pedido) {
		return painel.criar(pedido);
	}

	@PutMapping("/itens/{id}")
	LojaDtos.ItemNoPainel atualizar(@PathVariable Long id, @RequestBody LojaDtos.CadastroDoItem pedido) {
		return painel.atualizar(id, pedido);
	}

	@PutMapping("/itens/{id}/situacao")
	LojaDtos.ItemNoPainel situacao(@PathVariable Long id, @RequestBody LojaDtos.SituacaoDoItem pedido) {
		return painel.situacao(id, pedido.situacao());
	}

	@PutMapping("/itens/{id}/estoque")
	LojaDtos.ItemNoPainel estoque(@PathVariable Long id, @RequestBody LojaDtos.Estoque pedido) {
		return painel.estoque(id, pedido.estoque());
	}

	@PostMapping(value = "/itens/{id}/fotos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	LojaDtos.ItemNoPainel enviarFoto(@PathVariable Long id, @RequestPart("tamanho480") MultipartFile pequena,
			@RequestPart("tamanho1200") MultipartFile grande, @RequestParam String legenda) throws IOException {
		Map<Integer, byte[]> tamanhos = new LinkedHashMap<>();
		tamanhos.put(480, pequena.getBytes());
		tamanhos.put(1200, grande.getBytes());
		return painel.enviarFoto(id, tamanhos, legenda);
	}

	@PutMapping("/itens/{id}/fotos/{foto}")
	LojaDtos.ItemNoPainel legenda(@PathVariable Long id, @PathVariable Long foto, @RequestBody LojaDtos.LegendaDaFoto pedido) {
		return painel.legenda(id, foto, pedido.legenda());
	}

	@PutMapping("/itens/{id}/fotos")
	LojaDtos.ItemNoPainel ordenar(@PathVariable Long id, @RequestBody LojaDtos.OrdemDasFotos pedido) {
		return painel.ordenar(id, pedido.ids());
	}

	@DeleteMapping("/itens/{id}/fotos/{foto}")
	LojaDtos.ItemNoPainel removerFoto(@PathVariable Long id, @PathVariable Long foto) {
		return painel.removerFoto(id, foto);
	}

	@PostMapping("/itens/{id}/opcoes")
	LojaDtos.ItemNoPainel criarOpcao(@PathVariable Long id, @RequestBody LojaDtos.CadastroDaOpcao pedido) {
		return painel.criarOpcao(id, pedido);
	}

	@PutMapping("/itens/{id}/opcoes/{opcao}")
	LojaDtos.ItemNoPainel atualizarOpcao(@PathVariable Long id, @PathVariable Long opcao, @RequestBody LojaDtos.CadastroDaOpcao pedido) {
		return painel.atualizarOpcao(id, opcao, pedido);
	}

	@DeleteMapping("/itens/{id}/opcoes/{opcao}")
	LojaDtos.ItemNoPainel removerOpcao(@PathVariable Long id, @PathVariable Long opcao) {
		return painel.removerOpcao(id, opcao);
	}

	// ------------------------------------------------------------------ encontros

	@GetMapping("/encontros")
	List<LojaDtos.EncontroNoPainel> encontros() {
		return encontros.agendaDaEquipe();
	}

	@GetMapping("/encontros/{opcao}")
	LojaDtos.QuemVai quemVai(@PathVariable Long opcao) {
		return encontros.quemVai(opcao);
	}

	@PostMapping("/encontros/{opcao}/cancelar")
	LojaDtos.QuemVai cancelarEncontro(@PathVariable Long opcao, @RequestBody LojaDtos.Motivo pedido) {
		return painel.cancelarEncontro(opcao, pedido.motivo());
	}

	// ------------------------------------------------------------------ créditos

	@GetMapping("/creditos")
	List<LojaDtos.SaldoDaConta> saldos(@RequestParam(required = false) String busca) {
		return painel.saldos(busca);
	}

	@GetMapping("/creditos/{conta}")
	LojaDtos.CreditosDaConta creditosDaConta(@PathVariable Long conta) {
		return painel.creditosDaConta(conta);
	}

	@PostMapping("/creditos/{conta}/ajustes")
	LojaDtos.CreditosDaConta ajustar(@PathVariable Long conta, @RequestBody LojaDtos.Ajuste pedido) {
		return painel.ajustar(conta, pedido.valor(), pedido.motivo());
	}

}
