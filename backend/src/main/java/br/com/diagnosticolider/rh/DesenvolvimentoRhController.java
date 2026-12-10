package br.com.diagnosticolider.rh;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.relatorio.PaginaParaPdf;
import br.com.diagnosticolider.relatorio.PdfDaPagina;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AvaliacoesDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.ConteudoNaEquipe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.HistoricoDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.Indicar;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.UsoDaEmpresa;

/**
 * A aba Desenvolvimento do Portal do Gestor: o uso de verdade do Portal do Líder em cada líder que
 * respondeu o diagnóstico e as indicações de conteúdos (o líder vê no portal). Como o resto de
 * /api/acompanhar, só para quem acompanha a empresa; quem indicou fica gravado com o e-mail.
 */
@RestController
@RequestMapping(CookieRh.CAMINHO + "/empresas/{id}")
class DesenvolvimentoRhController {

	private final UsoDosLideres uso;

	private final PdfDaPagina pdf;

	DesenvolvimentoRhController(UsoDosLideres uso, PdfDaPagina pdf) {
		this.uso = uso;
		this.pdf = pdf;
	}

	@GetMapping("/desenvolvimento")
	UsoDaEmpresa desenvolvimento(@PathVariable Long id, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return uso.daEmpresa(id);
	}

	/** O histórico de um líder (até 3 anos), para o uso por mês, semestre e ano no painel dele. */
	@GetMapping("/desenvolvimento/lideres/{lider}/historico")
	HistoricoDoLider historico(@PathVariable Long id, @PathVariable Long lider, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return uso.historico(id, lider);
	}

	/**
	 * As avaliações dos módulos de um líder: cada tentativa, só com a nota, o tempo e o aparelho. As
	 * respostas, pergunta a pergunta, ficam só no painel do administrador (AdminDesenvolvimentoController).
	 */
	@GetMapping("/desenvolvimento/lideres/{lider}/avaliacoes")
	AvaliacoesDoLider avaliacoes(@PathVariable Long id, @PathVariable Long lider, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return uso.avaliacoes(id, lider);
	}

	/**
	 * Um conteúdo na equipe, para o painel do conteúdo: quando cada líder começou, a última vez, o tempo
	 * no total e em cada aula e as notas das avaliações dos módulos. As respostas, pergunta a pergunta,
	 * ficam só no painel do administrador (AdminDesenvolvimentoController).
	 */
	@GetMapping("/desenvolvimento/conteudos/{conteudo}")
	ConteudoNaEquipe conteudo(@PathVariable Long id, @PathVariable String conteudo, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return uso.doConteudo(id, conteudo, false);
	}

	/**
	 * O relatório de um líder em PDF, para abrir ou baixar: o navegador manda a página que já montou
	 * para a impressão (com os dados que o gestor já tem na tela) e aqui ela é limpa e convertida.
	 */
	@PostMapping("/desenvolvimento/relatorio.pdf")
	ResponseEntity<byte[]> relatorioPdf(@PathVariable Long id, @RequestBody @Validated PaginaParaPdf pagina,
			AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		return AnexoPdf.de(pdf.gerar(pagina));
	}

	@PostMapping("/indicacoes")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void indicar(@PathVariable Long id, @RequestBody @Validated Indicar pedido, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		uso.indicar(id, pedido.lideres(), pedido.conteudo(), gestor.email());
	}

	@DeleteMapping("/indicacoes/{lider}/{conteudo}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void tirar(@PathVariable Long id, @PathVariable Long lider, @PathVariable String conteudo, AcessoRhService.Gestor gestor) {
		conferir(gestor, id);
		uso.tirar(id, lider, conteudo);
	}

	private static void conferir(AcessoRhService.Gestor gestor, Long id) {
		if (!gestor.acompanha(id)) {
			throw new NaoEncontradoException("Empresa não encontrada.");
		}
	}

}
