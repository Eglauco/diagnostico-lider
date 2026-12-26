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
 * O que as contas de demonstração têm, em resources/revisores/demonstracao.json: as três contas dos revisores, os colegas (pessoas
 * inventadas, com um e-mail do domínio reservado ".example"), as conversas, as perguntas e as mensagens. As datas são sempre "há tantos
 * dias", para os dados parecerem de agora em qualquer dia.
 */
record Demonstracao(List<Conta> contas, String especialidadeDoMentor, List<Colega> colegas, List<DemonstracaoDaComunidade.Conversa> conversas,
		List<DemonstracaoDaComunidade.Pergunta> perguntas, List<DemonstracaoDasMensagens.Conversa> mensagens) {

	private static final String ARQUIVO = "revisores/demonstracao.json";

	/** O domínio dos colegas inventados. Ele é só deles: a conta que o usa sai e volta com a demonstração. */
	static final String DOS_COLEGAS = "@demonstracao.example";

	/** Uma conta dos revisores. perfil e estudo: nulos na de quem acabou de chegar (e o estudo, no mentor). */
	record Conta(Papel papel, String titulo, String nome, String email, Perfil perfil, Estudo estudo) {
	}

	/** Um colega fictício. chave: como os textos o chamam ("bianca"). */
	record Colega(String chave, String nome, String email, Perfil perfil, Estudo estudo) {
	}

	Conta conta(Papel papel) {
		return contas.stream().filter(c -> c.papel() == papel).findFirst().orElseThrow();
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
