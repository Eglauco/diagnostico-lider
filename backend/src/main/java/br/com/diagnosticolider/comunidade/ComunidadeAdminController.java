package br.com.diagnosticolider.comunidade;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.ModeracaoDtos.Contestacoes;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Decisao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.DecisaoDaContestacao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Denuncias;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Plantao;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Contagens;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Corrigir;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Fila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Responder;
import br.com.diagnosticolider.comunidade.RitualDtos.Lista;
import br.com.diagnosticolider.comunidade.RitualDtos.ListaPedido;

/**
 * A Comunidade no painel do administrador (/api/admin/comunidade): a fila das perguntas ao mentor (responder em nome
 * dele e corrigir), as denúncias (manter ou remover), as contestações (restaurar ou manter), o plantão das denúncias
 * graves, as perguntas da "Pergunta de segunda" e os números das abas.
 */
@RestController
@RequestMapping("/api/admin/comunidade")
class ComunidadeAdminController {

	private final PerguntasAoMentor perguntas;

	private final ModeracaoDaComunidade moderacao;

	private final PerguntasDeSegunda perguntasDeSegunda;

	ComunidadeAdminController(PerguntasAoMentor perguntas, ModeracaoDaComunidade moderacao, PerguntasDeSegunda perguntasDeSegunda) {
		this.perguntas = perguntas;
		this.moderacao = moderacao;
		this.perguntasDeSegunda = perguntasDeSegunda;
	}

	@GetMapping("/contagens")
	Contagens contagens() {
		return new Contagens(perguntas.abertas(), moderacao.denunciasAbertas(), moderacao.contestacoesAbertas());
	}

	// ------------------------------------------------------------------ perguntas ao mentor

	@GetMapping("/fila")
	Fila fila(@RequestParam(required = false) String situacao, @RequestParam(required = false) String conteudo) {
		return perguntas.fila(situacao, conteudo);
	}

	@PostMapping("/respostas")
	ItemDaFila responder(@RequestBody Responder pedido) {
		return perguntas.responder(pedido.perguntas(), pedido.texto());
	}

	@PutMapping("/respostas/{id}")
	ItemDaFila corrigir(@PathVariable String id, @RequestBody Corrigir pedido) {
		return perguntas.corrigir(id, pedido.texto());
	}

	// ------------------------------------------------------------------ denúncias

	@GetMapping("/denuncias")
	Denuncias denuncias(@RequestParam(required = false) String situacao) {
		return new Denuncias(moderacao.denuncias(situacao));
	}

	@PostMapping("/denuncias/{id}/decisao")
	ResponseEntity<Void> decidir(@PathVariable String id, @RequestBody Decisao pedido) {
		moderacao.decidir(id, pedido);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/contestacoes")
	Contestacoes contestacoes(@RequestParam(required = false) String situacao) {
		return new Contestacoes(moderacao.contestacoes(situacao));
	}

	@PostMapping("/contestacoes/{id}/decisao")
	ResponseEntity<Void> decidirContestacao(@PathVariable String id, @RequestBody DecisaoDaContestacao pedido) {
		moderacao.decidirContestacao(id, pedido);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/plantao")
	Plantao plantao() {
		return moderacao.plantao();
	}

	@PutMapping("/plantao")
	Plantao salvarPlantao(@RequestBody Plantao pedido) {
		return moderacao.salvarPlantao(pedido);
	}

	// ------------------------------------------------------------------ Pergunta de segunda

	@GetMapping("/perguntas-de-segunda")
	Lista perguntasDeSegunda() {
		return perguntasDeSegunda.lista();
	}

	/** A lista inteira, na ordem nova do rodízio (a pergunta nova vai sem id). */
	@PutMapping("/perguntas-de-segunda")
	Lista salvarPerguntasDeSegunda(@RequestBody ListaPedido pedido) {
		return perguntasDeSegunda.salvar(pedido.perguntas());
	}

}
