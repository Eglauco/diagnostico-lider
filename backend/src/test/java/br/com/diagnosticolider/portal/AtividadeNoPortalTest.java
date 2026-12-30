package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** O estado do Portal do Líder como o front guarda, lido para a ficha do painel. */
class AtividadeNoPortalTest {

	private final AtividadeNoPortal atividade = new AtividadeNoPortal(mock(ContaPortalRepository.class),
			mock(EstadoPortalRepository.class), JsonMapper.builder().build());

	@Test
	void leOEstadoQueOPortalGuarda() {
		var estado = atividade.ler("""
				{"lista":["conversas-dificeis"],"avaliacoes":{"conversas-dificeis":"gostei"},
				"progresso":{"visibilidade-sem-vaidade":{"aula":"a18","segundos":865.277,"duracao":1359.829,"quando":1796181176588}},
				"lembretes":[],"provas":{"conversas-dificeis:2":{"acertos":1,"total":3,"quando":1796182318277}},
				"desafios":{"conversas-dificeis":1796182318277}}
				""");

		assertThat(estado.lista()).containsExactly("conversas-dificeis");
		assertThat(estado.avaliacoes()).containsEntry("conversas-dificeis", "gostei");
		var progresso = estado.progresso().get("visibilidade-sem-vaidade");
		assertThat(progresso.aula()).isEqualTo("a18");
		assertThat(progresso.quando()).isEqualTo(1796181176588L);
		assertThat(progresso.concluido()).isNull();
		assertThat(estado.provas().get("conversas-dificeis:2").acertos()).isEqualTo(1);
		// O que ficou guardado do desafio prático (tirado do portal) não atrapalha a leitura.
	}

	@Test
	void aConclusaoVemDoConcluidoEmOuNosRegistrosDeAntesDoQuando() {
		var progresso = atividade.ler("""
				{"progresso":{
				"revendo":{"aula":"a2","segundos":12.5,"duracao":600,"quando":9000,"concluido":true,"concluidoEm":5000},
				"de-antes":{"aula":"a4","segundos":600,"duracao":600,"quando":7000,"concluido":true},
				"andando":{"aula":"a1","segundos":30,"duracao":600,"quando":8000}}}
				""").progresso();

		assertThat(progresso.get("revendo").dataDaConclusao()).isEqualTo(5000L);
		assertThat(progresso.get("revendo").quando()).isEqualTo(9000L);
		assertThat(progresso.get("de-antes").dataDaConclusao()).isEqualTo(7000L);
		assertThat(progresso.get("andando").dataDaConclusao()).isNull();
	}

	@Test
	void asAulasVistasVemDoRegistroENosDeAntesNaoExistem() {
		var progresso = atividade.ler("""
				{"progresso":{
				"novo":{"aula":"a2","segundos":12.5,"duracao":600,"quando":9000,"vistas":["a1","a3"]},
				"de-antes":{"aula":"a4","segundos":600,"duracao":600,"quando":7000}}}
				""").progresso();

		assertThat(progresso.get("novo").vistas()).containsExactly("a1", "a3");
		assertThat(progresso.get("de-antes").vistas()).isNull();
	}

	@Test
	void estadoVazioOuEstragadoEComoNaoTerFeitoNada() {
		assertThat(atividade.ler(null).progresso()).isEmpty();
		assertThat(atividade.ler(" ").lista()).isEmpty();
		assertThat(atividade.ler("{isso não é json").provas()).isEmpty();
		assertThat(atividade.ler("{\"progresso\":{\"x\":null},\"lista\":[null,\"y\"]}").progresso()).isEmpty();
		assertThat(atividade.ler("{\"lista\":[null,\"y\"]}").lista()).containsExactly("y");
	}

	@Test
	void aChaveEOEmailComoAContaGuarda() {
		assertThat(AtividadeNoPortal.chave("  Ana.Souza@Empresa.com.BR ")).isEqualTo("ana.souza@empresa.com.br");
		assertThat(AtividadeNoPortal.chave(null)).isEmpty();
	}

}
