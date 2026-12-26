package br.com.diagnosticolider.portal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

import org.springframework.http.HttpStatus;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * De quem é a tela que está chamando. O cookie do portal é um só por navegador: quando outra conta entra em outra aba, a aba que
 * ficou aberta continua mostrando a conta de antes, e o que ela mandasse sairia em nome da nova. Por isso o site manda em cada
 * chamada a marca da conta que está na tela (a que veio com a sessão), e o servidor recusa (412) se o cookie já é de outra. A marca
 * não é segredo, só não mostra o número da conta. O app manda o próprio acesso em cada chamada e não precisa dela.
 */
public final class MarcaDaConta {

	/** O mesmo nome está em conta-portal.ts, no site. */
	public static final String CABECALHO = "X-Conta";

	private static final String OUTRA_CONTA = "Outra conta entrou neste navegador. Recarregue a página para continuar com ela.";

	private MarcaDaConta() {
	}

	public static String de(long conta) {
		try {
			byte[] resumo = MessageDigest.getInstance("SHA-256").digest(("conta do portal " + conta).getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(resumo, 0, 8);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** A tela é desta conta (ou não disse de quem é). */
	public static boolean confere(String marca, long conta) {
		return marca == null || marca.isBlank() || marca.equals(de(conta));
	}

	/** Recusa a chamada de uma tela que ainda mostra outra conta. */
	static void conferir(String marca, long conta) {
		if (!confere(marca, conta)) {
			throw RegraNegocioException.comStatus(HttpStatus.PRECONDITION_FAILED, OUTRA_CONTA);
		}
	}

}
