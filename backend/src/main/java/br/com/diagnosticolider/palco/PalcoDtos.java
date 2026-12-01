package br.com.diagnosticolider.palco;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import br.com.diagnosticolider.apresentador.ApresentadorService;
import br.com.diagnosticolider.empresa.MarcaEmpresa;
import br.com.diagnosticolider.questionario.QuestionarioDto;

/** O que trafega no Modo Palco: o celular da plateia, o telão e o painel. */
public final class PalcoDtos {

	private PalcoDtos() {
	}

	// ================================================================== celular da plateia

	/** O palco como a plateia vê: as marcas, as perguntas (sem os pontos) e se ainda recebe respostas. */
	public record PalcoPublico(String codigo, String titulo, boolean aberto, MarcaEmpresa empresa,
			ApresentadorService.Marca apresentador, List<QuestionarioDto.PerguntaDto> perguntas) {
	}

	/**
	 * As escolhas, sem identificação. substitui: o id da resposta que este celular já deu neste
	 * palco (responder de novo troca a resposta em vez de contar duas vezes).
	 */
	public record Responder(List<Escolha> respostas, UUID substitui) {
	}

	public record Escolha(Long perguntaId, Long opcaoId) {
	}

	/**
	 * O resultado de quem respondeu. id: o celular guarda para rever o resultado e para responder de
	 * novo (por isso ele nunca vai para o telão). faixas: para desenhar a curva com as três faixas.
	 */
	public record Resultado(UUID id, int pontuacao, Faixa faixa, String primeiroPasso, List<Faixa> faixas,
			boolean aberto) {
	}

	public record Faixa(String codigo, String titulo, String resumo, int minima, int maxima) {
	}

	// ================================================================== telão

	/** O que não muda durante a palestra: carregado uma vez quando o telão abre. */
	public record Telao(String codigo, String titulo, String link, String linkVisivel, MarcaEmpresa empresa,
			ApresentadorService.Marca apresentador, List<FaixaTelao> faixas, List<PerguntaTelao> perguntas) {
	}

	/** leitura: o texto da faixa escrito para a empresa (vira a legenda da revelação). */
	public record FaixaTelao(String codigo, String titulo, String resumo, String leitura, int minima, int maxima) {
	}

	/** alerta: a frase do fecho sobre quem escolheu as respostas que mais travam (pode faltar). */
	public record PerguntaTelao(Long id, String codigo, String dimensao, String enunciado, String alerta,
			List<OpcaoTelao> opcoes) {
	}

	/** nivel: de 0 (a resposta que mais trava) a 100 (a que mais move a carreira), para a cor da barra. */
	public record OpcaoTelao(Long id, String texto, int nivel) {
	}

	/**
	 * O que o telão busca a cada poucos segundos. porFaixa: código → quantas pessoas. porOpcao: id da
	 * opção → quantas a escolheram. ultimoMinuto: quantas responderam no último minuto.
	 */
	public record AoVivo(boolean aberto, int total, Integer media, Map<String, Integer> porFaixa, List<Ponto> pontos,
			Map<Long, Integer> porOpcao, int ultimoMinuto, Instant agora) {
	}

	/** id: o começo do id da resposta, estável, para o telão saber quem é novo e espalhar os pontos. */
	public record Ponto(String id, int pontuacao, String faixa) {
	}

	// ================================================================== painel

	/** respostas, media e porFaixa: o resumo da sala até agora (media null sem respostas). */
	public record PalcoItem(Long id, String codigo, String titulo, boolean aberto, Instant criadoEm, String criadoPor,
			Instant encerradoEm, int respostas, Integer media, Map<String, Integer> porFaixa, String link,
			String linkTelao) {
	}

	public record DadosPalco(String titulo) {
	}

}
