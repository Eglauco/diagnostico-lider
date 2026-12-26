package br.com.diagnosticolider.comunidade;

import java.time.Clock;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.ModeracaoDtos.Bloqueios;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Contestacoes;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Decisao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.DecisaoDaContestacao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Denuncias;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Plantao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Suspender;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Suspensas;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Contagens;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Corrigir;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Fila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.LigarPerguntasPorEmail;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasEsperando;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasPorEmail;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Responder;
import br.com.diagnosticolider.comunidade.RitualDtos.Lista;
import br.com.diagnosticolider.comunidade.RitualDtos.ListaPedido;

/**
 * A Comunidade no painel do administrador (/api/admin/comunidade): a fila das perguntas das aulas (responder
 * como a equipe, corrigir, passar para o mentor e receber por e-mail), as denúncias (manter ou remover), as contestações
 * (restaurar ou manter), quem foi bloqueado, as contas suspensas, o plantão das denúncias graves, as perguntas da "Pergunta de
 * segunda" e os números das abas.
 */
@RestController
@RequestMapping("/api/admin/comunidade")
class ComunidadeAdminController {

	private final FilaDasPerguntas perguntas;

	private final PerguntasPorEmailDaEquipe porEmail;

	private final QuemDaEquipe quem;

	private final Clock clock;

	private final ModeracaoDaComunidade moderacao;

	private final BloqueiosDaComunidade bloqueios;

	private final SuspensoesDaComunidade suspensoes;

	private final PerguntasDeSegunda perguntasDeSegunda;

	ComunidadeAdminController(FilaDasPerguntas perguntas, PerguntasPorEmailDaEquipe porEmail, QuemDaEquipe quem, Clock clock,
			ModeracaoDaComunidade moderacao, BloqueiosDaComunidade bloqueios, SuspensoesDaComunidade suspensoes,
			PerguntasDeSegunda perguntasDeSegunda) {
		this.perguntas = perguntas;
		this.porEmail = porEmail;
		this.quem = quem;
		this.clock = clock;
		this.moderacao = moderacao;
		this.bloqueios = bloqueios;
		this.suspensoes = suspensoes;
		this.perguntasDeSegunda = perguntasDeSegunda;
	}

	@GetMapping("/contagens")
	Contagens contagens() {
		PerguntasEsperando esperando = perguntas.esperando();
		return new Contagens(esperando.equipe(), moderacao.denunciasAbertas(), moderacao.contestacoesAbertas(), esperando.mentores(),
				bloqueios.porVer());
	}

	// ------------------------------------------------------------------ perguntas das aulas

	@GetMapping("/fila")
	Fila fila(@RequestParam(required = false) String situacao, @RequestParam(required = false) String conteudo,
			@RequestParam(required = false) String quem) {
		return perguntas.fila(situacao, conteudo, quem);
	}

	@PostMapping("/respostas")
	ItemDaFila responder(@RequestBody Responder pedido) {
		return perguntas.responder(pedido.perguntas(), pedido.texto());
	}

	@PutMapping("/respostas/{id}")
	ItemDaFila corrigir(@PathVariable String id, @RequestBody Corrigir pedido) {
		return perguntas.corrigir(id, pedido.texto());
	}

	@PostMapping("/perguntas/{id}/passar")
	ResponseEntity<Void> passarParaOMentor(@PathVariable String id) {
		perguntas.passarParaOMentor(id);
		return ResponseEntity.noContent().build();
	}

	/** Se você recebe por e-mail as perguntas que esperam a equipe. */
	@GetMapping("/perguntas-por-email")
	PerguntasPorEmail perguntasPorEmail() {
		return porEmail.situacao(quem.agora().id());
	}

	@PutMapping("/perguntas-por-email")
	PerguntasPorEmail ligarPerguntasPorEmail(@RequestBody LigarPerguntasPorEmail pedido) {
		Long usuario = quem.agora().id();
		porEmail.ligar(usuario, pedido.ligado(), clock.instant());
		return porEmail.situacao(usuario);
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

	// ------------------------------------------------------------------ bloqueios e suspensões

	@GetMapping("/bloqueios")
	Bloqueios bloqueios() {
		return new Bloqueios(bloqueios.lista());
	}

	/** A equipe viu os bloqueios desta pessoa: ela sai da conta dos novos. */
	@PostMapping("/bloqueios/{codigo}/visto")
	ResponseEntity<Void> bloqueiosVistos(@PathVariable String codigo) {
		bloqueios.visto(codigo);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/contas/{codigo}/suspender")
	ResponseEntity<Void> suspender(@PathVariable String codigo, @RequestBody Suspender pedido) {
		suspensoes.suspender(codigo, pedido);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/suspensas")
	Suspensas suspensas() {
		return new Suspensas(suspensoes.lista());
	}

	@PostMapping("/suspensas/{id}/desfazer")
	ResponseEntity<Void> desfazerSuspensao(@PathVariable String id) {
		suspensoes.desfazer(id);
		return ResponseEntity.noContent().build();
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
