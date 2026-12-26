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

import br.com.diagnosticolider.comunidade.PerguntasDtos.DeNovo;
import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambem;
import br.com.diagnosticolider.comunidade.PerguntasDtos.EuTambemFeito;
import br.com.diagnosticolider.comunidade.PerguntasDtos.MinhasPerguntas;
import br.com.diagnosticolider.comunidade.PerguntasDtos.MostrarNome;
import br.com.diagnosticolider.comunidade.PerguntasDtos.NovaPergunta;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntaAoMentor;
import br.com.diagnosticolider.comunidade.PerguntasDtos.PerguntasDaAula;
import br.com.diagnosticolider.comunidade.PerguntasDtos.Resolveu;
import br.com.diagnosticolider.comunidade.PerguntasDtos.ResolveuFeito;
import br.com.diagnosticolider.portal.PortalService;

/**
 * As perguntas das aulas no portal e no app (/api/portal/comunidade/perguntas): as de uma aula (qualquer líder, os
 * mentores e a equipe leem), perguntar ao mentor ou à equipe, "Perguntar de novo", quem vê o seu nome, o "Eu também", o
 * "Resolveu minha dúvida", apagar a sua sem resposta e as suas perguntas de todas as aulas.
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
		return perguntas.daAula(pessoa, conteudo, aula);
	}

	@PostMapping("/perguntas")
	PerguntaAoMentor perguntar(@RequestBody NovaPergunta pedido, PortalService.Pessoa pessoa) {
		return perguntas.perguntar(pessoa, pedido);
	}

	@PostMapping("/perguntas/{id}/de-novo")
	PerguntaAoMentor deNovo(@PathVariable String id, @RequestBody DeNovo pedido, PortalService.Pessoa pessoa) {
		return perguntas.deNovo(pessoa, id, pedido);
	}

	@PutMapping("/perguntas/{id}/nome")
	PerguntaAoMentor mostrarNome(@PathVariable String id, @RequestBody MostrarNome pedido, PortalService.Pessoa pessoa) {
		return perguntas.mostrarNome(pessoa, id, pedido.quemVeONome());
	}

	@PutMapping("/respostas-das-aulas/{id}/resolveu")
	ResolveuFeito resolveu(@PathVariable String id, @RequestBody Resolveu pedido, PortalService.Pessoa pessoa) {
		return perguntas.resolveu(pessoa, id, pedido.marcado());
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
