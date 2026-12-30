package br.com.diagnosticolider.revisores;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;

import org.springframework.core.io.ClassPathResource;

import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade;
import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade.Perfil;
import br.com.diagnosticolider.mensagens.DemonstracaoDasMensagens;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Estudo;

/**
 * O que a demonstração tem, em resources/revisores/demonstracao.json: a conta dos revisores, os colegas (pessoas inventadas, com um e-mail
 * do domínio reservado ".example"), as conversas, as perguntas e as mensagens. As datas são sempre "há tantos dias", para os dados
 * parecerem de agora em qualquer dia. conteudos: de quais conteúdos os textos falam, na ordem ("conteudo": 0 é o primeiro). Um que não está
 * no ar dá o lugar ao seguinte.
 */
record Demonstracao(Conta conta, List<Colega> colegas, List<String> conteudos, List<DemonstracaoDaComunidade.Conversa> conversas,
		List<DemonstracaoDaComunidade.Pergunta> perguntas, List<DemonstracaoDasMensagens.Conversa> mensagens) {

	private static final String ARQUIVO = "revisores/demonstracao.json";

	/** Como os textos chamam a conta dos revisores. Os colegas têm cada um a sua chave. */
	static final String REVISOR = "REVISOR";

	/** O domínio dos colegas inventados. Ele é só deles: a conta que o usa sai e volta com a demonstração. */
	static final String DOS_COLEGAS = "@demonstracao.example";

	/** A conta dos revisores: um líder com tudo preenchido, que também é mentor. Assim um login só abre todas as telas do app. */
	record Conta(String nome, String email, Perfil perfil, Estudo estudo) {
	}

	/** Um colega fictício. chave: como os textos o chamam ("bianca"). mentor: ele responde as perguntas das aulas e não estuda (sem estudo). */
	record Colega(String chave, String nome, String email, boolean mentor, Perfil perfil, Estudo estudo) {
	}

	static Demonstracao ler() {
		JsonMapper json = JsonMapper.builder()
			// O que não está no arquivo fica falso, zero ou nulo; um nome que não existe é erro de digitação.
			.disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
			.enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
			.build();
		try (InputStream arquivo = new ClassPathResource(ARQUIVO).getInputStream()) {
			return json.readValue(arquivo, Demonstracao.class);
		}
		catch (IOException e) {
			throw new UncheckedIOException("Não deu para ler " + ARQUIVO, e);
		}
	}

}
