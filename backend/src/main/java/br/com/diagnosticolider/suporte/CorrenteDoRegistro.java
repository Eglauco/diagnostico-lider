package br.com.diagnosticolider.suporte;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * A corrente do registro para auditoria: cada linha leva a marca (SHA-256) dela mesma e da anterior. Mudar, tirar ou trocar uma de lugar
 * quebra a corrente dali em diante. A marca de uma mensagem é um HMAC com a chave do atendimento: prova que o texto é aquele sem
 * guardar o texto, e perde o sentido quando a chave é apagada com a conta.
 */
final class CorrenteDoRegistro {

	/** Uma linha do registro. quando: com a precisão do banco (microssegundos). */
	record Linha(long corrente, int seq, Instant quando, String tipo, Atendimento.Quem quem, Long usuarioId, Long mensagemSeq, byte[] marca,
			String detalhe, byte[] anterior, byte[] esta) {
	}

	/** O que a conferência achou. quebrouEm: a primeira linha que não bate (nulo: está inteira). */
	record Conferencia(int linhas, Integer quebrouEm) {

		boolean inteira() {
			return quebrouEm == null;
		}

	}

	private CorrenteDoRegistro() {
	}

	/** A marca de uma linha: tudo o que ela diz, numa ordem fixa, com a marca da anterior no fim. */
	static byte[] marcaDaLinha(long corrente, int seq, Instant quando, String tipo, Atendimento.Quem quem, Long usuarioId, Long mensagemSeq,
			byte[] marca, String detalhe, byte[] anterior) {
		String tudo = String.join("\n", "suporte-1", Long.toString(corrente), Integer.toString(seq), quando.toString(), tipo, quem.name(), vazio(usuarioId),
				vazio(mensagemSeq), hex(marca), detalhe == null ? "" : detalhe, hex(anterior));
		return sha256(tudo.getBytes(StandardCharsets.UTF_8));
	}

	/** Refaz as contas de uma corrente inteira, na ordem. ultima: a marca que o atendimento guarda da última linha (nula: não conferir). */
	static Conferencia conferir(List<Linha> linhas, Integer ultimaSeq, byte[] ultima) {
		byte[] anterior = null;
		int esperada = 1;
		for (Linha l : linhas) {
			boolean bate = l.seq() == esperada && Arrays.equals(anterior, l.anterior()) && Arrays.equals(l.esta(),
					marcaDaLinha(l.corrente(), l.seq(), l.quando(), l.tipo(), l.quem(), l.usuarioId(), l.mensagemSeq(), l.marca(), l.detalhe(), anterior));
			if (!bate) {
				return new Conferencia(linhas.size(), esperada);
			}
			anterior = l.esta();
			esperada++;
		}
		// Tirar as últimas linhas não quebra a corrente: aparece porque o atendimento sabe qual foi a última.
		if (ultimaSeq != null && (ultimaSeq != esperada - 1 || !Arrays.equals(ultima, anterior))) {
			return new Conferencia(linhas.size(), esperada);
		}
		return new Conferencia(linhas.size(), null);
	}

	/** A marca de uma mensagem, presa ao lugar dela na conversa. */
	static byte[] marcaDaMensagem(byte[] sal, long seq, Atendimento.Quem autor, byte[] conteudo) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(sal, "HmacSHA256"));
			mac.update((seq + "\n" + autor.name() + "\n").getBytes(StandardCharsets.UTF_8));
			return mac.doFinal(conteudo);
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("Não deu para marcar a mensagem do Suporte", e);
		}
	}

	static byte[] sha256(byte[] bytes) {
		try {
			return MessageDigest.getInstance("SHA-256").digest(bytes);
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("Este servidor não tem SHA-256", e);
		}
	}

	static String hex(byte[] bytes) {
		return bytes == null ? "" : HexFormat.of().formatHex(bytes);
	}

	private static String vazio(Long n) {
		return n == null ? "" : n.toString();
	}

}
