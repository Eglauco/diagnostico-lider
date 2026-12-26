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

import br.com.diagnosticolider.comunidade.PerguntasDtos.AvisosDoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Corrigir;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Esperando;
import br.com.diagnosticolider.comunidade.PerguntasDtos.FilaDoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ItemDaFila;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Responder;
import br.com.diagnosticolider.portal.AvisoPorEmail;
import br.com.diagnosticolider.portal.MentoresDoPortal;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A tela do mentor no portal e no app (/api/portal/mentor, V56): as perguntas das aulas dos conteúdos dele, responder,
 * corrigir a própria resposta, passar para a equipe e como ele quer os e-mails. Quem não é mentor recebe 403 (menos no
 * número do menu, que é zero).
 */
@RestController
@RequestMapping("/api/portal/mentor")
class PerguntasDoMentorController {

	private final FilaDasPerguntas fila;

	private final MentoresDoPortal mentores;

	private final Clock clock;

	PerguntasDoMentorController(FilaDasPerguntas fila, MentoresDoPortal mentores, Clock clock) {
		this.fila = fila;
		this.mentores = mentores;
		this.clock = clock;
	}

	@GetMapping("/esperando")
	Esperando esperando(PortalService.Pessoa pessoa) {
		return new Esperando(fila.esperandoOMentor(pessoa));
	}

	@GetMapping("/perguntas")
	FilaDoMentor perguntas(@RequestParam(required = false) String situacao, @RequestParam(required = false) String conteudo,
			PortalService.Pessoa pessoa) {
		return fila.doMentor(pessoa, situacao, conteudo);
	}

	@PostMapping("/respostas")
	ItemDaFila responder(@RequestBody Responder pedido, PortalService.Pessoa pessoa) {
		return fila.responderComoMentor(pessoa, pedido.perguntas(), pedido.texto());
	}

	@PutMapping("/respostas/{id}")
	ItemDaFila corrigir(@PathVariable String id, @RequestBody Corrigir pedido, PortalService.Pessoa pessoa) {
		return fila.corrigirComoMentor(pessoa, id, pedido.texto());
	}

	@PostMapping("/perguntas/{id}/passar")
	ResponseEntity<Void> passar(@PathVariable String id, PortalService.Pessoa pessoa) {
		fila.passarParaAEquipe(pessoa, id);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/avisos")
	AvisosDoMentor avisos(PortalService.Pessoa pessoa) {
		return new AvisosDoMentor(mentores.avisoPorEmail(mentor(pessoa)).name());
	}

	@PutMapping("/avisos")
	AvisosDoMentor salvarAvisos(@RequestBody AvisosDoMentor pedido, PortalService.Pessoa pessoa) {
		long mentor = mentor(pessoa);
		AvisoPorEmail como;
		try {
			como = AvisoPorEmail.valueOf(pedido.avisoPorEmail() == null ? "" : pedido.avisoPorEmail().strip());
		}
		catch (IllegalArgumentException e) {
			throw ErrosDaComunidade.invalido("Escolha como você quer receber os e-mails.", "avisoPorEmail");
		}
		mentores.avisarPorEmail(mentor, como, clock.instant());
		return new AvisosDoMentor(como.name());
	}

	private static long mentor(PortalService.Pessoa pessoa) {
		if (!pessoa.mentor()) {
			throw ErrosDaComunidade.proibido("Esta tela é dos mentores.");
		}
		return pessoa.comoMentor().id();
	}

}
