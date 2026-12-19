package br.com.diagnosticolider.rh;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.relatorio.PaginaParaPdf;
import br.com.diagnosticolider.relatorio.PdfDaPagina;

/**
 * No painel, a aba Desenvolvimento da empresa: a mesma visão do gestor (que usa /painel-rh e
 * /resultado) e, em cada líder, a ficha de verdade para quem acompanha e para a SDR. Exige usuário
 * logado, como todo /api/admin.
 */
@RestController
@RequestMapping("/api/admin/empresas/{id}")
class AdminDesenvolvimentoController {

	private final FichasDosLideres fichas;

	private final UsoDosLideres uso;

	private final PortalDosLideres portal;

	private final EmpresaRepository empresas;

	private final PdfDaPagina pdf;

	AdminDesenvolvimentoController(FichasDosLideres fichas, UsoDosLideres uso, PortalDosLideres portal, EmpresaRepository empresas,
			PdfDaPagina pdf) {
		this.fichas = fichas;
		this.uso = uso;
		this.portal = portal;
		this.empresas = empresas;
		this.pdf = pdf;
	}

	/** As fichas de quem respondeu o diagnóstico: o resultado individual e o uso do Portal do Líder. */
	@GetMapping("/desenvolvimento")
	List<FichaDoLider> fichas(@PathVariable Long id) {
		conferir(id);
		return fichas.daEmpresa(id);
	}

	/** O uso do portal líder a líder: o mesmo que o gestor vê na aba Desenvolvimento. */
	@GetMapping("/desenvolvimento/uso")
	DesenvolvimentoDtos.UsoDaEmpresa uso(@PathVariable Long id) {
		conferir(id);
		return uso.daEmpresa(id);
	}

	/** O Portal do Líder de cada líder, para a aba Líderes: só quem já criou o acesso, com o id do convite. */
	@GetMapping("/lideres/portal")
	List<DesenvolvimentoDtos.PortalDoLider> portal(@PathVariable Long id) {
		conferir(id);
		return portal.daEmpresa(id);
	}

	/** O histórico de um líder (até 3 anos), como no Portal do Gestor (DesenvolvimentoRhController). */
	@GetMapping("/desenvolvimento/lideres/{lider}/historico")
	DesenvolvimentoDtos.HistoricoDoLider historico(@PathVariable Long id, @PathVariable Long lider) {
		conferir(id);
		return uso.historico(id, lider);
	}

	/**
	 * As avaliações dos módulos de um líder no detalhe: cada tentativa com as respostas, pergunta a
	 * pergunta (a marcada, a certa, o tempo e a explicação). Só aqui: o Portal do Gestor
	 * (DesenvolvimentoRhController) recebe só as notas.
	 */
	@GetMapping("/desenvolvimento/lideres/{lider}/avaliacoes")
	DesenvolvimentoDtos.AvaliacoesNoDetalhe avaliacoes(@PathVariable Long id, @PathVariable Long lider) {
		conferir(id);
		return uso.avaliacoesNoDetalhe(id, lider);
	}

	/**
	 * Um conteúdo na equipe, para o painel do conteúdo: o mesmo do Portal do Gestor (DesenvolvimentoRhController)
	 * e, só aqui, as respostas da primeira tentativa de cada módulo, com as perguntas como os líderes viram.
	 */
	@GetMapping("/desenvolvimento/conteudos/{conteudo}")
	DesenvolvimentoDtos.ConteudoNaEquipe conteudo(@PathVariable Long id, @PathVariable String conteudo) {
		conferir(id);
		return uso.doConteudo(id, conteudo, true);
	}

	/** O relatório de um líder em PDF, como no Portal do Gestor (DesenvolvimentoRhController). */
	@PostMapping("/desenvolvimento/relatorio.pdf")
	ResponseEntity<byte[]> relatorioPdf(@PathVariable Long id, @RequestBody @Validated PaginaParaPdf pagina) {
		conferir(id);
		return AnexoPdf.de(pdf.gerar(pagina));
	}

	private void conferir(Long id) {
		if (!empresas.existsById(id)) {
			throw new NaoEncontradoException("Empresa não encontrada.");
		}
	}

}
