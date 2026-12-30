package br.com.diagnosticolider.pagamentos.simulado;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import br.com.diagnosticolider.pagamentos.AvisoLido;
import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import br.com.diagnosticolider.pagamentos.Checkout;
import br.com.diagnosticolider.pagamentos.Compra;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Recurso;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.Retrato;

/**
 * Uma loja de aplicativos de mentira, com o que cada uma das duas deixa fazer. Quem compra é a janela de mentira do app em desenvolvimento
 * (no navegador e no Expo Go não há a loja de verdade), e quem guarda é o mesmo caixa do {@link ProvedorSimulado}.
 */
class LojaSimulada implements LojaDeAplicativos {

	/** O comprovante que o app em desenvolvimento monta: "simulada:codigo:MENSAL:4990". */
	private static final Pattern COMPROVANTE = Pattern.compile("simulada:([0-9a-f-]{36}):(MENSAL|ANUAL):(\\d{3,7})");

	private final ProvedorSimulado caixa;

	private final String codigo;

	private final String nome;

	private final Set<Recurso> recursos;

	private final String pedirDeVolta;

	LojaSimulada(ProvedorSimulado caixa, String codigo, String nome, Set<Recurso> recursos, String pedirDeVolta) {
		this.caixa = caixa;
		this.codigo = codigo;
		this.nome = nome;
		this.recursos = recursos;
		this.pedirDeVolta = pedirDeVolta;
	}

	@Override
	public String codigo() {
		return codigo;
	}

	@Override
	public String nome() {
		return nome;
	}

	@Override
	public Set<Recurso> recursos() {
		return recursos;
	}

	@Override
	public boolean deMentira() {
		return true;
	}

	@Override
	public String produto(Periodo periodo) {
		return periodo == Periodo.ANUAL ? "premium_anual" : "premium_mensal";
	}

	@Override
	public Optional<Compra> comprovar(String comprovante) {
		Matcher m = COMPROVANTE.matcher(comprovante == null ? "" : comprovante);
		if (!m.matches()) {
			return Optional.empty();
		}
		Periodo periodo = Periodo.valueOf(m.group(2));
		String ref = caixa.vender(UUID.fromString(m.group(1)), codigo, nome, periodo, Integer.parseInt(m.group(3)));
		return Optional.of(new Compra(new Referencias(UUID.fromString(m.group(1)), null, ref, null), null, periodo));
	}

	@Override
	public Optional<Retrato> consultar(Referencias r) {
		return caixa.consultar(r);
	}

	@Override
	public void cancelar(Referencias r) {
		caixa.cancelar(r);
	}

	@Override
	public void devolver(Referencias r, String cobranca) {
		caixa.devolver(r, cobranca);
	}

	@Override
	public String gerenciar(Referencias r, Periodo periodo) {
		String meuPlano = caixa.portal() + "/portal-lider/meu-plano";
		return caixa.paginaDaAssinatura(r, meuPlano).orElseGet(caixa::portal);
	}

	@Override
	public Optional<String> pedirDeVolta() {
		return Optional.ofNullable(pedirDeVolta);
	}

	@Override
	public AvisoLido ler(AvisoRecebido aviso) throws AvisoRecusado {
		return caixa.ler(aviso);
	}

}
