package br.com.diagnosticolider.planos;

import static br.com.diagnosticolider.planos.BancoDasAssinaturas.data;

import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.portal.PortalService;

/**
 * Quem assiste aos conteúdos exclusivos: um lugar só, para o catálogo (que entrega ou não o vídeo), a sessão (que diz o plano às telas) e
 * tudo o que só vale para quem pode assistir (o tempo de estudo, as avaliações, as perguntas ao mentor, o certificado).
 * <p>
 * A trava é do conteúdo inteiro: ou a pessoa assiste a todas as aulas dele, ou a nenhuma. Assistem a tudo: a equipe, os mentores, quem
 * assina e quem tem uma cortesia. Quem já tinha começado um conteúdo antes de ele virar exclusivo termina de graça. Com a chave dos
 * exclusivos desligada, todos assistem a tudo, e nenhuma tela fala de plano.
 */
@Component
public class AcessoAosExclusivos {

	/** Por que a pessoa tem o plano que tem. */
	public enum Motivo {
		EQUIPE, MENTOR, ASSINATURA, CORTESIA, GRATUITO
	}

	/**
	 * @param valendo há exclusivos: sem isso, nenhuma tela fala de plano
	 * @param completo assiste a tudo
	 * @param comecados os exclusivos que esta pessoa já assistia antes de virarem exclusivos
	 */
	public record Acesso(boolean valendo, boolean completo, Set<String> comecados) {

		/** Sem nenhuma trava e sem falar de plano: o catálogo do painel, e o de todos com a chave desligada. */
		public static final Acesso TUDO = new Acesso(false, true, Set.of());

		/** O conteúdo inteiro está aberto para ela. */
		public boolean abre(String conteudo) {
			return completo || comecados.contains(conteudo);
		}

	}

	/**
	 * O plano da pessoa, como as telas precisam: o que ela tem, por quê e até quando.
	 *
	 * @param nome o do plano dela ("Gratuito")
	 * @param pago o nome do plano que abre os exclusivos, para a tela dizer do que o conteúdo faz parte
	 * @param situacao a da assinatura (nula: não assina)
	 * @param ate até quando o acesso vale, quando tem fim marcado (nulo: não tem)
	 * @param preco "R$ 49,90 por mês" (nulo: ainda não dá para assinar)
	 */
	public record NaSessao(String nome, String pago, boolean completo, Motivo motivo, String situacao, Instant ate, String preco) {
	}

	/** O que o banco sabe de uma vez só. */
	private record Lido(boolean valem, int tolerancia, Assinatura assinatura, boolean temCortesia, Instant cortesiaAte) {

		boolean falaDePlano() {
			return valem || assinatura != null;
		}

	}

	/** Quem viu menos que isto de um conteúdo antes de ele fechar só abriu para olhar: não tinha começado. */
	private static final int COMECOU_COM = 120;

	private final JdbcClient banco;

	private final BancoDosPlanos planos;

	private final VendaDosPlanos venda;

	private final Clock clock;

	AcessoAosExclusivos(JdbcClient banco, BancoDosPlanos planos, VendaDosPlanos venda, Clock clock) {
		this.banco = banco;
		this.planos = planos;
		this.venda = venda;
		this.clock = clock;
	}

	/** O que esta pessoa pode assistir, agora. */
	public Acesso da(PortalService.Pessoa p) {
		Instant agora = clock.instant();
		Lido lido = ler(p.contaId(), agora);
		if (!lido.valem()) {
			return Acesso.TUDO;
		}
		return motivo(p, lido, agora) != Motivo.GRATUITO ? new Acesso(true, true, Set.of()) : new Acesso(true, false, comecados(p.contaId()));
	}

	/** As telas falam de plano para ela: os exclusivos valem, ou ela ainda tem uma assinatura. */
	public boolean falaDePlano(PortalService.Pessoa p) {
		return ler(p.contaId(), clock.instant()).falaDePlano();
	}

	/** O plano dela para as telas (vazio: a chave está desligada, e ninguém fala de plano). */
	public Optional<NaSessao> naSessao(PortalService.Pessoa p) {
		Instant agora = clock.instant();
		Lido lido = ler(p.contaId(), agora);
		if (!lido.falaDePlano()) {
			return Optional.empty();
		}
		// A chave foi desligada com assinaturas valendo: tudo está aberto, e quem assina ainda precisa achar Meu plano para cancelar.
		Motivo motivo = lido.valem() ? motivo(p, lido, agora) : Motivo.ASSINATURA;
		String pago = planos.pago().nome();
		boolean completo = motivo != Motivo.GRATUITO;
		Assinatura a = lido.assinatura();
		Instant ate = switch (motivo) {
			case CORTESIA -> lido.cortesiaAte();
			case ASSINATURA -> a.estado == Estado.ATIVA ? null : a.abreAte(lido.tolerancia());
			case EQUIPE, MENTOR, GRATUITO -> null;
		};
		return Optional.of(new NaSessao(completo ? pago : planos.gratuito().nome(), pago, completo, motivo, a == null ? null : a.estado.name(), ate,
				completo ? null : venda.aPartirDe().orElse(null)));
	}

