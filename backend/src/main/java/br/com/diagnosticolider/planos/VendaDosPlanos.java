package br.com.diagnosticolider.planos;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.ProvedorDePagamentos;
import br.com.diagnosticolider.pagamentos.Provedores;
import br.com.diagnosticolider.planos.BancoDosPlanos.Chaves;
import br.com.diagnosticolider.planos.BancoDosPlanos.Preco;

/** Em que pé está a venda: um lugar só, para as telas do líder, para o painel e para quem assina. */
@Component
class VendaDosPlanos {

	enum Situacao {

		/** Todos assistem a tudo, e nenhuma tela fala de plano. */
		DESLIGADO,

		/** Há exclusivos, e ainda não dá para assinar: a pessoa pede para ser avisada, e a equipe pode dar o acesso. */
		SEM_VENDA,

		VENDENDO

	}

	private final BancoDosPlanos planos;

	private final Provedores provedores;

	VendaDosPlanos(BancoDosPlanos planos, Provedores provedores) {
		this.planos = planos;
		this.provedores = provedores;
	}

	/** No site. */
	Situacao situacao() {
		return situacao(null);
	}

	/** No site (loja nula) ou dentro do app, pela loja do aparelho. Cada caminho vende por si: o app pode vender antes do site. */
	Situacao situacao(String loja) {
		Chaves chaves = planos.chaves();
		if (!chaves.exclusivosValem()) {
			return Situacao.DESLIGADO;
		}
		boolean temQuemVenda = loja == null ? provedores.quemVende().isPresent() : provedores.loja(loja).isPresent();
		return chaves.vendasAbertas() && temQuemVenda && !precos().isEmpty() ? Situacao.VENDENDO : Situacao.SEM_VENDA;
	}

	/** Os nomes das lojas de aplicativos em que dá para assinar agora. */
	List<String> noApp() {
		return Provedores.LOJAS.keySet().stream().flatMap(l -> loja(l).stream()).map(LojaDeAplicativos::nome).toList();
	}

	/** O que o painel mostra: à venda no site ou em alguma loja de aplicativos. */
	Situacao emAlgumLugar() {
		Situacao noSite = situacao();
		return noSite == Situacao.SEM_VENDA && !noApp().isEmpty() ? Situacao.VENDENDO : noSite;
	}

	/** A loja de aplicativos que vende agora (vazio: não está à venda por ela). */
	Optional<LojaDeAplicativos> loja(String codigo) {
		return codigo != null && situacao(codigo) == Situacao.VENDENDO ? provedores.loja(codigo) : Optional.empty();
	}

	/** Quem abre os pagamentos do site agora (vazio: não está à venda). */
	Optional<ProvedorDePagamentos> quemVende() {
		return situacao() == Situacao.VENDENDO ? provedores.quemVende() : Optional.empty();
	}

	List<Preco> precos() {
		return planos.precos(planos.pago().id());
	}

	/** "R$ 49,90 por mês", para o convite do site a quem tocou num exclusivo (vazio: não está à venda). No app, o preço é o da loja. */
	Optional<String> aPartirDe() {
		if (situacao() != Situacao.VENDENDO) {
			return Optional.empty();
		}
		List<Preco> precos = precos();
		Preco preco = precos.stream().filter(p -> p.periodo() == Periodo.MENSAL).findFirst().orElseGet(precos::getFirst);
		return Optional.of(FrasesDosPlanos.preco(preco.centavos(), preco.periodo()));
	}

}
