package br.com.diagnosticolider.planos;

import java.time.Instant;
import java.util.Optional;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Motivo;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.NaSessao;
import br.com.diagnosticolider.portal.PortalService;

/**
 * O que quem atende o Suporte vê do plano ao lado da conversa: o que a pessoa tem hoje, por quê e a assinatura dela. Só lê: as cobranças e o
 * que dá para fazer estão na ficha dela, em Planos. As duas telas usam as mesmas frases ({@code admin/planos/frases-do-plano.ts}).
 */
@Component
public class ResumoDoPlano {

	/**
	 * @param plano o nome do que ela tem hoje (nulo: os exclusivos estão desligados, e todos assistem a tudo)
	 * @param ate até quando o acesso vale, quando tem fim marcado
	 * @param assinatura a que vale para ela ou, sem nenhuma, a última que ela abriu (nula: nunca tentou assinar)
	 */
	public record DaConta(String plano, Motivo motivo, Instant ate, DaAssinatura assinatura) {
	}

	/** Os mesmos campos, com os mesmos nomes, de uma assinatura na ficha em Planos. */
	public record DaAssinatura(String estado, String preco, String provedor, Instant criadaEm, Instant comecouEm, Instant valeAte, Instant encerradaEm,
			String motivo, Instant aDevolverDesde, boolean emAnalise, boolean naoAprovada) {
	}

	private final PortalService portal;

	private final AcessoAosExclusivos acesso;

	private final BancoDasAssinaturas assinaturas;

	private final Provedores provedores;

	ResumoDoPlano(PortalService portal, AcessoAosExclusivos acesso, BancoDasAssinaturas assinaturas, Provedores provedores) {
		this.portal = portal;
		this.acesso = acesso;
		this.assinaturas = assinaturas;
		this.provedores = provedores;
	}

	/** Vazio: os exclusivos estão desligados e ela nunca assinou, ou a conta não existe mais. Não há o que dizer de plano. */
	@Transactional(readOnly = true)
	public Optional<DaConta> daConta(long conta) {
		return portal.pessoaDaConta(conta).flatMap(p -> {
			Optional<NaSessao> hoje = acesso.naSessao(p);
			Optional<Assinatura> assinatura = assinaturas.valendo(conta).or(() -> assinaturas.daConta(conta).stream().findFirst());
			if (hoje.isEmpty() && assinatura.isEmpty()) {
				return Optional.empty();
			}
			return Optional.of(new DaConta(hoje.map(NaSessao::nome).orElse(null), hoje.map(NaSessao::motivo).orElse(null),
					hoje.map(NaSessao::ate).orElse(null), assinatura.map(this::resumir).orElse(null)));
		});
	}

	private DaAssinatura resumir(Assinatura a) {
		return new DaAssinatura(a.estado.name(), FrasesDosPlanos.preco(a.centavos, a.periodo),
				provedores.doCodigo(a.provedor).map(ProvedorDePagamentos::nome).orElse(a.provedor), a.criadaEm, a.comecouEm, a.valeAte, a.encerradaEm, a.motivo,
				a.aDevolverDesde, assinaturas.cobrancas(a.id).stream().anyMatch(c -> c.estado() == CobrancaNoProvedor.Situacao.EM_ANALISE),
				a.comecouEm == null && assinaturas.naoAprovada(a.id));
	}

}
