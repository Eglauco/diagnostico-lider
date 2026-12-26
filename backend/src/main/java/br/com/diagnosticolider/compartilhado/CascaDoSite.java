package br.com.diagnosticolider.compartilhado;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

/**
 * O HTML vazio em que o Angular monta as telas no navegador (o diagnóstico, o portal, o painel). O index.html do build é outra
 * coisa: é a página inicial, já pronta (site/PaginasPublicasController).
 *
 * <p>Em desenvolvimento o arquivo não existe: quem serve o site é o "ng serve".
 */
public final class CascaDoSite {

	public static final Resource ARQUIVO = new ClassPathResource("static/index.csr.html");

	private CascaDoSite() {
	}

}
