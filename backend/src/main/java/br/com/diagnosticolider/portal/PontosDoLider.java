package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.ContasDosPontos.AulaConcluida;
import br.com.diagnosticolider.portal.ContasDosPontos.AulaDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.ConteudoDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.Emitido;
import br.com.diagnosticolider.portal.ContasDosPontos.Entrada;
import br.com.diagnosticolider.portal.ContasDosPontos.Lancamento;
import br.com.diagnosticolider.portal.ContasDosPontos.Tempo;

/**
 * Confere os pontos do ranking de uma conta: refaz as contas ({@link ContasDosPontos}) com o que o servidor
 * guarda e registra só as conquistas novas. Roda quando o líder abre o ranking e, para todo mundo, no
 * agendador ({@link AgendadorDosPontos}), para quem teve atividade depois da última conferência.
 */
@Service
public class PontosDoLider {

	/**
	 * O que a conferência leu e o ranking reaproveita: as aulas com 90% assistidos, o catálogo e onde a
	 * pessoa parou em cada conteúdo.
	 */
	record Conferencia(List<AulaConcluida> aulas, Map<String, ConteudoDoCatalogo> catalogo,
			Map<String, AtividadeNoPortal.Progresso> progresso) {
	}

	private final ContaPortalRepository contas;

	private final PontoPortalRepository pontos;

	private final UsoPortalRepository usos;

	private final EstadoPortalRepository estados;

	private final AtividadeNoPortal atividade;

	private final JornadaDoLider jornadas;

	private final CertificadoPortalRepository certificados;

	private final CatalogoService catalogo;

	private final Clock clock;

	PontosDoLider(ContaPortalRepository contas, PontoPortalRepository pontos, UsoPortalRepository usos, EstadoPortalRepository estados,
			AtividadeNoPortal atividade, JornadaDoLider jornadas, CertificadoPortalRepository certificados, CatalogoService catalogo,
			Clock clock) {
		this.contas = contas;
		this.pontos = pontos;
		this.usos = usos;
		this.estados = estados;
		this.atividade = atividade;
		this.jornadas = jornadas;
		this.certificados = certificados;
		this.catalogo = catalogo;
		this.clock = clock;
	}

	/** Confere uma conta (vazio: a conta não existe ou está desativada). */
	@Transactional
	public Optional<Conferencia> conferir(Long contaId) {
		return conferir(contaId, catalogo());
	}

	/** Confere uma conta com o catálogo já lido (o agendador lê uma vez para o lote inteiro). */
	@Transactional
	public Optional<Conferencia> conferir(Long contaId, Map<String, ConteudoDoCatalogo> doCatalogo) {
		ContaPortal conta = contas.travar(contaId).filter(ContaPortal::isAtiva).orElse(null);
		if (conta == null) {
			return Optional.empty();
		}
		Instant agora = clock.instant();
		List<Tempo> tempos = usos.dasContasDesde(List.of(contaId), Instant.EPOCH)
			.stream()
			.map(u -> new Tempo(u.getHora(), u.getConteudo(), u.getAula(), u.getSegundos()))
			.toList();
		AtividadeNoPortal.Estado estado = estados.findById(contaId)
			.map(e -> atividade.ler(e.getDados()))
			.orElse(AtividadeNoPortal.Estado.VAZIO);
		Map<String, Long> concluidos = new HashMap<>();
		estado.progresso().forEach((slug, p) -> {
			Long ms = p.dataDaConclusao();
			if (ms != null) {
				concluidos.put(slug, ms);
			}
		});
		JornadaDoLider.Jornada jornada = jornadas.doEmail(conta.getEmail());
		List<Emitido> emitidos = certificados.findByContaIdOrderByConcluidoEmDescIdDesc(contaId)
			.stream()
			.map(c -> new Emitido(c.getConteudo(), c.getConteudoNome(), c.getEmitidoEm()))
			.toList();
		Entrada entrada = new Entrada(agora, tempos, doCatalogo, concluidos, jornada.notas(), emitidos);

		List<PontoPortal> registrados = pontos.findByContaIdOrderByGanhoEmAscIdAsc(contaId);
		Set<String> chaves = registrados.stream()
			.map(p -> ContasDosPontos.chave(p.getTipo(), p.getReferencia()))
			.collect(Collectors.toSet());
		Map<LocalDate, Integer> aulasNoDia = new HashMap<>();
		registrados.stream()
			.filter(p -> p.getTipo() == ContasDosPontos.Tipo.AULA)
			.forEach(p -> aulasNoDia.merge(p.getGanhoEm().atZone(Datas.FUSO).toLocalDate(), 1, Integer::sum));
		List<Lancamento> novos = ContasDosPontos.novos(entrada, chaves, aulasNoDia);
		if (!novos.isEmpty()) {
			pontos.saveAll(novos.stream().map(l -> new PontoPortal(contaId, l, agora)).toList());
		}
		conta.pontosConferidos(agora);
		return Optional.of(new Conferencia(ContasDosPontos.aulasConcluidas(tempos, doCatalogo), doCatalogo, estado.progresso()));
	}

	/** O catálogo inteiro (até os conteúdos fora do ar), pelo endereço, com a duração de cada aula. */
	public Map<String, ConteudoDoCatalogo> catalogo() {
		Map<String, ConteudoDoCatalogo> mapa = new LinkedHashMap<>();
		for (CatalogoService.ConteudoDosPontos c : catalogo.paraPontos()) {
			mapa.put(c.id(), new ConteudoDoCatalogo(c.id(), c.nome(), c.noAr(),
					c.aulas().stream().map(a -> new AulaDoCatalogo(a.id(), a.nome(), a.segundos())).toList()));
		}
		return mapa;
	}

}
