package br.com.diagnosticolider.comunidade;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambem;
import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambemFeito;
import br.com.diagnosticolider.comunidade.PerguntasDtos.MinhasPerguntas;
import br.com.diagnosticolider.comunidade.PerguntasDtos.NovaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaAoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasDaAula;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas ao mentor no portal (/api/portal/comunidade/perguntas): as de uma aula (qualquer líder e a equipe
 * leem), perguntar, o "Eu também", apagar a sua sem resposta e as suas perguntas de todas as aulas.
 */
@RestController
@RequestMapping("/api/portal/comunidade")
class PerguntasAoMentorController {

	private final PerguntasAoMentor perguntas;

	PerguntasAoMentorController(PerguntasAoMentor perguntas) {
		this.perguntas = perguntas;
	}

	@GetMapping("/perguntas")
	PerguntasDaAula daAula(@RequestParam(required = false) String conteudo, @RequestParam(required = false) String aula,
			PortalService.Pessoa pessoa) {
		return new PerguntasDaAula(perguntas.daAula(pessoa, conteudo, aula));
	}

	@PostMapping("/perguntas")
	PerguntaAoMentor perguntar(@RequestBody NovaPergunta pedido, PortalService.Pessoa pessoa) {
		return perguntas.perguntar(pessoa, pedido);
	}

	@PutMapping("/perguntas/{id}/eu-tambem")
	EuTambemFeito euTambem(@PathVariable String id, @RequestBody EuTambem pedido, PortalService.Pessoa pessoa) {
		return perguntas.euTambem(pessoa, id, pedido.marcado());
	}

	@DeleteMapping("/perguntas/{id}")
	ResponseEntity<Void> apagar(@PathVariable String id, PortalService.Pessoa pessoa) {
		perguntas.apagar(pessoa, id);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/minhas-perguntas")
	MinhasPerguntas minhas(PortalService.Pessoa pessoa) {
		return new MinhasPerguntas(perguntas.minhas(pessoa));
	}

}
