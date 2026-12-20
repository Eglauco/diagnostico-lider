package br.com.diagnosticolider.rh;

import java.time.Clock;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.acesso.UsuarioLogado;
import br.com.diagnosticolider.convite.LideresSemEmpresa;
import br.com.diagnosticolider.convite.ParticipacaoAoVivo;
import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.empresa.MarcaEmpresa;
import br.com.diagnosticolider.empresa.PaletaMarca;
import br.com.diagnosticolider.relatorio.PaginaParaPdf;
import br.com.diagnosticolider.relatorio.PdfDaPagina;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.AvaliacoesNoDetalhe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.ConteudoNaEquipe;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.HistoricoDoLider;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.Indicar;
import br.com.diagnosticolider.rh.DesenvolvimentoDtos.UsoDaEmpresa;
import br.com.diagnosticolider.rh.RhDtos.PainelRh;

/**
 * O Desenvolvimento do painel (desde 20/12/2026): uma tela só com todos os líderes que fizeram o diagnóstico, os das
 * empresas e os sem empresa, cada um com a empresa de onde veio. Antes eram uma aba em cada empresa e outra no
 * Diagnóstico Geral; agora o painel acompanha e age por todos num lugar só (lembra, parabeniza, convida e indica). O id
 * de cada líder é o do convite; nos sem empresa, o número dele com o sinal trocado (ParticipacaoService.idNaListaDeTodos).
 * O ranking, a Loja e a comunidade ficam em RankingEStoreController e ComunidadeNoDesenvolvimentoController. Exige
 * usuário logado, como todo /api/admin.
 */
@RestController
@RequestMapping("/api/admin/todos")
class AdminTodosController {

	/** O nome do grupo nas telas, nos PDFs e nas planilhas (o mesmo do ranking e da Loja). */
	static final String NOME = "Todos os líderes";

	private final ParticipacaoService participacao;

	private final FichasDosLideres fichas;

	private final UsoDosLideres uso;

	private final PdfDaPagina pdf;

	private final Clock clock;

	AdminTodosController(ParticipacaoService participacao, FichasDosLideres fichas, UsoDosLideres uso, PdfDaPagina pdf, Clock clock) {
		this.participacao = participacao;
		this.fichas = fichas;
		this.uso = uso;
		this.pdf = pdf;
		this.clock = clock;
	}

	/**
	 * O topo que a aba recebia numa empresa (PainelRh), com o nome do grupo e a identidade do Diagnóstico: todos os
	 * líderes em "Já responderam", cada um com a empresa de onde veio (e, nos sem empresa, a que digitaram).
	 */
	@GetMapping("/painel-rh")
	PainelRh painel() {
		ParticipacaoAoVivo todos = participacao.aoVivoDeTodos();
		MarcaEmpresa marca = new MarcaEmpresa(NOME, MarcaEmpresa.siglaDe(NOME), false, PaletaMarca.PADRAO, null, null, null);
		return new PainelRh(marca, null, false, todos, todos.responderam(), clock.instant());
	}

	/** A média de cada dimensão em todos os líderes: aponta o ponto mais frágil (sem a foto anônima de uma empresa). */
	@GetMapping("/dimensoes")
	List<LideresSemEmpresa.MediaDaDimensao> dimensoes() {
		return participacao.dimensoesDeTodos();
	}

	/** As fichas: o resultado individual e o que cada um fez no Portal do Líder. */
	@GetMapping("/desenvolvimento")
	List<FichaDoLider> fichas() {
		return fichas.daEmpresa(null);
	}

	@GetMapping("/desenvolvimento/uso")
	UsoDaEmpresa uso() {
		return uso.daEmpresa(null);
	}

	@GetMapping("/desenvolvimento/lideres/{lider}/historico")
	HistoricoDoLider historico(@PathVariable Long lider) {
		return uso.historico(null, lider);
	}

	/** As tentativas no detalhe, com as respostas pergunta a pergunta. */
	@GetMapping("/desenvolvimento/lideres/{lider}/avaliacoes")
	AvaliacoesNoDetalhe avaliacoes(@PathVariable Long lider) {
		return uso.avaliacoesNoDetalhe(null, lider);
	}

	/** Um conteúdo em todos os líderes, com as respostas da primeira tentativa de cada módulo. */
	@GetMapping("/desenvolvimento/conteudos/{conteudo}")
	ConteudoNaEquipe conteudo(@PathVariable String conteudo) {
		return uso.doConteudo(null, conteudo, true);
	}

	/** Um relatório em PDF: o navegador manda a página que já montou e aqui ela é limpa e convertida. */
	@PostMapping("/desenvolvimento/relatorio.pdf")
	ResponseEntity<byte[]> relatorioPdf(@RequestBody @Validated PaginaParaPdf pagina) {
		return AnexoPdf.de(pdf.gerar(pagina));
	}

	/** Indica um conteúdo: aparece no portal de cada líder, em "Indicados para você". */
	@PostMapping("/indicacoes")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void indicar(@RequestBody @Validated Indicar pedido, @AuthenticationPrincipal UsuarioLogado logado) {
		uso.indicar(null, pedido.lideres(), pedido.conteudo(), logado.getUsername());
	}

	@DeleteMapping("/indicacoes/{lider}/{conteudo}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void tirar(@PathVariable Long lider, @PathVariable String conteudo) {
		uso.tirar(null, lider, conteudo);
	}

}
