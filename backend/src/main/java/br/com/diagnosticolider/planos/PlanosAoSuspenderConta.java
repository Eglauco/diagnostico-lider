package br.com.diagnosticolider.planos;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.portal.AoSuspenderConta;

/**
 * Ninguém paga por uma conta em que não consegue entrar: suspensa, a assinatura para de renovar na hora. O que já foi pago continua valendo,
 * para o caso de a suspensão ser desfeita, e nos primeiros 7 dias o dinheiro volta inteiro, porque a pessoa não tem mais como desistir pela
 * tela. A da App Store é a exceção: a Apple só ouve a própria pessoa, e o e-mail ensina. Desfazer a suspensão não volta a cobrar ninguém:
 * quem quiser continuar escolhe em Meu plano.
 */
@Component
class PlanosAoSuspenderConta implements AoSuspenderConta {

	static final String MOTIVO = "A conta foi suspensa.";

	private final BancoDasAssinaturas assinaturas;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final BancoDosPlanos planos;

	PlanosAoSuspenderConta(BancoDasAssinaturas assinaturas, AcompanhamentoDasAssinaturas acompanhamento, BancoDosPlanos planos) {
		this.assinaturas = assinaturas;
		this.acompanhamento = acompanhamento;
		this.planos = planos;
	}

	@Override
	public String aoSuspender(long contaId, Instant agora) {
		String conta = null;
		for (Long id : assinaturas.daConta(contaId).stream().filter(a -> a.estado != Estado.ENCERRADA).map(a -> a.id).toList()) {
			String desta = assinaturas.travar(id).map(a -> parar(a, agora)).orElse(null);
			conta = desta == null ? conta : desta;
		}
		return conta;
	}

	/** O que contar à pessoa (nulo: a que ainda não tinha sido paga acaba em silêncio). */
	private String parar(Assinatura a, Instant agora) {
		String plano = planos.pago().nome();
		if (acompanhamento.soAPessoaDesfaz(a)) {
			return a.aindaCobra() ? FrasesDosPlanos.soVoceCancela(plano) : null;
		}
		boolean paga = a.comecouEm != null;
		boolean devolve = a.devolveAQuemPerdeAConta(agora);
		if (devolve || !paga) {
			int volta = AcompanhamentoDasAssinaturas.quantoVolta(a, assinaturas.cobrancas(a.id), agora);
			// Mesmo a que ainda não foi paga: a página do pagamento pode continuar aberta em outro aparelho.
			a.desfazer(Quem.EQUIPE, MOTIVO, agora);
			a.aDevolverDesde = devolve ? agora : a.aDevolverDesde;
			gravar(a, new Mudanca(Passo.ENCERROU, Quem.EQUIPE, MOTIVO), devolve, agora);
			return paga ? FrasesDosPlanos.naoPagaMais(plano, volta) : null;
		}
		if (a.aindaCobra()) {
			gravar(a, a.cancelar(Quem.EQUIPE, MOTIVO, agora), false, agora);
		}
		return FrasesDosPlanos.naoPagaMais(plano, null) + (a.estado != Estado.CANCELADA ? ""
				: " Se a sua conta voltar até " + FrasesDosPlanos.dia(a.valeAte, agora) + ", o que você já pagou continua valendo.");
	}

	private void gravar(Assinatura a, Mudanca m, boolean devolve, Instant agora) {
		acompanhamento.desfazerDepois(a, devolve, agora);
		assinaturas.salvar(a);
		assinaturas.anotar(a, m, agora);
	}

	@Override
	public String aoVoltar(long contaId, Instant agora) {
		List<Assinatura> paradas = assinaturas.daConta(contaId).stream().filter(a -> a.comecouEm != null && MOTIVO.equals(a.motivo)).toList();
		if (paradas.isEmpty()) {
			return null;
		}
		String plano = planos.pago().nome();
		return paradas.stream()
			.filter(a -> a.estado == Estado.CANCELADA && a.valeAte.isAfter(agora))
			.findFirst()
			.map(a -> "Seu plano " + plano + " continua aberto até " + FrasesDosPlanos.dia(a.valeAte, agora)
					+ " e não renova sozinho. Para seguir com ele depois disso, abra Meu plano.")
			.orElse("Sua assinatura do plano " + plano + " terminou com a suspensão. Se quiser, você pode assinar de novo.");
	}

}
