package br.com.diagnosticolider.apresentador;

import java.time.Clock;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.empresa.LogomarcaService;
import br.com.diagnosticolider.empresa.MarcaEmpresa;

/**
 * A marca de quem apresenta o resultado para a diretoria (só o painel vê e muda). A logo segue a
 * regra das logomarcas das empresas: PNG já preparado pelo painel, nome versionado no bucket.
 */
@Service
public class ApresentadorService {

	private static final Logger log = LoggerFactory.getLogger(ApresentadorService.class);

	/**
	 * Nome, logo e site (tudo pode faltar: sem nome e sem logo, as telas mostram só a marca da
	 * empresa). site sem o "https://".
	 */
	public record Marca(String nome, MarcaEmpresa.Logo logo, String site) {
	}

	/** O que o painel manda ao salvar (o que vier vazio fica sem). */
	public record Dados(String nome, String site) {
	}

	private final ApresentadorRepository repositorio;

	private final Armazenamento armazenamento;

	private final Clock clock;

	ApresentadorService(ApresentadorRepository repositorio, Armazenamento armazenamento, Clock clock) {
		this.repositorio = repositorio;
		this.armazenamento = armazenamento;
		this.clock = clock;
	}

	static String caminho(int versao) {
		return "apresentador/logo-v" + versao + ".png";
	}

	@Transactional(readOnly = true)
	public Marca marca() {
		Apresentador a = buscar();
		MarcaEmpresa.Logo logo = null;
		if (a.getLogoVersao() != null) {
			String caminho = caminho(a.getLogoVersao());
			String url = armazenamento.urlDireta(caminho)
				.orElseGet(() -> "/api/public/apresentador/logo-v" + a.getLogoVersao() + ".png");
			logo = new MarcaEmpresa.Logo(url, a.getLogoLargura(), a.getLogoAltura());
		}
		return new Marca(a.getNome(), logo, a.getSite());
	}

	@Transactional
	public Marca atualizar(Dados d) {
		String site = site(d.site());
		if (site != null && (site.chars().anyMatch(Character::isWhitespace) || !site.contains("."))) {
			throw new RegraNegocioException("Confira o site: algo como suaempresa.com.br.").noCampo("site");
		}
		buscar().atualizar(limpo(d.nome()), site, clock.instant());
		return marca();
	}

	/** Sem espaços sobrando; vazio vira null. */
	private static String limpo(String texto) {
		if (texto == null) {
			return null;
		}
		String t = texto.strip().replaceAll("\\s+", " ");
		return t.isEmpty() ? null : t;
	}

	/** "https://www.suaempresa.com.br/" vira "suaempresa.com.br": é assim que se lê numa tela. */
	static String site(String texto) {
		String t = limpo(texto);
		if (t == null) {
			return null;
		}
		t = t.replaceFirst("(?i)^https?://", "").replaceFirst("(?i)^www\\.", "").replaceFirst("/+$", "");
		return t.isEmpty() ? null : t;
	}

	@Transactional
	public Marca gravarLogo(byte[] png) {
		int[] tamanho = LogomarcaService.conferirPng(png);
		Apresentador a = buscar();
		Integer anterior = a.trocarLogo(tamanho[0], tamanho[1], clock.instant());
		armazenamento.gravar(caminho(a.getLogoVersao()), png, "image/png");
		apagarDepoisDoCommit(anterior);
		return marca();
	}

	@Transactional
	public Marca removerLogo() {
		apagarDepoisDoCommit(buscar().removerLogo(clock.instant()));
		return marca();
	}

	/** Só a versão atual é servida: um endereço antigo responde 404. */
	@Transactional(readOnly = true)
	public Optional<byte[]> lerLogo(int versao) {
		Apresentador a = buscar();
		return a.getLogoVersao() != null && a.getLogoVersao() == versao ? armazenamento.ler(caminho(versao))
				: Optional.empty();
	}

	private Apresentador buscar() {
		return repositorio.findById(Apresentador.ID)
			.orElseThrow(() -> new IllegalStateException("Falta a linha do apresentador (migração V17)."));
	}

	/** O arquivo antigo só sai depois que o banco confirmar a troca. */
	private void apagarDepoisDoCommit(Integer versaoAnterior) {
		if (versaoAnterior == null) {
			return;
		}
		String caminho = caminho(versaoAnterior);
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				try {
					armazenamento.apagar(caminho);
				}
				catch (RuntimeException e) {
					log.warn("Não foi possível apagar a logo antiga de quem apresenta {}: {}", caminho, e.getMessage());
				}
			}
		});
	}

}
