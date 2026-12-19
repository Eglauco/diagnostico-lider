package br.com.diagnosticolider.rh;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import br.com.diagnosticolider.conteudos.ConteudoDtos.CatalogoDoPortal;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/** A aba Desenvolvimento (Portal do Gestor e painel): o uso de verdade do Portal do Líder, líder a líder. */
final class DesenvolvimentoDtos {

	private DesenvolvimentoDtos() {
	}

	/**
	 * hoje: a data de hoje em Brasília (os "dias atrás" contam a partir dela). conteúdos: os endereços
	 * (slugs) dos conteúdos das horas, na posição do índice delas. catalogo: o catálogo do portal (os
	 * mesmos títulos e imagens que o líder vê). dimensoes: o nome de cada dimensão do diagnóstico pelo
	 * código (os temas ligam os conteúdos a elas).
	 */
	record UsoDaEmpresa(LocalDate hoje, List<String> conteudos, List<UsoDoLider> lideres, CatalogoDoPortal catalogo,
			List<Dimensao> dimensoes) {
	}

	/**
	 * Um líder que respondeu o diagnóstico (o id é o da participação ao vivo). conta: nula enquanto ele
	 * não cria o acesso ao portal. horas: [dias atrás, hora em Brasília (0 a 23), segundos assistidos,
	 * 1 no celular ou 0 no computador, índice do conteúdo], dos últimos 91 dias. visitas: [dias atrás,
	 * duração em segundos], dos mesmos dias. segundosNoTotal: tudo o que assistiu, desde sempre.
	 * progresso: onde parou em cada conteúdo (o formato do portal). avaliacoes: "gostei", "amei" ou "nao"
	 * por conteúdo. indicacoes: os conteúdos que o gestor indicou, a mais recente primeiro. certificados:
	 * os conteúdos em que ganhou o certificado (concluiu e passou nas avaliações). As notas das
	 * avaliações dos módulos vêm líder a líder, na aba Avaliações ({@link AvaliacoesDoLider}).
	 */
	record UsoDoLider(Long id, Conta conta, List<int[]> horas, List<int[]> visitas, long segundosNoTotal,
			Map<String, Progresso> progresso, Map<String, String> avaliacoes, List<Indicacao> indicacoes, List<String> certificados) {
	}

	record Conta(Instant desde, Instant ultimoAcesso) {
	}

	/**
	 * O Portal do Líder de um líder, para a aba Líderes do painel (o id é o do convite, o mesmo da lista).
	 * desde: quando criou o acesso; segundos: todo o tempo assistido; concluidos: os conteúdos concluídos;
	 * certificados: os que ganhou; creditos: o saldo para usar na Loja; pedidos: os pedidos que valem.
	 */
	record PortalDoLider(Long id, Instant desde, Instant ultimoAcesso, long segundos, int concluidos, int certificados, int creditos,
			int pedidos) {
	}

	/**
	 * O histórico de um líder, para ver o uso por dia, semana, mês, semestre e ano: desde que criou o
	 * acesso ao portal, até {@value UsoDosLideres#DIAS_DO_HISTORICO} dias atrás. hoje: a data de hoje em
	 * Brasília (os "dias atrás" contam a partir dela). desde: quando criou o acesso (nulo: ainda não
	 * criou). conteudos: os endereços (slugs) dos conteúdos das horas, na posição do índice delas. horas:
	 * [dias atrás, hora em Brasília (0 a 23), segundos assistidos, 1 no celular ou 0 no computador, índice
	 * do conteúdo]. visitas: [dias atrás, hora em que começou, duração em segundos, segundos assistidos
	 * nela, 1 no celular ou 0 no computador].
	 */
	record HistoricoDoLider(LocalDate hoje, Instant desde, List<String> conteudos, List<int[]> horas, List<int[]> visitas) {
	}

	record Indicacao(String conteudo, Instant em) {
	}

	/**
	 * As avaliações dos módulos de um líder, para a aba Avaliações do painel dele no Portal do Gestor. hoje:
	 * a data de hoje em Brasília. tentativas: todas, da mais antiga para a mais nova, com o número de cada
	 * uma no módulo (1: a primeira vez). Só a nota, o tempo e o aparelho: as respostas, pergunta a
	 * pergunta, só o painel do administrador recebe ({@link AvaliacoesNoDetalhe}).
	 */
	record AvaliacoesDoLider(LocalDate hoje, List<TentativaDoLider> tentativas) {
	}

