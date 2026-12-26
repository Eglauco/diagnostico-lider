package br.com.diagnosticolider.mensagens;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

/**
 * O texto das conversas fica cifrado no banco (AES-256-GCM), com a chave fora dele (MENSAGENS_CHAVE): uma cópia do banco,
 * um backup ou uma consulta de suporte não mostra conversa nenhuma. O servidor abre o texto para mostrar aos dois; por
 * isso a tela nunca promete "ponta a ponta". Perder a chave é perder as conversas: ela precisa de uma cópia guardada fora
 * do Railway.
 * <p>
 * Guardado: a versão da chave (1 byte), o vetor (12 bytes) e o texto com a marca de autenticação. O contexto (de qual
 * conversa e mensagem) entra na conta: um texto copiado para outra linha não abre.
 * <p>
 * O Suporte usa a mesma cifra para o texto dos atendimentos (lá, a equipe lê: a cifra protege a cópia do banco).
 */
@Component
public class CifraDasMensagens {

	private static final byte VERSAO = 1;

	private static final int VETOR = 12;

	private static final int MARCA_EM_BITS = 128;

	private static final int CHAVE = 32;

	private final SecretKeySpec chave;

	private final SecureRandom sorteio = new SecureRandom();

	CifraDasMensagens(MensagensProperties propriedades) {
		this.chave = new SecretKeySpec(chave(propriedades.chave()), "AES");
	}

	/** Cifra o texto (nulo continua nulo). */
	public byte[] fechar(String texto, String contexto) {
		if (texto == null) {
			return null;
		}
		byte[] vetor = new byte[VETOR];
		sorteio.nextBytes(vetor);
		try {
			Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
			cifra.init(Cipher.ENCRYPT_MODE, chave, new GCMParameterSpec(MARCA_EM_BITS, vetor));
			cifra.updateAAD(contexto.getBytes(StandardCharsets.UTF_8));
			byte[] fechado = cifra.doFinal(texto.getBytes(StandardCharsets.UTF_8));
			return ByteBuffer.allocate(1 + VETOR + fechado.length).put(VERSAO).put(vetor).put(fechado).array();
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("Não deu para cifrar o texto da mensagem", e);
		}
	}

	/** Abre o texto que {@link #fechar} guardou com o mesmo contexto. */
	public String abrir(byte[] guardado, String contexto) {
		if (guardado == null) {
			return null;
		}
		if (guardado.length < 1 + VETOR || guardado[0] != VERSAO) {
			throw new IllegalStateException("Texto guardado com uma chave que este servidor não conhece");
		}
		try {
			Cipher cifra = Cipher.getInstance("AES/GCM/NoPadding");
			cifra.init(Cipher.DECRYPT_MODE, chave, new GCMParameterSpec(MARCA_EM_BITS, guardado, 1, VETOR));
			cifra.updateAAD(contexto.getBytes(StandardCharsets.UTF_8));
			return new String(cifra.doFinal(guardado, 1 + VETOR, guardado.length - 1 - VETOR), StandardCharsets.UTF_8);
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("Não deu para abrir o texto da mensagem", e);
		}
	}

	private static byte[] chave(String emBase64) {
		byte[] bytes;
		try {
			bytes = Base64.getDecoder().decode(emBase64 == null ? "" : emBase64.strip());
		}
		catch (IllegalArgumentException e) {
			throw new IllegalStateException("MENSAGENS_CHAVE precisa ser um texto em base64", e);
		}
		if (bytes.length != CHAVE) {
			throw new IllegalStateException("MENSAGENS_CHAVE precisa ter 32 bytes em base64 (openssl rand -base64 32)");
		}
		return bytes;
	}

}
