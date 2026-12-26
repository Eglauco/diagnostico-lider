package br.com.diagnosticolider.site;

import java.net.URI;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.config.AppProperties;

/**
 * Os dois endereços da marca. Desde 26/12/2026 a página inicial e a política de privacidade ficam na hospedagem de sites
 * (SITE_URL_PUBLICO), e este servidor atende o portal, o diagnóstico e o painel em outro (APP_URL_PUBLICA).
 *
 * <p>Sem SITE_URL_PUBLICO, como em desenvolvimento, os dois são um só, e este servidor entrega tudo. Com ele, a cópia das duas páginas
 * que vem no build só abre se o pedido chegar pelo endereço do site: é a reserva para quando a hospedagem cair, e basta voltar o DNS.
 */
@Component
class EnderecosPublicos {

	private final String doSistema;

	private final String doSite;

	EnderecosPublicos(AppProperties app, @Value("${app.url-do-site:}") String site) {
		this.doSistema = semBarra(app.urlPublica());
		this.doSite = site.isBlank() ? doSistema : semBarra(site.strip());
	}

	/** O do portal, do diagnóstico e do painel, sem a barra no fim. */
	String doSistema() {
		return doSistema;
	}

	/** O da página inicial e da política, sem a barra no fim. */
	String doSite() {
		return doSite;
	}

	/** O site mora fora daqui. */
	boolean separados() {
		return !doSite.equals(doSistema);
	}

	/** Este pedido recebe a página inicial e a política daqui mesmo. */
	boolean entregaOSite(String servidor) {
		return !separados() || servidorDe(doSite).equalsIgnoreCase(servidor);
	}

	/** "exemplo.com", de "https://exemplo.com/pagina". */
	static String servidorDe(String endereco) {
		return URI.create(endereco).getHost();
	}

	private static String semBarra(String endereco) {
		return endereco.replaceAll("/+$", "");
	}

}
