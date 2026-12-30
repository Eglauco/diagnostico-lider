package br.com.diagnosticolider.pagamentos.lojas;

import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.Signature;
import java.time.Instant;
import java.util.Base64;

import org.springframework.http.HttpHeaders;

import br.com.diagnosticolider.pagamentos.NaRede;
import tools.jackson.databind.JsonNode;

/** Uma loja que responde no lugar da rede, com o formato que a documentação dela descreve. */
abstract class LojaNaRede extends NaRede {

	static final String ENDERECO = "https://loja.exemplo.test";

	static final String PACOTE = "br.com.exemplo.app";

	static final String CHAVE = "uma-chave-sorteada";

	abstract Resposta responder(String metodo, String caminho, String busca, String autorizacao, byte[] corpo);

	@Override
	protected final Resposta responder(Pedido p) {
		return responder(p.metodo(), p.caminho(), p.busca(), p.cabecalhos().getFirst(HttpHeaders.AUTHORIZATION), p.corpo());
	}

	static KeyPair chaves(String algoritmo, int tamanho) {
		try {
			var gerador = KeyPairGenerator.getInstance(algoritmo);
			gerador.initialize(tamanho);
			return gerador.generateKeyPair();
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** O arquivo que a loja entrega. */
	static String pem(KeyPair chaves) {
		return "-----BEGIN PRIVATE KEY-----\n" + Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(chaves.getPrivate().getEncoded())
				+ "\n-----END PRIVATE KEY-----\n";
	}

	/** Confere a assinatura do JWT como a loja faria, e devolve o corpo (nulo: não confere ou venceu). */
	JsonNode conferir(String jwt, PublicKey chave) {
		try {
			String[] p = jwt.split("\\.");
			Signature s = Signature.getInstance("EC".equals(chave.getAlgorithm()) ? "SHA256withECDSAinP1363Format" : "SHA256withRSA");
			s.initVerify(chave);
			s.update((p[0] + "." + p[1]).getBytes());
			if (!s.verify(Base64.getUrlDecoder().decode(p[2]))) {
				return null;
			}
			JsonNode corpo = json.readTree(Base64.getUrlDecoder().decode(p[1]));
			long agora = Instant.now().getEpochSecond();
			return corpo.path("iat").asLong() <= agora + 5 && corpo.path("exp").asLong() > agora && corpo.path("exp").asLong() <= agora + 3600 ? corpo : null;
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** Um JWT com este conteúdo, como a loja manda (a assinatura dele não é conferida aqui). */
	String jwt(Object corpo) {
		var b64 = Base64.getUrlEncoder().withoutPadding();
		return b64.encodeToString("{\"alg\":\"ES256\"}".getBytes()) + "." + b64.encodeToString(json.writeValueAsBytes(corpo)) + "." + b64.encodeToString(new byte[64]);
	}

}
