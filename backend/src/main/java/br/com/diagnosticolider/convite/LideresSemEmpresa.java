package br.com.diagnosticolider.convite;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.convite.ParticipacaoService.Respondeu;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoDimensao;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import jakarta.persistence.EntityManager;

/**
 * Os líderes sem empresa: quem fez o diagnóstico pelo link geral. Desde 20/12/2026 é o diagnóstico individual que libera
 * o Portal do Líder: o diagnóstico mais recente que vale de cada e-mail não tem empresa (quem depois
 * respondeu pela empresa passa para ela). Quem é da equipe do painel, o mentor e o diagnóstico inativado ficam de fora.
 * <p>
 * Numa empresa, o líder da aba Desenvolvimento é o convite. Aqui não há convite: cada e-mail ganha um número
 * na tabela lider_sem_empresa (V45), que fica o mesmo quando o líder refaz o diagnóstico.
 */
@Service
public class LideresSemEmpresa {

	private static final String SQL = """
			with grupo as (
			    select distinct on (lower(d.email)) d.id, lower(d.email) as email, d.empresa_id, d.inativado_em
			    from diagnostico d
			    where d.status = 'CONCLUIDO'
			    order by lower(d.email), (d.substituido_por is null) desc, d.concluido_em desc, d.id
			)
			select cast(g.id as varchar), g.email
			from grupo g
			where g.empresa_id is null and g.inativado_em is null
			  and not exists (select 1 from usuario u where lower(u.email) = g.email)
			  and not exists (select 1 from mentor_acesso ma where ma.email = g.email and ma.ativo)
			""";

	private final EntityManager em;

	private final DiagnosticoRepository diagnosticos;

	private final TransactionTemplate novaTransacao;

	private final Clock clock;

	LideresSemEmpresa(EntityManager em, DiagnosticoRepository diagnosticos, PlatformTransactionManager transacoes, Clock clock) {
		this.em = em;
		this.diagnosticos = diagnosticos;
		this.novaTransacao = new TransactionTemplate(transacoes);
		this.novaTransacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
		this.clock = clock;
	}

	/** Os líderes sem empresa, com o número de cada um e o diagnóstico que vale: o mais recente primeiro. */
	@Transactional(readOnly = true)
	public List<Respondeu> responderam() {
		@SuppressWarnings("unchecked")
		List<Object[]> linhas = em.createNativeQuery(SQL).getResultList();
		if (linhas.isEmpty()) {
			return List.of();
		}
		Map<UUID, String> emailDoDiagnostico = new HashMap<>();
		for (Object[] l : linhas) {
			emailDoDiagnostico.put(UUID.fromString((String) l[0]), (String) l[1]);
		}
		Map<String, Long> numeros = numeros(emailDoDiagnostico.values());
		List<Respondeu> lista = new ArrayList<>();
		for (Diagnostico d : diagnosticos.findAllById(emailDoDiagnostico.keySet())) {
			Long numero = numeros.get(emailDoDiagnostico.get(d.getId()));
			if (numero != null) {
				lista.add(new Respondeu(numero, d.getRespondente().getEmail(), d));
			}
		}
		lista.sort(Comparator.comparing((Respondeu r) -> r.diagnostico().getConcluidoEm(), Comparator.nullsLast(Comparator.reverseOrder()))
			.thenComparing(Respondeu::id));
		return lista;
	}

	/**
	 * A participação no formato da aba Desenvolvimento (o mesmo das empresas): todos no grupo "Já responderam",
	 * com o cargo que descreveram no diagnóstico. Sem convite, não há envio, acesso ao link nem alerta.
	 */
	@Transactional(readOnly = true)
	public ParticipacaoAoVivo aoVivo() {
		Instant agora = clock.instant();
		List<ParticipacaoAoVivo.Lider> lideres = responderam().stream().map(r -> {
			Diagnostico d = r.diagnostico();
			var quem = d.getRespondente();
			return new ParticipacaoAoVivo.Lider(r.id(), quem.getNome(), d.cargoDescrito(), quem.getEmail(), quem.getWhatsapp(),
					SituacaoParticipacao.RESPONDEU.name(), null, 0, null, null, 0, d.getConcluidoEm(), null, null, null, null,
					OrigemLider.LINK.name(), false);
		}).toList();
		SituacaoParticipacao s = SituacaoParticipacao.RESPONDEU;
		List<ParticipacaoAoVivo.Grupo> grupos = lideres.isEmpty() ? List.of()
				: List.of(new ParticipacaoAoVivo.Grupo(s.name(), s.titulo(), s.dica(), lideres));
		Instant inicioDoDia = LocalDate.ofInstant(agora, Datas.FUSO).atStartOfDay(Datas.FUSO).toInstant();
		List<Instant> respostas = lideres.stream().map(ParticipacaoAoVivo.Lider::respondeuEm).filter(Objects::nonNull).toList();
		return new ParticipacaoAoVivo(lideres.size(), lideres.size(), 0, 0, 0, lideres.size(),
				(int) respostas.stream().filter(r -> !r.isBefore(inicioDoDia)).count(),
				respostas.stream().max(Comparator.naturalOrder()).orElse(null), 0, grupos);
	}