	/** Esta pessoa pode assistir a este conteúdo. O endereço vem do aparelho: um espaço sobrando nele não abre nada. */
	public boolean assiste(PortalService.Pessoa p, String conteudo) {
		String slug = conteudo == null ? "" : conteudo.strip();
		return slug.isEmpty() || !exclusivo(slug) || da(p).abre(slug);
	}

	/** Recusa quem não pode assistir (403, com o código que as telas entendem). */
	public void exigir(PortalService.Pessoa p, String conteudo) {
		if (!assiste(p, conteudo)) {
			throw foraDoPlano();
		}
	}

	/**
	 * O certificado é de quem assistiu: com o plano, ou enquanto o teve. Sem ele e sem o tempo assistido, o "concluído" que o aparelho
	 * mandou não vale.
	 */
	public void exigirParaOCertificado(PortalService.Pessoa p, String conteudo) {
		if (!assiste(p, conteudo) && !jaAssistiu(p.contaId(), conteudo.strip())) {
			throw foraDoPlano();
		}
	}

	/** O conteúdo faz parte do plano pago, e a pessoa não o tem. */
	private RegraNegocioException foraDoPlano() {
		RegraNegocioException erro = RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "Este conteúdo faz parte do plano " + planos.pago().nome() + ".");
		erro.getBody().setProperty("codigo", "fora-do-plano");
		return erro;
	}

	/** Já assistiu a pelo menos metade deste exclusivo, pelo tempo que o servidor anotou. */
	private boolean jaAssistiu(long conta, String conteudo) {
		return banco.sql("""
				select coalesce(sum(least(coalesce(u.segundos, 0), a.segundos)) * 2 >= sum(a.segundos), false)
				  from conteudo c join conteudo_modulo m on m.conteudo_id = c.id join conteudo_aula a on a.modulo_id = m.id
				  left join (select aula, sum(segundos) as segundos from portal_uso where conta_id = :conta and conteudo = :conteudo group by aula) u
				    on u.aula = 'a' || a.id
				 where c.slug = :conteudo and a.segundos > 0
				""").param("conta", conta).param("conteudo", conteudo).query(Boolean.class).single();
	}

	// ------------------------------------------------------------------ apoio

	private static Motivo motivo(PortalService.Pessoa p, Lido lido, Instant agora) {
		if (lido.assinatura() != null && lido.assinatura().abre(agora, lido.tolerancia())) {
			return Motivo.ASSINATURA;
		}
		if (p.equipe()) {
			return Motivo.EQUIPE;
		}
		if (p.mentor()) {
			return Motivo.MENTOR;
		}
		return lido.temCortesia() ? Motivo.CORTESIA : Motivo.GRATUITO;
	}

	/** Uma ida ao banco só: isto roda a cada aviso do player. */
	private Lido ler(long conta, Instant agora) {
		return banco.sql("""
				select g.exclusivos_valem as valem, g.dias_de_tolerancia as tolerancia, k.id as cortesia, k.ate as cortesia_ate, a.*
				  from plano_configuracao g
				  left join assinatura a on a.conta_id = :conta and a.estado in ('ATIVA', 'ATRASADA', 'SUSPENSA', 'CANCELADA')
				  left join plano_cortesia k on k.conta_id = :conta and k.encerrada_em is null and (k.ate is null or k.ate > :agora)
				 where g.id = 1
				""")
			.param("conta", conta)
			.param("agora", data(agora))
			.query((rs, n) -> new Lido(rs.getBoolean("valem"), rs.getInt("tolerancia"), rs.getObject("codigo") == null ? null : BancoDasAssinaturas.ler(rs, n),
					rs.getObject("cortesia") != null, BancoDasAssinaturas.quando(rs, "cortesia_ate")))
			.single();
	}

	/**
	 * Os que ela já assistia quando fecharam: na marcação do conteúdo ou, se foi depois, quando a chave dos exclusivos foi ligada. O que ela
	 * assistiu enquanto tinha o plano não conta: desligar a chave e ligar de novo muda a data, e daria a quem assina, para sempre, tudo o que
	 * ele abriu.
	 */
	private Set<String> comecados(long conta) {
		return new HashSet<>(banco.sql("""
				select c.slug
				  from plano_configuracao g join conteudo c on c.exclusivo
				  join portal_uso u on u.conta_id = :conta and u.conteudo = c.slug and u.hora < greatest(c.exclusivo_desde, g.exclusivos_desde)
				 where g.id = 1
				   and not exists (select 1 from assinatura a where a.conta_id = :conta and a.comecou_em < u.hora + interval '1 hour'
				                      and coalesce(a.encerrada_em, 'infinity') > u.hora)
				   and not exists (select 1 from plano_cortesia k where k.conta_id = :conta and k.desde < u.hora + interval '1 hour'
				                      and coalesce(least(k.encerrada_em, k.ate), 'infinity') > u.hora)
				 group by c.slug having sum(u.segundos) >= :minimo
				""").param("conta", conta).param("minimo", COMECOU_COM).query(String.class).list());
	}

	private boolean exclusivo(String conteudo) {
		return banco.sql("select exists (select 1 from conteudo where slug = :conteudo and exclusivo)").param("conteudo", conteudo).query(Boolean.class).single();
	}

}
