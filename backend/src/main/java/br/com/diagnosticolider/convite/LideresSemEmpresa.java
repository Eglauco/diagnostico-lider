package br.com.diagnosticolider.convite;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.convite.ParticipacaoService.LiderDoPortal;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoDimensao;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import jakarta.persistence.EntityManager;

/**
 * Os líderes sem empresa: quem fez o diagnóstico individual, pelo link geral (o mais recente que vale de cada e-mail não tem empresa: quem
 * depois respondeu pela empresa passa para ela), e quem criou a conta do Portal do Líder direto, sem diagnóstico. Quem é da equipe do
 * painel, o mentor e o diagnóstico inativado ficam de fora.
 * <p>
 * Numa empresa, o líder da aba Desenvolvimento é o convite. Aqui não há convite: cada e-mail que respondeu ganha um número
 * na tabela lider_sem_empresa (V45), que fica o mesmo quando o líder refaz o diagnóstico. Quem tem a conta já tem o número dela.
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
			""";

	private static final String CADASTRO_DIRETO = """
			select c.id, lower(c.email), c.nome, nullif(c.whatsapp, ''), c.criada_em
			from portal_conta c
			where c.cadastro_pelo_app and c.ativa
			""";

	private final EntityManager em;

	private final DiagnosticoRepository diagnosticos;

	private final TransactionTemplate novaTransacao;

	LideresSemEmpresa(EntityManager em, DiagnosticoRepository diagnosticos, PlatformTransactionManager transacoes) {
		this.em = em;
		this.diagnosticos = diagnosticos;
		this.novaTransacao = new TransactionTemplate(transacoes);
		this.novaTransacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	/** Quem fez o diagnóstico individual, com o id na lista de todos e o diagnóstico que vale. */
	@Transactional(readOnly = true)
	List<LiderDoPortal> responderam() {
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
		List<LiderDoPortal> lista = new ArrayList<>();
		for (Diagnostico d : diagnosticos.findAllById(emailDoDiagnostico.keySet())) {
			Long numero = numeros.get(emailDoDiagnostico.get(d.getId()));
			if (numero != null) {
				lista.add(LiderDoPortal.doDiagnostico(ParticipacaoService.idNaListaDeTodos(numero), d));
			}
		}
		return lista;
	}

	/**
	 * Quem criou a conta direto, no app (desde 21/12/2026) ou no site (desde 30/12/2026), sem o diagnóstico: o e-mail em minúsculas e o que
	 * está na conta. A suspensa fica de fora.
	 */
	@Transactional(readOnly = true)
	List<LiderDoPortal> comCadastroDireto() {
		@SuppressWarnings("unchecked")
		List<Object[]> linhas = em.createNativeQuery(CADASTRO_DIRETO).getResultList();
		return linhas.stream()
			.map(l -> new LiderDoPortal(ParticipacaoService.idDaConta(((Number) l[0]).longValue()), (String) l[1], (String) l[2], (String) l[3],
					(Instant) l[4], null))
			.toList();
	}

	/** Os e-mails (em minúsculas) da lista que são da equipe do painel: ficam fora dos líderes. O mentor que fez o diagnóstico também é líder. */
	@Transactional(readOnly = true)
	public Set<String> daEquipe(Collection<String> emails) {
		if (emails.isEmpty()) {
			return Set.of();
		}
		@SuppressWarnings("unchecked")
		List<String> linhas = em.createNativeQuery("select lower(email) from usuario where lower(email) in (:emails)")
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

	/** A média de uma dimensão nos diagnósticos que valem de todos os líderes. */
	public record MediaDaDimensao(String codigo, String nome, int media, int lideres) {
	}

	/**
	 * A média de cada dimensão, na ordem do questionário, nos diagnósticos que valem destes líderes (quem criou a conta direto não tem). Sem a
	 * foto anônima das empresas: o painel vê os líderes um a um, e a média só aponta o ponto mais frágil do grupo.
	 */
	static List<MediaDaDimensao> mediasDe(List<LiderDoPortal> lideres) {
		Map<String, String> nomes = new LinkedHashMap<>();
		Map<String, long[]> somas = new HashMap<>();
		for (LiderDoPortal l : lideres) {
			if (l.diagnostico() == null) {
				continue;
			}
			for (DiagnosticoDimensao dd : l.diagnostico().dimensoesOrdenadas()) {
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