	/** Os e-mails (em minúsculas) da lista que são da equipe do painel ou de um mentor: ficam fora dos líderes. */
	@Transactional(readOnly = true)
	public Set<String> daEquipe(Collection<String> emails) {
		if (emails.isEmpty()) {
			return Set.of();
		}
		@SuppressWarnings("unchecked")
		List<String> linhas = em.createNativeQuery("""
				select lower(email) from usuario where lower(email) in (:emails)
				union select email from mentor_acesso where ativo and email in (:emails)
				""")
			.setParameter("emails", emails.stream().map(e -> e.toLowerCase(Locale.ROOT)).toList())
			.getResultList();
		return Set.copyOf(linhas);
	}

	/**
	 * Os e-mails (em minúsculas) da lista que têm conta no Portal do Líder. Os líderes das empresas só entram no
	 * Desenvolvimento com conta: desde 20/12/2026 o diagnóstico da empresa não libera o portal (as contas de antes
	 * continuam).
	 */
	@Transactional(readOnly = true)
	public Set<String> comConta(Collection<String> emails) {
		if (emails.isEmpty()) {
			return Set.of();
		}
		@SuppressWarnings("unchecked")
		List<String> linhas = em.createNativeQuery("select lower(email) from portal_conta where lower(email) in (:emails)")
			.setParameter("emails", emails.stream().map(e -> e.toLowerCase(Locale.ROOT)).toList())
			.getResultList();
		return Set.copyOf(linhas);
	}

	/** A média de uma dimensão nos diagnósticos que valem dos líderes sem empresa. */
	public record MediaDaDimensao(String codigo, String nome, int media, int lideres) {
	}

	/**
	 * As dimensões do diagnóstico, na ordem do questionário, com a média dos líderes sem empresa (o diagnóstico que vale
	 * de cada um). Sem a foto anônima das empresas: o painel vê os líderes um a um, e a média só aponta o ponto mais
	 * frágil do grupo.
	 */
	@Transactional(readOnly = true)
	public List<MediaDaDimensao> dimensoes() {
		return mediasDe(responderam());
	}

	/** A média de cada dimensão, na ordem do questionário, nos diagnósticos que valem destes líderes. */
	public static List<MediaDaDimensao> mediasDe(List<Respondeu> lideres) {
		Map<String, String> nomes = new LinkedHashMap<>();
		Map<String, long[]> somas = new HashMap<>();
		for (Respondeu r : lideres) {
			for (DiagnosticoDimensao dd : r.diagnostico().dimensoesOrdenadas()) {
				String codigo = dd.getDimensao().getCodigo();
				nomes.putIfAbsent(codigo, dd.getDimensao().getNome());
				long[] soma = somas.computeIfAbsent(codigo, c -> new long[2]);
				soma[0] += dd.getPontuacao();
				soma[1]++;
			}
		}
		return nomes.entrySet().stream().map(e -> {
			long[] soma = somas.get(e.getKey());
			return new MediaDaDimensao(e.getKey(), e.getValue(), (int) Math.round((double) soma[0] / soma[1]), (int) soma[1]);
		}).toList();
	}

	/**
	 * O número de cada e-mail (em minúsculas). Quem ainda não tem ganha agora, numa transação própria: a lista é
	 * lida dentro de transações só de leitura.
	 */
	private Map<String, Long> numeros(Collection<String> emails) {
		Map<String, Long> numeros = lerNumeros(emails);
		List<String> faltam = emails.stream().filter(e -> !numeros.containsKey(e)).distinct().toList();
		if (!faltam.isEmpty()) {
			novaTransacao.executeWithoutResult(t -> faltam.forEach(email -> em
				.createNativeQuery("insert into lider_sem_empresa (email) values (:email) on conflict (lower(email)) do nothing")
				.setParameter("email", email.toLowerCase(Locale.ROOT))
				.executeUpdate()));
			numeros.putAll(lerNumeros(faltam));
		}
		return numeros;
	}

	private Map<String, Long> lerNumeros(Collection<String> emails) {
		@SuppressWarnings("unchecked")
		List<Object[]> linhas = em.createNativeQuery("select lower(email), id from lider_sem_empresa where lower(email) in (:emails)")
			.setParameter("emails", emails)
			.getResultList();
		Map<String, Long> numeros = new HashMap<>();
		for (Object[] l : linhas) {
			numeros.put((String) l[0], ((Number) l[1]).longValue());
		}
		return numeros;
	}

}
