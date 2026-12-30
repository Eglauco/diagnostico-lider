package br.com.diagnosticolider.suporte;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import br.com.diagnosticolider.planos.ResumoDoPlano;

/** O que o Suporte manda e recebe pela API. Os primeiros são do líder (o site e o app); os da mesa, do painel. */
final class SuporteDtos {

	private SuporteDtos() {
	}

	// ------------------------------------------------------------------ do líder

	/** A tela do Suporte. atual: o atendimento aberto, ou o que acabou e ainda tem o que ler. registro: o que fica guardado da conversa. */
	record Inicio(boolean ligado, String aviso, Funcionamento funcionamento, List<DaEquipe> equipe, String atendendo, String media,
			List<Assunto> assuntos, Estado atual, List<Resumo> ultimos, int total, String registro) {
	}

	/** Só o que a barra que acompanha o líder precisa. */
	record Agora(Estado atual) {
	}

	/** titulo: "Atendendo agora"; frase: "Hoje, até as 18h." */
	record Funcionamento(boolean aberto, String titulo, String frase, Instant volta, Instant fecha, List<HorarioDoSuporte.Linha> semana) {
	}

	/** Alguém da equipe como o líder vê. foto: nula sem foto. */
	record DaEquipe(String nome, String foto) {
	}

	record Assunto(long id, String nome, String icone, List<Dica> dicas) {
	}

	/** link: um caminho do portal (nulo: a resposta basta). */
	record Dica(String pergunta, String resposta, String link, String linkTexto) {
	}

	/**
	 * Um atendimento como o líder vê. situacao: "fila", "conversa" ou "encerrado". fim: "resolvido", "nao-resolvido", "inatividade" ou
	 * "desistencia". reabreAte: até quando dá para continuar a conversa (nulo: não dá). barra: a frase que acompanha o líder pelo portal
	 * (nula: nada para acompanhar).
	 */
	record Estado(long id, String protocolo, String situacao, boolean recado, String assunto, Contexto contexto, Fila fila, DaEquipe atendente,
			long lidaPelaEquipe, long lidaPorMim, long ultimaSeq, long versao, int novas, Instant abertoEm, Instant encerradoEm, String fim,
			String fimPorExtenso, Instant reabreAte, boolean perguntou, Instant encerraEm, Avaliacao avaliacao, Barra barra) {
	}

	/** O que foi junto com o pedido de ajuda. onde: a tela, ou "Destrave sua carreira, aula 3: O plano" quando há uma aula. */
	record Contexto(String onde, String conteudo, String aula, Integer segundos, boolean app, String aparelho, String versao) {
	}

	/** posicao 0: fora do horário, sem posição para mostrar. */
	record Fila(int posicao, int naFrente, String titulo, String espera, boolean demorou, String media, String atendendo) {
	}

	/** tom: "fila", "conversa" ou "chama" (há algo para ler). */
	record Barra(String texto, String tom) {
	}

	/** pode: o prazo ainda não passou e alguém atendeu. */
	record Avaliacao(boolean pode, Integer nota, String resolveu, String comentario) {

		boolean faltouResolver() {
			return resolveu != null && !"sim".equals(resolveu);
		}

	}

	/** de: "eu", "equipe" ou "sistema". tipo: "texto", "imagem" ou "aviso". chave: a que o aparelho deu a esta mensagem. */
	record Mensagem(long seq, String chave, String de, String nome, String foto, String tipo, String texto, Imagem imagem, String aviso, Instant em) {
	}

	/** url nula: a imagem já foi apagada (o prazo de guarda acabou). */
	record Imagem(String url, int largura, int altura) {
	}

	/** O atendimento e as mensagens depois da última que o aparelho já tem. Tudo o que grava devolve isto. */
	record Conversa(Estado estado, List<Mensagem> mensagens) {
	}

	/** Um atendimento na lista do líder. comeco: a primeira coisa que ele escreveu. ultima: quando alguém falou pela última vez. */
	record Resumo(long id, String protocolo, String situacao, String assunto, String comeco, Instant abertoEm, Instant ultima, Instant encerradoEm,
			String fim, String fimPorExtenso, Integer nota, boolean podeReabrir, int novas) {
	}

	record Lista(List<Resumo> atendimentos, boolean temMais) {
	}

	/** imagem: o primeiro envio é uma imagem, que vem logo depois (aí o texto pode faltar). */
	record Abrir(String chave, Long assunto, String texto, Boolean imagem, ContextoDoPedido contexto) {
	}

