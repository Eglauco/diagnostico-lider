package br.com.diagnosticolider.admin;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.convite.ParticipacaoService.LiderDoPortal;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.AulaNoMapa;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoNoMapa;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.portal.AtividadeNoPortal;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Atividade;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Estado;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
import br.com.diagnosticolider.portal.AulasVistas;
import br.com.diagnosticolider.admin.FichaDoLider.ConteudoFeito;

/**
 * As fichas dos líderes do portal (o Desenvolvimento do painel): o que cada um fez no Portal do Líder, com os nomes dos
 * conteúdos, das aulas e dos módulos, e o resultado do diagnóstico de quem o fez (nenhum, com o individual desligado).
 */
@Service
public class FichasDosLideres {

	private final ParticipacaoService participacao;

	private final AtividadeNoPortal portal;

	private final CatalogoService catalogo;

	private final DiagnosticoIndividual individual;

	FichasDosLideres(ParticipacaoService participacao, AtividadeNoPortal portal, CatalogoService catalogo, DiagnosticoIndividual individual) {
		this.participacao = participacao;
		this.portal = portal;
		this.catalogo = catalogo;
		this.individual = individual;
	}

	@Transactional(readOnly = true)
	List<FichaDoLider> deTodos() {
		List<LiderDoPortal> lideres = participacao.lideresDoPortal();
		Map<String, Atividade> atividades = portal.dosEmails(lideres.stream().map(LiderDoPortal::email).toList());
		Map<String, ConteudoNoMapa> mapa = atividades.isEmpty() ? Map.of() : catalogo.mapa();
		return lideres.stream()
			.map(l -> new FichaDoLider(l.id(), individual.ligado() ? resultado(l.diagnostico()) : null,
					noPortal(atividades.get(AtividadeNoPortal.chave(l.email())), mapa)))
			.toList();
	}

	/** O resultado do diagnóstico (nulo: criou a conta direto, sem fazer um). */
	private static FichaDoLider.Resultado resultado(Diagnostico d) {
		if (d == null) {
			return null;
		}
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
		// Os títulos em que mexeu: onde parou (as notas das avaliações ficam na aba Avaliações).
		List<ConteudoFeito> conteudos = new ArrayList<>();
		for (Map.Entry<String, Progresso> onde : e.progresso().entrySet()) {
			ConteudoNoMapa conteudo = mapa.get(onde.getKey());
			if (conteudo != null) {
				conteudos.add(conteudoFeito(conteudo, onde.getValue()));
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
	 * Onde parou e quanto já fez: cada aula vista conta inteira ({@link AulasVistas}) e a atual, se ainda não foi vista, entra pela parte
	 * assistida. Terminado é 100, mesmo revendo; antes disso, no máximo 99.
	 */
	public static ConteudoFeito conteudoFeito(ConteudoNoMapa conteudo, Progresso p) {
		int total = conteudo.aulas().size();
		Instant quando = instante(p.quando());
		if (total == 0) {
			return new ConteudoFeito(conteudo.nome(), conteudo.categoria(), null, 0, total, 0, false, null, quando);
		}
		List<String> aulas = conteudo.aulas().stream().map(AulaNoMapa::id).toList();
		int atual = aulas.indexOf(p.aula());
		int indice = Math.max(0, atual);
		boolean concluido = Boolean.TRUE.equals(p.concluido());
		double duracao = p.duracao() == null ? 0 : p.duracao();
		double segundos = p.segundos() == null ? 0 : p.segundos();
		Set<String> vistas = AulasVistas.de(p, aulas);
		double fracao = atual >= 0 && duracao > 0 && !vistas.contains(p.aula()) ? Math.clamp(segundos / duracao, 0, 1) : 0;
		int parte = concluido ? 100 : (int) Math.min(99, Math.round(100 * (vistas.size() + fracao) / total));
		return new ConteudoFeito(conteudo.nome(), conteudo.categoria(), conteudo.aulas().get(indice).nome(), indice + 1, total, parte,
				concluido, instante(p.dataDaConclusao()), quando);
	}

	private static List<String> nomes(List<String> slugs, Map<String, ConteudoNoMapa> mapa) {
		return slugs.stream().map(mapa::get).filter(Objects::nonNull).map(ConteudoNoMapa::nome).distinct().toList();
	}

	private static Instant instante(Long milissegundos) {
		return milissegundos == null || milissegundos <= 0 ? null : Instant.ofEpochMilli(milissegundos);
	}

}