	/**
	 * Uma tentativa: o conteúdo (slug) e o número do módulo, o número da tentativa, quando começou e
	 * terminou, os acertos e o total de perguntas e o aparelho (CELULAR ou COMPUTADOR).
	 */
	record TentativaDoLider(String conteudo, int modulo, int numero, Instant iniciadaEm, Instant terminadaEm, int acertos,
			int total, String aparelho) {
	}

	/**
	 * As avaliações dos módulos de um líder no detalhe, só para o painel do administrador (o dono da
	 * plataforma): as mesmas tentativas de {@link AvaliacoesDoLider}, cada uma com as respostas, pergunta a
	 * pergunta. O Portal do Gestor e o líder veem só as notas.
	 */
	record AvaliacoesNoDetalhe(LocalDate hoje, List<TentativaNoDetalhe> tentativas) {
	}

	/** Uma tentativa como em {@link TentativaDoLider}, com as respostas na ordem das perguntas. */
	record TentativaNoDetalhe(String conteudo, int modulo, int numero, Instant iniciadaEm, Instant terminadaEm, int acertos,
			int total, String aparelho, List<RespostaNoDetalhe> respostas) {
	}

	/**
	 * Uma resposta, com a pergunta como o líder viu. pergunta: o id ("p" + id), o mesmo nas tentativas do
	 * módulo. enunciado e alternativas (na ordem do portal: A, B, C...): nulo e vazia quando a pergunta saiu
	 * do conteúdo antes de o servidor guardar o texto junto. marcada e certa: a posição nas alternativas
	 * (nula: não marcou nenhuma, a alternativa saiu da pergunta ou não se sabe mais qual era a certa).
	 * respondeu: marcou uma alternativa da pergunta. acertou: a correção daquela hora. segundos: até
	 * confirmar. explicacao: a do painel (nula se não tem).
	 */
	record RespostaNoDetalhe(String pergunta, String enunciado, List<String> alternativas, Integer marcada, Integer certa,
			boolean respondeu, boolean acertou, int segundos, String explicacao) {
	}

	record Dimensao(String codigo, String nome) {
	}

	/**
	 * Um conteúdo na equipe, para o painel do conteúdo na aba: cada líder que respondeu o diagnóstico da
	 * empresa e assistiu ao conteúdo ou fez uma avaliação dele e, só no painel do administrador, as
	 * perguntas das avaliações como os líderes viram por último, com a certa (nulas no Portal do Gestor).
	 */
	record ConteudoNaEquipe(LocalDate hoje, List<LiderNoConteudo> lideres, List<PerguntaDoConteudo> perguntas) {
	}

	/**
	 * Um líder num conteúdo: o id da participação; quando começou e a última vez que assistiu (a hora cheia;
	 * nulos se só fez avaliação); o tempo no total e em cada aula ("a" + id; a aula vazia é o tempo de antes
	 * de o portal gravar a aula), desde sempre; as tentativas, só com a nota; e, só no painel do
	 * administrador, as respostas da primeira tentativa de cada módulo (nulas no Portal do Gestor).
	 */
	record LiderNoConteudo(Long lider, Instant comecou, Instant ultimaVez, long segundos, Map<String, Long> aulas,
			List<TentativaDoLider> tentativas, List<RespostaNaPrimeira> respostas) {
	}

	/**
	 * Uma resposta da primeira tentativa de um módulo: o número do módulo, a pergunta ("p" + id), a
	 * alternativa marcada ("q" + id; nula se deixou em branco), se acertou e os segundos até confirmar.
	 */
	record RespostaNaPrimeira(int modulo, String pergunta, String marcada, boolean acertou, int segundos) {
	}

	/**
	 * Uma pergunta da avaliação de um módulo como os líderes viram por último: o número do módulo, o id
	 * ("p" + id), o enunciado, as alternativas na ordem do portal (com a certa) e a explicação (nula sem).
	 */
	record PerguntaDoConteudo(int modulo, String id, String enunciado, List<AlternativaDaPergunta> alternativas,
			String explicacao) {
	}

	/** Uma alternativa: o id ("q" + id), o texto e se é a certa. */
	record AlternativaDaPergunta(String id, String texto, boolean certa) {
	}

	/** Indicar um conteúdo (o slug) a um ou mais líderes (os ids da participação). */
	record Indicar(@NotEmpty @Size(max = 500) List<Long> lideres, @NotBlank @Size(max = 120) String conteudo) {
	}

}
