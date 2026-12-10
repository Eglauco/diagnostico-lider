package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoDoAviso;

/**
 * O retrato de um líder num instante, de onde saem os avisos do sino e o e-mail "Sua semana": a Minha
 * jornada (o uso, as notas, o diagnóstico, as indicações), as semanas no ritmo, os certificados, o que o
 * portal guarda dele (o progresso, os lembretes, a meta e as pausas) e o catálogo à mostra.
 */
@Component
class RetratoDoLider {

	/** Por quanto tempo a leitura leve do catálogo vale (o resumo semanal lê muitas contas seguidas). */
	private static final Duration CATALOGO_VALE = Duration.ofSeconds(60);

	record Retrato(PortalService.Pessoa pessoa, Instant agora, LocalDate hoje, Instant contaDesde, Instant ultimoAcesso,
			AtividadeNoPortal.Estado estado, JornadaDoLider.Jornada jornada, SemanasDoLider.Ritmo ritmo,
			List<CertificadosDoPortal.Certificado> certificados, Map<String, ConteudoDoAviso> catalogo) {

		/** O primeiro nome, para a saudação ("Clara"); sem nome, vazio. */
		String primeiroNome() {
			String nome = pessoa.nome() == null ? "" : pessoa.nome().strip();
			int espaco = nome.indexOf(' ');
			return espaco < 0 ? nome : nome.substring(0, espaco);
		}

		/** Se a pessoa já começou o conteúdo (o portal guardou onde ela parou). */
		boolean comecou(String conteudo) {
			return estado.progresso().containsKey(conteudo);
		}

		/** Se a pessoa já concluiu o conteúdo. */
		boolean concluiu(String conteudo) {
			AtividadeNoPortal.Progresso p = estado.progresso().get(conteudo);
			return p != null && p.dataDaConclusao() != null;
		}

	}

	private record Catalogo(Instant em, Map<String, ConteudoDoAviso> conteudos) {
	}

	private final JornadaDoLider jornadas;

	private final CertificadosDoPortal certificados;

	private final EstadoPortalRepository estados;

	private final AtividadeNoPortal atividade;

	private final CatalogoService catalogo;

	private final ContaPortalRepository contas;

	private final Clock clock;

	private volatile Catalogo lido;

	RetratoDoLider(JornadaDoLider jornadas, CertificadosDoPortal certificados, EstadoPortalRepository estados,
			AtividadeNoPortal atividade, CatalogoService catalogo, ContaPortalRepository contas, Clock clock) {
		this.jornadas = jornadas;
		this.certificados = certificados;
		this.estados = estados;
		this.atividade = atividade;
		this.catalogo = catalogo;
		this.contas = contas;
		this.clock = clock;
	}

	Retrato de(PortalService.Pessoa pessoa) {
		Instant agora = clock.instant();
		ContaPortal conta = contas.findById(pessoa.contaId()).orElseThrow();
		AtividadeNoPortal.Estado estado = atividade.ler(estados.findById(pessoa.contaId()).map(EstadoPortal::getDados).orElse(null));
		JornadaDoLider.Jornada jornada = jornadas.daPessoa(pessoa);
		AtividadeNoPortal.PreferenciasDaJornada escolhas = estado.jornada();
		SemanasDoLider.Ritmo ritmo = SemanasDoLider.de(jornada, escolhas.metas(), escolhas.pausas());
		return new Retrato(pessoa, agora, agora.atZone(Datas.FUSO).toLocalDate(), conta.getCriadaEm(), conta.getUltimoAcesso(),
				estado, jornada, ritmo, certificados.daPessoa(pessoa).certificados(), catalogo());
	}

	/** Os conteúdos à mostra pelo endereço, lidos no máximo uma vez por minuto. */
	Map<String, ConteudoDoAviso> catalogo() {
		Catalogo atual = lido;
		Instant agora = clock.instant();
		if (atual == null || atual.em().plus(CATALOGO_VALE).isBefore(agora)) {
			Map<String, ConteudoDoAviso> mapa = new LinkedHashMap<>();
			catalogo.paraAvisos().forEach(c -> mapa.put(c.id(), c));
			atual = new Catalogo(agora, Collections.unmodifiableMap(mapa));
			lido = atual;
		}
		return atual.conteudos();
	}

}
