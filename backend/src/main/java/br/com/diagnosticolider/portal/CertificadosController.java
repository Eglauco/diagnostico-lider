package br.com.diagnosticolider.portal;

import java.nio.charset.StandardCharsets;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.campanha.PaginaDoLink;
import br.com.diagnosticolider.relatorio.RelatorioPdfService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Os certificados do Portal do Líder. Os da pessoa conectada ficam em /api/portal/certificados (a
 * sessão do portal; emitir e corrigir o nome levam o token CSRF). A verificação pública fica em
 * /api/public/certificados/{código}, sem login e com freio por IP, com o PDF (e o HTML dele, para
 * ajustar o layout sem gerar PDF).
 */
@RestController
class CertificadosController {

	/** O nome como a pessoa quer no certificado (o serviço limpa os espaços e confere o tamanho). */
	record NomeNoCertificado(@NotNull @Size(max = 300) String nome) {
	}

	private final CertificadosDoPortal certificados;

	private final RelatorioPdfService pdf;

	private final ProtecaoCertificados protecao;

	private final PaginaDoLink pagina;

	private final AvisosDoPortal avisos;

	CertificadosController(CertificadosDoPortal certificados, RelatorioPdfService pdf, ProtecaoCertificados protecao,
			PaginaDoLink pagina, AvisosDoPortal avisos) {
		this.certificados = certificados;
		this.pdf = pdf;
		this.protecao = protecao;
		this.pagina = pagina;
		this.avisos = avisos;
	}

	/** Os certificados de quem está conectado e o que falta nos conteúdos concluídos. */
	@GetMapping("/api/portal/certificados")
	CertificadosDoPortal.DaPessoa meus(PortalService.Pessoa pessoa) {
		return certificados.daPessoa(pessoa);
	}

	/** Abre o certificado de um conteúdo: emite na primeira vez (409 com o que falta, se ainda não ganhou). */
	@PostMapping("/api/portal/certificados/{conteudo}")
	CertificadosDoPortal.Emitido emitir(PortalService.Pessoa pessoa, @PathVariable String conteudo) {
		CertificadosDoPortal.Emitido emitido = certificados.emitir(pessoa, conteudo);
		// Abriu o certificado: o aviso "Seu certificado está pronto" fica lido na próxima leitura do sino.
		avisos.mudou(pessoa.contaId());
		return emitido;
	}

	@PutMapping("/api/portal/certificados/nome")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void corrigirNome(PortalService.Pessoa pessoa, @RequestBody @Validated NomeNoCertificado corpo) {
		certificados.corrigirNome(pessoa, corpo.nome());
	}

	/**
	 * A página da verificação (o Angular) com a prévia do link: o título e quem concluiu o quê. Em
	 * desenvolvimento (o front no "ng serve"), 404: quem serve a página é o Angular.
	 */
	@GetMapping(value = "/certificado/{codigo}", produces = MediaType.TEXT_HTML_VALUE)
	ResponseEntity<String> pagina(@PathVariable String codigo) {
		return pagina.responder(certificados.tagsDaPagina(codigo));
	}

	/** A página de digitar o código impresso, com a prévia de conferir um certificado. */
	@GetMapping(value = "/certificado", produces = MediaType.TEXT_HTML_VALUE)
	ResponseEntity<String> paginaDeConferir() {
		return pagina.responder(certificados.tagsDaPagina(""));
	}

	/** A verificação: o que o certificado diz e, se quem abriu é a dona, o "seu". */
	@GetMapping("/api/public/certificados/{codigo}")
	ResponseEntity<CertificadosDoPortal.Publico> publico(@PathVariable String codigo, HttpServletRequest request) {
		protecao.conferir(request.getRemoteAddr(), false);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(certificados.publico(codigo, CookiePortal.ler(request)));
	}

	/** Baixa o PDF; com ?visualizar=true abre no navegador em vez de baixar. */
	@GetMapping("/api/public/certificados/{codigo}/certificado.pdf")
	ResponseEntity<byte[]> pdf(@PathVariable String codigo, @RequestParam(defaultValue = "false") boolean visualizar,
			HttpServletRequest request) {
		protecao.conferir(request.getRemoteAddr(), true);
		CertificadosDoPortal.NoPapel papel = certificados.noPapel(codigo);
		var disposicao = (visualizar ? ContentDisposition.inline() : ContentDisposition.attachment())
			.filename(papel.nomeArquivo(), StandardCharsets.UTF_8)
			.build();
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.header(HttpHeaders.CONTENT_DISPOSITION, disposicao.toString())
			.cacheControl(CacheControl.noStore())
			.body(pdf.gerar("relatorio/certificado", papel));
	}

	/** O mesmo certificado em HTML, para ajustar o layout sem gerar PDF. */
	@GetMapping(value = "/api/public/certificados/{codigo}/certificado.html", produces = MediaType.TEXT_HTML_VALUE)
	String html(@PathVariable String codigo, HttpServletRequest request) {
		protecao.conferir(request.getRemoteAddr(), false);
		return pdf.html("relatorio/certificado", certificados.noPapel(codigo));
	}

}
