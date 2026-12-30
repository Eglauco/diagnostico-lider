package br.com.diagnosticolider.pagamentos.lojas;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;
import java.util.Map;

import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** O JWT com que o servidor se apresenta às duas lojas, assinado com a chave que a conta delas gerou, e a leitura dos que elas mandam. */
final class PedidoAssinado {

	private static final Base64.Encoder TEXTO = Base64.getUrlEncoder().withoutPadding();

	private PedidoAssinado() {
	}

	/** algoritmo: "EC" (a Apple) ou "RSA" (o Google). pem: o arquivo como a loja entrega, mesmo com as quebras de linha escritas como \n. */
	static PrivateKey chave(String algoritmo, String pem) {
		try {
			String miolo = pem.replace("\\n", "\n").replaceAll("-----[A-Z ]+-----", "").replaceAll("\\s", "");
			return KeyFactory.getInstance(algoritmo).generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(miolo)));
		}
		catch (GeneralSecurityException | IllegalArgumentException e) {
			// Sem a causa: a mensagem dela pode mostrar um pedaço da chave.
			throw new IllegalStateException("A chave da loja de aplicativos não abriu: confira se o arquivo foi colado inteiro.");
		}
	}

	static String assinar(JsonMapper json, Map<String, Object> cabecalho, Map<String, Object> corpo, PrivateKey chave) {
		String texto = parte(json, cabecalho) + "." + parte(json, corpo);
		try {
			Signature assinatura = Signature.getInstance("EC".equals(chave.getAlgorithm()) ? "SHA256withECDSAinP1363Format" : "SHA256withRSA");
			assinatura.initSign(chave);
			assinatura.update(texto.getBytes(StandardCharsets.US_ASCII));
			return texto + "." + TEXTO.encodeToString(assinatura.sign());
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("A chave da loja de aplicativos não assina.", e);
		}
	}

	private static String parte(JsonMapper json, Map<String, Object> dados) {
		return TEXTO.encodeToString(json.writeValueAsBytes(dados));
	}

	/** O conteúdo de um JWT. A assinatura dele não é conferida: só chega aqui o que a loja respondeu, ou um aviso, que não prova nada. */
	static JsonNode corpo(JsonMapper json, String jwt) {
		String[] partes = jwt.split("\\.");
		if (partes.length != 3) {
			throw new IllegalArgumentException("não é um JWT");
		}
		return json.readTree(Base64.getUrlDecoder().decode(partes[1]));
	}

	/**
	 * Só a loja conhece o endereço com a chave. É o bastante: o aviso apenas manda perguntar a ela, pela conta do servidor, como está uma
	 * assinatura que já é daqui.
	 */
	static void conferirAChave(LojasProperties propriedades, AvisoRecebido aviso) throws AvisoRecusado {
		String certa = propriedades.chaveDosAvisos();
		if (certa == null || certa.isBlank() || aviso.chave() == null
				|| !MessageDigest.isEqual(certa.getBytes(StandardCharsets.UTF_8), aviso.chave().getBytes(StandardCharsets.UTF_8))) {
			throw new AvisoRecusado("a chave do endereço não confere");
		}
	}

}
