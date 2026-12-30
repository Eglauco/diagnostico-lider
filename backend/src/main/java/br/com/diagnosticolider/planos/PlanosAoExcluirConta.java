package br.com.diagnosticolider.planos;

import java.sql.Types;
import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Mudanca;
import br.com.diagnosticolider.planos.Assinatura.Passo;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.portal.AoExcluirConta;

/**
 * Quem exclui a conta não é cobrado de novo: a assinatura acaba na mesma transação, e o provedor recebe o pedido logo depois, quantas vezes
 * for preciso. Nos primeiros 7 dias, o dinheiro também volta. A da App Store é a exceção: a Apple só ouve a própria pessoa, e a tela de
 * excluir avisa antes. Ficam os registros que a lei manda guardar (o que foi contratado e pago), sem
 * o nome nem o e-mail; os avisos do provedor, que trazem os dois, saem.
 */
@Component
class PlanosAoExcluirConta implements AoExcluirConta {

	private final BancoDasAssinaturas assinaturas;

	private final AcompanhamentoDasAssinaturas acompanhamento;

	private final BancoDosPlanos planos;

	private final JdbcClient banco;

	private final Clock clock;

	PlanosAoExcluirConta(BancoDasAssinaturas assinaturas, AcompanhamentoDasAssinaturas acompanhamento, BancoDosPlanos planos, JdbcClient banco,
			Clock clock) {
		this.assinaturas = assinaturas;
		this.acompanhamento = acompanhamento;
		this.planos = planos;
		this.banco = banco;
		this.clock = clock;
	}

	@Override
	public Runnable preparar(long contaId) {
		List<Long> ids = assinaturas.daConta(contaId).stream().map(a -> a.id).toList();
		return () -> ids.forEach(this::encerrar);
	}

	@Override
	public String avisar(long contaId) {
		List<Assinatura> todas = assinaturas.daConta(contaId).stream().filter(a -> a.comecouEm != null).toList();
		if (todas.isEmpty()) {
			return null;
		}
		String guarda = "Ficam os registros do que você assinou e pagou, sem o seu nome, porque a lei manda guardar.";
		return todas.stream().filter(a -> a.estado.valendo()).findFirst().map(this::oQueAcontece).map(o -> o + " ").orElse("") + guarda;
	}

	private String oQueAcontece(Assinatura a) {
		String plano = planos.pago().nome();
		if (acompanhamento.soAPessoaDesfaz(a)) {
			return a.aindaCobra() ? FrasesDosPlanos.soVoceCancela(plano) : null;
		}
		Instant agora = clock.instant();
		return FrasesDosPlanos.naoPagaMais(plano,
				a.devolveAQuemPerdeAConta(agora) ? AcompanhamentoDasAssinaturas.quantoVolta(a, assinaturas.cobrancas(a.id), agora) : null);
	}

	/** Aqui a conta já saiu do banco: a assinatura está sem dono. */
	private void encerrar(long id) {
		Assinatura a = assinaturas.travar(id).orElse(null);
		if (a == null) {
			return;
		}
		Instant agora = clock.instant();
		if (a.estado != Estado.ENCERRADA) {
			boolean devolve = a.devolveAQuemPerdeAConta(agora) && !acompanhamento.soAPessoaDesfaz(a);
			a.desfazer(Quem.LIDER, "Excluiu a conta.", agora);
			a.aDevolverDesde = devolve ? agora : a.aDevolverDesde;
			// Mesmo a que ainda não foi paga: a página do pagamento pode continuar aberta em outro aparelho.
			acompanhamento.desfazerDepois(a, devolve, agora);
			assinaturas.anotar(a, new Mudanca(Passo.ENCERROU, Quem.LIDER, a.motivo), agora);
		}
		a.checkoutUrl = null;
		assinaturas.salvar(a);
		// O aviso de uma loja só traz o código dela.
		banco.sql("update pagamento_aviso set corpo = null where codigo = :codigo or provedor = :provedor and assinatura_ref in (:assinatura, :checkout)")
			.param("codigo", a.codigo)
			.param("provedor", a.provedor)
			.param("assinatura", a.assinaturaRef, Types.VARCHAR)
			.param("checkout", a.checkoutRef, Types.VARCHAR)
			.update();
	}

}
