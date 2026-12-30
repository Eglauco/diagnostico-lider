package br.com.diagnosticolider.pagamentos;

import java.util.Collection;
import java.util.Collections;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * Os provedores deste servidor. No site, um só vende as assinaturas novas, e os outros que continuam aqui cuidam das que nasceram neles: é
 * assim que se troca de provedor, com o novo vendendo e o antigo saindo quando a última assinatura dele acabar. Dentro do app, quem vende é a
 * loja de aplicativos do aparelho.
 */
@Component
public class Provedores {

	/** As lojas de aplicativos que a plataforma conhece, ligadas neste servidor ou não: o código e o nome. */
	public static final Map<String, String> LOJAS = Collections.unmodifiableMap(new TreeMap<>(Map.of("apple", "App Store", "google", "Google Play")));

	private final Map<String, ProvedorDePagamentos> porCodigo;

	private final ProvedorDePagamentos quemVende;

	Provedores(ObjectProvider<ProvedorDePagamentos> todos, PagamentosProperties propriedades) {
		this.porCodigo = todos.stream().collect(Collectors.toMap(ProvedorDePagamentos::codigo, Function.identity()));
		this.quemVende = propriedades.provedor() == null ? null : porCodigo.get(propriedades.provedor());
		if (propriedades.provedor() != null && (quemVende == null || quemVende instanceof LojaDeAplicativos)) {
			throw new IllegalStateException("PAGAMENTOS_PROVEDOR=" + propriedades.provedor() + ", mas quem pode vender no site deste servidor é "
					+ porCodigo.values().stream().filter(p -> !(p instanceof LojaDeAplicativos)).map(ProvedorDePagamentos::codigo).toList()
					+ ". Confira o nome e as chaves dele.");
		}
	}

	/** Quem vende as assinaturas novas no site (vazio: ninguém ainda). */
	public Optional<ProvedorDePagamentos> quemVende() {
		return Optional.ofNullable(quemVende);
	}

	/** Dá para assinar por algum caminho: no site ou no app. */
	public boolean alguemVende() {
		return quemVende != null || LOJAS.keySet().stream().anyMatch(codigo -> loja(codigo).isPresent());
	}

	/** A loja de aplicativos com este código (vazio: falta ligar as chaves dela, ou não existe). */
	public Optional<LojaDeAplicativos> loja(String codigo) {
		return codigo != null && porCodigo.get(codigo) instanceof LojaDeAplicativos loja ? Optional.of(loja) : Optional.empty();
	}

	/** Todos os deste servidor: quem vende, os que só cuidam das assinaturas que nasceram neles e as lojas de aplicativos. */
	public Collection<ProvedorDePagamentos> todos() {
		return porCodigo.values();
	}

	public Optional<ProvedorDePagamentos> doCodigo(String codigo) {
		return Optional.ofNullable(porCodigo.get(codigo));
	}

}
