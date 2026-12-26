package br.com.diagnosticolider.compartilhado;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Ninguém se passa pela equipe para pedir a senha de outro líder. */
class NomeDePessoaTest {

	@ParameterizedTest
	@ValueSource(strings = { "Suporte", "SUPORTE Liderança", "Ana do Suporte", "Sup0rte", "S.u.p.o.r.t.e", "Equipe Liderança", "Liderança Adulta",
			"Administradora", "Moderação", "Central de Ajuda", "Atendimento ao líder" })
	void oNomeDaEquipeESoDela(String nome) {
		assertThat(NomeDePessoa.pareceDaEquipe(nome)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "Ana Ribeiro", "João Suporto", "Maria da Ajuda Souza", "Sacha Lima", "Isaac Adminto", "Líder Adulto", "Ana", "" })
	void nomeDeGentePassa(String nome) {
		assertThat(NomeDePessoa.pareceDaEquipe(nome)).isFalse();
	}

}
