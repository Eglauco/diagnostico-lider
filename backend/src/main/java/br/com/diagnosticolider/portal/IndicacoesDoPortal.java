package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Os conteúdos que o gestor indica a cada líder na aba Desenvolvimento. O líder vê a fileira
 * "Indicados pelo seu gestor" no topo da home do portal; a aba mostra se ele começou ou concluiu.
 * A indicação fica pelo e-mail de quem respondeu o diagnóstico: vale antes de o líder criar a conta.
 */
@Service
public class IndicacoesDoPortal {

	/** Uma indicação: o e-mail do líder (como a conta guarda), o conteúdo (slug) e quando. */
	public record Indicada(String email, String conteudo, Instant em) {
	}

	private final IndicacaoPortalRepository indicacoes;

	private final Clock clock;

	IndicacoesDoPortal(IndicacaoPortalRepository indicacoes, Clock clock) {
		this.indicacoes = indicacoes;
		this.clock = clock;
	}

	/** Indica o conteúdo a cada e-mail. Quem já tinha a indicação recebe de novo (vai para a frente). */
	@Transactional
	public void indicar(Long empresaId, Collection<String> emails, String conteudo, String por) {
		Instant agora = clock.instant();
		emails.stream().map(PortalService::normalizar).filter(e -> !e.isEmpty()).distinct().forEach(email -> indicacoes
			.findByEmpresaIdAndEmailAndConteudo(empresaId, email, conteudo)
			.ifPresentOrElse(i -> i.deNovo(por, agora),
					() -> indicacoes.save(new IndicacaoPortal(empresaId, email, conteudo, por, agora))));
	}

	@Transactional
	public void tirar(Long empresaId, String email, String conteudo) {
		indicacoes.deleteByEmpresaIdAndEmailAndConteudo(empresaId, PortalService.normalizar(email), conteudo);
	}

	@Transactional(readOnly = true)
	public List<Indicada> daEmpresa(Long empresaId) {
		return indicacoes.findByEmpresaId(empresaId).stream()
			.map(i -> new Indicada(i.getEmail(), i.getConteudo(), i.getIndicadaEm()))
			.toList();
	}

	/**
	 * As indicações deste e-mail (por qualquer empresa), a mais recente primeiro, uma por conteúdo (a data
	 * é a da última vez que indicaram): a Minha jornada do líder mostra quando.
	 */
	@Transactional(readOnly = true)
	public List<Indicada> doEmail(String email) {
		String chave = PortalService.normalizar(email);
		if (chave.isEmpty()) {
			return List.of();
		}
		Set<String> vistos = new HashSet<>();
		return indicacoes.findByEmailOrderByIndicadaEmDesc(chave).stream()
			.filter(i -> i.getConteudo() != null && vistos.add(i.getConteudo()))
			.map(i -> new Indicada(i.getEmail(), i.getConteudo(), i.getIndicadaEm()))
			.toList();
	}

	/** Os conteúdos indicados a este e-mail (por qualquer empresa), o mais recente primeiro, sem repetir. */
	@Transactional(readOnly = true)
	public List<String> conteudosDoEmail(String email) {
		String chave = PortalService.normalizar(email);
		if (chave.isEmpty()) {
			return List.of();
		}
		return indicacoes.findByEmailOrderByIndicadaEmDesc(chave).stream()
			.map(IndicacaoPortal::getConteudo)
			.filter(Objects::nonNull)
			.distinct()
			.toList();
	}

}
