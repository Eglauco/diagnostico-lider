package br.com.diagnosticolider.pagamentos;

/**
 * O provedor não fez o que foi pedido. A mensagem vai para o registro e para a equipe, nunca para o líder.
 */
public class FalhaNoProvedor extends RuntimeException {

	private static final long serialVersionUID = 1L;

	private final boolean passageira;

	private FalhaNoProvedor(String motivo, boolean passageira, Throwable causa) {
		super(motivo, causa);
		this.passageira = passageira;
	}

	/** A rede caiu, o provedor está fora ou pediu para esperar: vale tentar de novo. */
	public static FalhaNoProvedor passageira(String motivo, Throwable causa) {
		return new FalhaNoProvedor(motivo, true, causa);
	}

	/** O provedor entendeu e recusou: repetir igual não muda nada. */
	public static FalhaNoProvedor definitiva(String motivo) {
		return new FalhaNoProvedor(motivo, false, null);
	}

	public boolean isPassageira() {
		return passageira;
	}

}