	record ContextoDoPedido(String onde, String conteudo, String aula, Integer segundos, String aparelho, String versao) {
	}

	record Escrever(String chave, String texto) {
	}

	record Ler(Long ate) {
	}

	record Responder(Boolean sim) {
	}

	record Encerrar(Boolean resolveu) {
	}

	/** resolveu: "sim", "em-parte" ou "nao". O que vier nulo fica como estava. */
	record Avaliar(Integer nota, String resolveu, String comentario) {
	}

	// ------------------------------------------------------------------ da mesa

	/** O número do Suporte no menu do painel. fila: quem espera; novas: o que escreveram nas minhas conversas e eu não vi. */
	record AgoraNaMesa(boolean atendo, String situacao, int fila, int novas) {
	}

	/**
	 * A mesa de quem atende. atendo: tenho o cadastro de quem atende. atencao: as avaliações baixas que ninguém olhou ainda. ajustadoEm: a última
	 * mudança nos Ajustes (quando muda, a tela lê de novo os assuntos e as respostas prontas).
	 */
	record Mesa(Colega eu, boolean atendo, boolean ligado, Funcionamento funcionamento, List<NaMesa> fila, List<NaMesa> minhas, List<NaMesa> doTime,
			List<Colega> equipe, Hoje hoje, Prazos prazos, int atencao, Instant ajustadoEm) {
	}

	/** nome: o que o líder vê. situacao: "disponivel", "pausa" ou "fora". */
	record Colega(long id, String nome, String nomeNoPainel, String foto, String situacao, Instant desde, int conversas) {
	}

	/** Os prazos que a tela mostra, em minutos, e quantas conversas por pessoa. */
	record Prazos(int lembrarEm, int podeEncerrarEm, int encerraSozinhoEm, int porPessoa) {
	}

	/** espera e resposta: as do meio (metade esperou menos), por extenso. Nulas: ninguém foi atendido hoje. */
	record Hoje(int abertos, int encerrados, String espera, String resposta) {
	}

	/**
	 * Um atendimento numa das listas. escreveu: quem falou por último, "lider" ou "equipe". ordem: 1 é o próximo da fila (0: não está nela).
	 * naFilaDesde: desde quando espera na fila desta vez (quem voltou não carrega o tempo em que foi atendido). silencioDesde: desde quando a
	 * equipe espera o líder (nulo: a vez é da equipe). recado: escreveu com o Suporte fechado e ainda não respondeu.
	 */
	record NaMesa(long id, String protocolo, String nome, String foto, String assunto, String situacao, int ordem, boolean recado, boolean voltou,
			boolean teste, String origem, String resumo, String escreveu, Instant esperandoDesde, Instant naFilaDesde, Instant silencioDesde, int novas, Colega atendente,
			Colega preferido, boolean naTela, Instant encerraEm, boolean perguntou, long versao) {
	}

	/** O atendimento aberto na mesa, com as mensagens depois da última que a tela já tem. meu: sou eu quem atende. */
	record NaMinhaMesa(NaMesa resumo, boolean meu, Detalhes detalhes, List<DaMesa> mensagens, List<Nota> notas, AvaliacaoNaMesa avaliacao) {
	}

	/**
	 * encerradoPor: "líder", "Ana" ou "sistema". atendido: alguém esteve com o líder desde a última vez que isto abriu (sem isso, não há o que
	 * avaliar). apagadoEm: quando os textos saíram, porque a pessoa excluiu a conta (nulo: estão aqui).
	 */
	record Detalhes(Instant abertoEm, Instant assumidoEm, Instant encerradoEm, String encerradoPor, String fim, String fimPorExtenso, String espera,
			String resposta, String conversa, int reaberturas, Contexto contexto, long lidaPeloLider, long lidaPelaEquipe, long ultimaSeq,
			boolean atendido, Instant apagadoEm) {
	}

	/** Uma mensagem para a equipe. de: "lider", "equipe" ou "sistema"; usuario: quem da equipe escreveu. */
	record DaMesa(long seq, String chave, String de, Long usuario, String nome, String tipo, String texto, Imagem imagem, String aviso, Instant em) {
	}

	record Nota(long id, String nome, boolean minha, String texto, Instant em) {
	}

	record AvaliacaoNaMesa(Integer nota, String resolveu, String comentario, Instant em, boolean pedeAtencao, Instant vistaEm, String vistaPor) {
	}

