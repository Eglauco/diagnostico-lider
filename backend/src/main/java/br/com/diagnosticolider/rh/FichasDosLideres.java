package br.com.diagnosticolider.rh;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.portal.AtividadeNoPortal;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Atividade;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Estado;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
import br.com.diagnosticolider.rh.FichaDoLider.ConteudoFeito;

/**
 * As fichas dos líderes que responderam o diagnóstico da empresa (aba Desenvolvimento do painel):
 * o resultado individual e o que cada um fez no Portal do Líder, com os nomes dos conteúdos, das aulas
 * e dos módulos. A conta do portal é a do e-mail de quem respondeu.
 */
@Service
class FichasDosLideres {

	private final ParticipacaoService participacao;

	private final AtividadeNoPortal portal;

	private final CatalogoService catalogo;

	FichasDosLideres(ParticipacaoService participacao, AtividadeNoPortal portal, CatalogoService catalogo) {
		this.participacao = participacao;
		this.portal = portal;
		this.catalogo = catalogo;
	}

	@Transactional(readOnly = true)
	List<FichaDoLider> daEmpresa(Long empresaId) {
		List<ParticipacaoService.Respondeu> lideres = participacao.responderam(empresaId);
		Map<String, Atividade> atividades = portal.dosEmails(lideres.stream().map(ParticipacaoService.Respondeu::email).toList());
		Map<String, ConteudoNoMapa> mapa = atividades.isEmpty() ? Map.of() : catalogo.mapa();
		return lideres.stream()
			.map(l -> new FichaDoLider(l.id(), resultado(l.diagnostico()),
					noPortal(atividades.get(AtividadeNoPortal.chave(l.email())), mapa)))
			.toList();
	}

	static FichaDoLider.Resultado resultado(Diagnostico d) {
		var faixa = d.getFaixa();
		return new FichaDoLider.Resultado(d.getId(), faixa.getCodigo(), faixa.getTitulo(), d.getPontuacao(),
				d.getConcluidoEm(), d.dimensoesOrdenadas().stream()
					.map(dd -> new FichaDoLider.Nota(dd.getDimensao().getNome(), dd.getPontuacao()))
					.toList());
	}

	/** O que fez no portal (nulo: não criou a conta). Títulos que saíram do catálogo ficam de fora. */
	static FichaDoLider.NoPortal noPortal(Atividade atividade, Map<String, ConteudoNoMapa> mapa) {
		if (atividade == null) {
			return null;
		}
		Estado e = atividade.estado();
		// Os títulos em que mexeu: onde parou ou o desafio prático (as notas das avaliações ficam na aba Avaliações).
		Set<String> slugs = new LinkedHashSet<>(e.progresso().keySet());
		slugs.addAll(e.desafios().keySet());
		List<ConteudoFeito> conteudos = new ArrayList<>();
		for (String slug : slugs) {
			ConteudoNoMapa conteudo = mapa.get(slug);
			if (conteudo != null) {
				conteudos.add(conteudoFeito(conteudo, e.progresso().get(slug), instante(e.desafios().get(slug))));
			}
		}
		conteudos.sort(Comparator.comparing(ConteudoFeito::quando, Comparator.nullsLast(Comparator.reverseOrder())));
		List<String> gostou = e.avaliacoes().entrySet().stream()
			.filter(a -> "gostei".equals(a.getValue()) || "amei".equals(a.getValue()))
			.map(Map.Entry::getKey)
			.toList();
		return new FichaDoLider.NoPortal(atividade.contaDesde(), atividade.ultimoAcesso(), conteudos, nomes(e.lista(), mapa),
				nomes(gostou, mapa));
	}

	/**
	 * Onde parou e quanto já fez: as aulas antes da atual contam como vistas (o portal segue em ordem)
	 * e a atual entra pela parte assistida. Terminado é 100, mesmo revendo; antes disso, no máximo 99.
	 */
	static ConteudoFeito conteudoFeito(ConteudoNoMapa conteudo, Progresso p, Instant desafioEm) {
		int total = conteudo.aulas().size();
		Instant quando = Stream.of(p == null ? null : instante(p.quando()), desafioEm)
			.filter(Objects::nonNull)
			.max(Comparator.naturalOrder())
			.orElse(null);
		if (p == null || total == 0) {
			return new ConteudoFeito(conteudo.nome(), conteudo.categoria(), null, 0, total, 0, false, null, quando, desafioEm);
		}
		int indice = 0;
		for (int i = 0; i < total; i++) {
			if (conteudo.aulas().get(i).id().equals(p.aula())) {
				indice = i;
				break;
			}
		}
		boolean concluido = Boolean.TRUE.equals(p.concluido());
		double duracao = p.duracao() == null ? 0 : p.duracao();
		double segundos = p.segundos() == null ? 0 : p.segundos();
		double fracao = duracao > 0 ? Math.clamp(segundos / duracao, 0, 1) : 0;
		int parte = concluido ? 100 : (int) Math.min(99, Math.round(100 * (indice + fracao) / total));
		return new ConteudoFeito(conteudo.nome(), conteudo.categoria(), conteudo.aulas().get(indice).nome(), indice + 1, total, parte,
				concluido, instante(p.dataDaConclusao()), quando, desafioEm);
	}

	private static List<String> nomes(List<String> slugs, Map<String, ConteudoNoMapa> mapa) {
		return slugs.stream().map(mapa::get).filter(Objects::nonNull).map(ConteudoNoMapa::nome).distinct().toList();
	}

	private static Instant instante(Long milissegundos) {
		return milissegundos == null || milissegundos <= 0 ? null : Instant.ofEpochMilli(milissegundos);
	}

}
