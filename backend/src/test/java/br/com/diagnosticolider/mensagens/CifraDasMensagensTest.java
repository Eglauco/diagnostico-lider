package br.com.diagnosticolider.mensagens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import org.junit.jupiter.api.Test;

/** O texto das conversas no banco: cifrado, preso ao lugar dele e ilegível sem a chave. */
class CifraDasMensagensTest {

	private static final String CONTEXTO = CartoesDeMensagem.contexto(7, 3);

	private static CifraDasMensagens cifra(int byteDaChave) {
		byte[] chave = new byte[32];
		java.util.Arrays.fill(chave, (byte) byteDaChave);
		return new CifraDasMensagens(new MensagensProperties(Base64.getEncoder().encodeToString(chave), false));
	}

	@Test
	void oQueFechaAbreIgual() {
		String texto = "Combinado: falo com a equipe na segunda 👏\nE você?";
		byte[] guardado = cifra(1).fechar(texto, CONTEXTO);
		assertThat(new String(guardado, StandardCharsets.UTF_8)).doesNotContain("Combinado", "segunda");
		assertThat(cifra(1).abrir(guardado, CONTEXTO)).isEqualTo(texto);
	}

	@Test
	void oMesmoTextoNuncaFicaIgualNoBanco() {
		assertThat(cifra(1).fechar("Oi", CONTEXTO)).isNotEqualTo(cifra(1).fechar("Oi", CONTEXTO));
	}

	@Test
	void umTextoCopiadoParaOutraMensagemNaoAbre() {
		byte[] guardado = cifra(1).fechar("Oi", CONTEXTO);
		assertThatThrownBy(() -> cifra(1).abrir(guardado, CartoesDeMensagem.contexto(7, 4))).isInstanceOf(IllegalStateException.class);
		assertThatThrownBy(() -> cifra(1).abrir(guardado, CartoesDeMensagem.contexto(8, 3))).isInstanceOf(IllegalStateException.class);
	}

	@Test
	void outraChaveOuUmByteTrocadoNaoAbre() {
		byte[] guardado = cifra(1).fechar("Oi", CONTEXTO);
		assertThatThrownBy(() -> cifra(2).abrir(guardado, CONTEXTO)).isInstanceOf(IllegalStateException.class);
		guardado[guardado.length - 1] ^= 1;
		assertThatThrownBy(() -> cifra(1).abrir(guardado, CONTEXTO)).isInstanceOf(IllegalStateException.class);
	}

	@Test
	void semTextoContinuaSemTexto() {
		assertThat(cifra(1).fechar(null, CONTEXTO)).isNull();
		assertThat(cifra(1).abrir(null, CONTEXTO)).isNull();
	}

	@Test
	void oServidorNaoSobeSemUmaChaveDe32Bytes() {
		for (String chave : new String[] { null, "", "curta", Base64.getEncoder().encodeToString(new byte[16]) }) {
			assertThatThrownBy(() -> new CifraDasMensagens(new MensagensProperties(chave, false))).as(String.valueOf(chave))
				.isInstanceOf(IllegalStateException.class)
				.hasMessageContaining("MENSAGENS_CHAVE");
		}
	}

	@Test
	void aChaveNuncaApareceNoLog() {
		String chave = Base64.getEncoder().encodeToString(new byte[32]);
		assertThat(new MensagensProperties(chave, true).toString()).doesNotContain(chave);
	}

}
