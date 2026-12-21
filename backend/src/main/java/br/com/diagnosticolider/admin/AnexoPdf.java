package br.com.diagnosticolider.admin;

import java.nio.charset.StandardCharsets;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import br.com.diagnosticolider.relatorio.PdfDaPagina;

/** O relatório do líder em PDF como arquivo: o navegador decide se abre numa aba ou se baixa. */
final class AnexoPdf {

	private AnexoPdf() {
	}

	static ResponseEntity<byte[]> de(PdfDaPagina.Arquivo arquivo) {
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.header(HttpHeaders.CONTENT_DISPOSITION,
					ContentDisposition.attachment().filename(arquivo.nome(), StandardCharsets.UTF_8).build().toString())
			.cacheControl(CacheControl.noStore())
			.body(arquivo.conteudo());
	}

}
