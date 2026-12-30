package br.com.diagnosticolider.pagamentos;

/** O aviso não veio do provedor (a assinatura não confere) ou não dá para ler. */
public class AvisoRecusado extends Exception {

	private static final long serialVersionUID = 1L;

	public AvisoRecusado(String motivo) {
		super(motivo);
	}

}
