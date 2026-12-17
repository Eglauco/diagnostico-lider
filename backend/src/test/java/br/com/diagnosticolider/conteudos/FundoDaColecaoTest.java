package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.arquivos.Armazenamento;

class FundoDaColecaoTest {

	private static final Instant AGORA = Instant.parse("2026-12-02T12:00:00Z");

	@Test
	void trocarOFundoSobeAVersaoEDevolveAAnteriorParaApagar() {
		Colecao c = new Colecao("rota-da-ascensao", "Rota da Ascensão", AGORA);
		assertThat(c.temFundo()).isFalse();

		assertThat(c.trocarFundo(1920, 1080, 30, 60, AGORA)).isNull();
		assertThat(c.temFundo()).isTrue();
		assertThat(c.getFundoVersao()).isEqualTo(1);
		assertThat(c.getFundoFocoX()).isEqualTo(30);
		assertThat(c.getFundoFocoY()).isEqualTo(60);

		assertThat(c.trocarFundo(1920, 1280, 50, 50, AGORA)).isEqualTo(1);
		assertThat(c.getFundoVersao()).isEqualTo(2);
		assertThat(c.getFundoAltura()).isEqualTo(1280);
	}

	@Test
	void tirarOFundoNaoReaproveitaAVersao() {
		Colecao c = new Colecao("rota", "Rota", AGORA);
		c.trocarFundo(1920, 1080, 50, 50, AGORA);

		assertThat(c.removerFundo(AGORA)).isEqualTo(1);
		assertThat(c.temFundo()).isFalse();
		assertThat(c.getFundoLargura()).isNull();
		assertThat(c.getFundoAltura()).isNull();
		// Tirar de novo não tem o que apagar.
		assertThat(c.removerFundo(AGORA)).isNull();

		// O endereço da versão 1 nunca volta a valer.
		assertThat(c.trocarFundo(1600, 900, 50, 50, AGORA)).isNull();
		assertThat(c.getFundoVersao()).isEqualTo(2);
	}

	@Test
	void caminhosDoFundoNasTresLarguras() {
		assertThat(ArquivosDoCatalogo.caminhosDoFundo(7, 3)).containsExactly("colecoes/7/fundo-v3-640.jpg", "colecoes/7/fundo-v3-1280.jpg",
				"colecoes/7/fundo-v3-1920.jpg");
		assertThat(ArquivosDoCatalogo.caminhosDoFundo(7, null)).isEmpty();
	}

	@Test
	void semFundoNaoHaImagemEComFundoHaOsTresEnderecos() throws Exception {
		ArquivosDoCatalogo arquivos = new ArquivosDoCatalogo(new Memoria());
		Colecao c = new Colecao("rota", "Rota", AGORA);
		definirId(c, 7L);
		assertThat(arquivos.fundo(c)).isNull();

		c.trocarFundo(1920, 1080, 25, 70, AGORA);
		ConteudoDtos.Imagem fundo = arquivos.fundo(c);
		assertThat(fundo.urls()).containsOnlyKeys(640, 1280, 1920);
		assertThat(fundo.urls().get(1920)).isEqualTo("https://bucket.exemplo/colecoes/7/fundo-v1-1920.jpg");
		assertThat(fundo.largura()).isEqualTo(1920);
		assertThat(fundo.altura()).isEqualTo(1080);
		assertThat(fundo.focoX()).isEqualTo(25);
		assertThat(fundo.focoY()).isEqualTo(70);
	}

	private static void definirId(Colecao c, long id) throws ReflectiveOperationException {
		Field campo = Colecao.class.getDeclaredField("id");
		campo.setAccessible(true);
		campo.set(c, id);
	}

	/** Um bucket de mentira: tudo existe e o endereço assinado é o caminho num domínio de exemplo. */
	private static final class Memoria implements Armazenamento {

		@Override
		public void gravar(String caminho, byte[] conteudo, String tipo) {
		}

		@Override
		public Optional<byte[]> ler(String caminho) {
			return Optional.of(new byte[] { 1 });
		}

		@Override
		public String urlDireta(String caminho) {
			return "https://bucket.exemplo/" + caminho;
		}

		@Override
		public void apagar(String caminho) {
		}

		@Override
		public void preparar() {
		}

		@Override
		public String descricao() {
			return "memória do teste";
		}

	}

}