	record Situar(String situacao) {
	}

	/** tomar: no lugar de quem está com a conversa. */
	record Assumir(Boolean tomar) {
	}

	record Transferir(Long para, String nota) {
	}

	/** lidaAte: a última mensagem que estava na tela. O que o líder escreveu depois dela continua sem ler, e ele continua esperando. */
	record EscreverNaMesa(String chave, String texto, Long lidaAte) {
	}

	/** como: "resolvido", "nao-resolvido" ou "inatividade". texto: uma última mensagem (nulo: nenhuma). lidaAte: como no EscreverNaMesa. */
	record EncerrarNaMesa(String como, String texto, String chave, Long lidaAte) {
	}

	/** chave: a que a tela deu a esta nota; a mesma, mandada de novo, não grava duas vezes. */
	record Anotar(String texto, String chave) {
	}

	record MudarAssunto(Long assunto) {
	}

	// ------------------------------------------------------------------ quem é o líder

	/**
	 * A ficha ao lado da conversa: só o que ajuda a resolver.
	 *
	 * @param conta nula: a pessoa excluiu a conta
	 * @param mensagens as Mensagens estão ligadas
	 * @param plano nulo: não há o que dizer de plano (os exclusivos estão desligados, e ela nunca assinou)
	 */
	record Lider(Long conta, String nome, String foto, String email, String whatsapp, boolean mentor, boolean equipe, Instant contaDesde,
			Instant ultimoAcesso, List<Aprendendo> aprendendo, int certificados, int creditos, List<PedidoDaLoja> pedidos, boolean mensagens,
			List<NoHistorico> anteriores, int total, ResumoDoPlano.DaConta plano) {
	}

	/** aula: onde parou (nula: num conteúdo ainda sem aulas). parte: de 0 a 100. */
	record Aprendendo(String nome, String aula, int numero, int aulas, int parte, boolean concluido, Instant quando) {
	}

	record PedidoDaLoja(String numero, String item, String situacao, Instant quando) {
	}

	// ------------------------------------------------------------------ o histórico e o registro

	record NoHistorico(long id, String protocolo, String nome, String assunto, String situacao, String fim, String fimPorExtenso, String atendente,
			Instant abertoEm, Instant encerradoEm, Integer nota, String resolveu, boolean recado, boolean teste, String origem, String espera, String resposta,
			String conversa, int reaberturas) {
	}

	record Historico(List<NoHistorico> atendimentos, int total, int pagina, int paginas) {
	}

	/** Uma linha do registro, em português. mensagem: o número dela na conversa. marca: o começo da impressão digital da linha. */
	record LinhaDoRegistro(int seq, Instant quando, String quem, String oQue, String detalhe, Long mensagem, String marca) {
	}

	/**
	 * O registro de um atendimento, já conferido. integro: a corrente, os textos, as imagens e a cópia guardada fora do banco batem. completo:
	 * deu para ver tudo (falso: a S3 não respondeu, e as imagens e a cópia ficaram de fora desta conferência).
	 */
	record Registro(List<LinhaDoRegistro> linhas, boolean integro, boolean completo, String conferencia, Instant conferidoEm) {
	}

	/** O que é do Suporte inteiro (a presença da equipe, o horário, os ajustes), do mais novo para o mais antigo. */
	record RegistroGeral(List<LinhaDoRegistro> linhas, boolean temMais) {
	}

	/** integro e completo: como no Registro. */
	record Conferido(boolean integro, boolean completo, String conferencia, Instant conferidoEm) {
	}

	// ------------------------------------------------------------------ os números

	/** antes: o período do mesmo tamanho logo antes deste, para comparar. Os testes da equipe ficam de fora de tudo. */
	record Numeros(LocalDate de, LocalDate ate, Placar agora, Placar antes, Avaliacoes avaliacoes, List<NoDia> dias, List<NaHora> horas,
			List<PorAssunto> assuntos, List<PorPessoa> equipe) {
	}

	/**
	 * espera: até alguém assumir; resposta: até a primeira resposta; as duas só no horário de atendimento, sem os recados. contaCerta: de cada
	 * 100 pessoas que viram um tempo na tela, quantas foram atendidas dentro dele (nula: poucas para dizer).
	 */
	record Placar(int abertos, int recados, int peloApp, int encerrados, int resolvidos, int naoResolvidos, int semResposta, int desistencias,
			int reabertos, Tempos espera, Tempos resposta, Tempos conversa, Integer contaCerta) {
	}

	/** meio: metade levou menos. quase: 9 em cada 10 levaram menos. Em segundos e por extenso. */
	record Tempos(int meio, String meioPorExtenso, int quase, String quasePorExtenso) {
	}

	/**
	 * notas: quantas de cada, de 0 a 10. nps: só a partir de 10 respostas. poucas: menos de 50, e um número só ainda muda muito com cada uma.
	 */
	record Avaliacoes(int atendidos, int responderam, Double media, Integer nps, int promotores, int neutros, int detratores, List<Integer> notas,
			boolean poucas, int sim, int emParte, int nao) {
	}

	record NoDia(LocalDate dia, int abertos, int encerrados) {
	}

	/** dia: 1 (segunda) a 7. fora: destes pedidos, os que chegaram com o Suporte fechado. aberto: a equipe atende nesta hora, pela tabela de hoje. */
	record NaHora(int dia, int hora, int abertos, int fora, boolean aberto) {
	}

	/** conversas: as que terminaram, sem as de quem saiu da fila antes de alguém assumir. */
	record PorAssunto(String nome, int abertos, int conversas, int resolvidos) {
	}

	/** Em ordem de nome: não é um ranking. media: só a partir de 30 notas da pessoa. */
	record PorPessoa(long id, String nome, String foto, int atendidos, Tempos resposta, Tempos conversa, int notas, Double media) {
	}

	// ------------------------------------------------------------------ os ajustes

	/**
	 * excecao: "aberto" ou "fechado", quando alguém mudou só o horário de hoje e isso ainda vale (nulo: vale a tabela). ficandoFecha: quando
	 * fecharia se alguém ficasse mais uma hora agora, já com o que a tabela diz depois dela (nulo: não fecha).
	 */
	record Ajustes(Geral geral, List<Dia> semana, List<DiaDiferente> dias, List<AssuntoNoPainel> assuntos, List<Pronta> prontas,
			Funcionamento funcionamento, String excecao, Instant ficandoFecha, Instant alteradoEm, String alteradoPor) {
	}

	/** Ao salvar, o que vier nulo fica como está. apagaAntes: a pessoa leu que um prazo de guarda menor apaga o que já passou dele. */
	record Geral(Boolean ligado, String aviso, Boolean fechaNosFeriados, Integer lembrarEm, Integer podeEncerrarEm, Integer encerraSozinhoEm,
			Integer porPessoa, Boolean emailAoLider, Boolean emailAEquipe, Integer guardaDaConversa, Integer guardaDasImagens, Boolean apagaAntes) {
	}

	/** dia: 1 (segunda) a 7 (domingo). As horas em minutos desde a meia-noite. */
	record Dia(int dia, List<Periodo> periodos) {
	}

	record Periodo(Integer abre, Integer fecha) {
	}

	/** Ao salvar, só os dias que vierem mudam. */
	record Semana(List<Dia> dias) {
	}

	/** semana: num feriado, a equipe atende no horário de sempre. Sem isso, abre nulo é um dia fechado. */
	record DiaDiferente(LocalDate dia, Integer abre, Integer fecha, String motivo, Boolean semana) {
	}

	/** acao: "fechar-hoje", "ficar" (mais uma hora) ou "normal". */
	record HorarioDeAgora(String acao) {
	}

	/**
	 * Ao salvar, id, usos e esperaOPlano não contam (a tela pode nem mandar).
	 *
	 * @param esperaOPlano é o assunto do plano pago, e os exclusivos estão desligados: ele ainda não aparece para o líder
	 */
	record AssuntoNoPainel(Long id, String nome, String icone, Boolean ativo, Integer usos, List<Dica> dicas, Boolean esperaOPlano) {
	}

	record Ordem(List<Long> ids) {
	}

	/** Uma resposta pronta. Ao salvar, só contam o atalho, o título e o texto. */
	record Pronta(Long id, String atalho, String titulo, String texto, Integer usos, Instant alteradaEm, String alteradaPor) {
	}

	/** Um usuário do painel no Suporte. ativo: ainda entra no painel. */
	record NaEquipe(long id, boolean ativo, boolean atende, String nome, String nomeNoPainel, String foto, String saudacao, String situacao) {
	}

	/** O que vier nulo fica como está. */
	record SalvarNaEquipe(Boolean atende, String nome, String saudacao) {
	}

}
