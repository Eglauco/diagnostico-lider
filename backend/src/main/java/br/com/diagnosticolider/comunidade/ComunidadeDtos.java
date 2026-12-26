package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;

/**
 * O que a API da comunidade (/api/portal/comunidade) troca com o portal. Os ids saem sempre como texto e as datas em
 * ISO-8601 (UTC).
 */
final class ComunidadeDtos {

	private ComunidadeDtos() {
	}

	/**
	 * Um líder como a comunidade mostra. linha: a que ele escreveu no perfil (vazia: só o nome). momento: "primeira",
	 * "lideres", "gerencia", "transicao" ou nulo. cor: a do avatar sem foto. foto: o endereço da foto de 128 px (o de
	 * 480 troca o 128), nulo sem foto. mentor: o id da página do mentor, quando o líder é um (o nome e a foto vêm do
	 * cadastro dele, e foco diz onde está o rosto); nulo para os outros. Sem empresa: desde 20/12/2026 o portal não mostra de que empresa o líder veio.
	 */
	record Membro(String codigo, String nome, String linha, String momento, String cor, String foto, String mentor, String foco) {
	}

	/** Um líder que você bloqueou (a lista de desbloquear), desde quando. */
	record Bloqueado(Membro membro, Instant desde) {
	}

	/** Bloquear (true) ou desbloquear (false) um líder. */
	record Bloquear(boolean bloqueado) {
	}

	/**
	 * lideres: quem aceitou os combinados; ativos: quem escreveu ou reagiu em 30 dias. Os dois só a partir de 5. regras, proibido e
	 * consequencias: como se conversa aqui, o que não pode e o que acontece com quem descumpre.
	 */
	record Comunidade(String chave, String titulo, String quemLe, Integer lideres, Integer ativos, List<String> regras, List<String> proibido,
			String consequencias) {
	}

	/** Uma comunidade que a equipe pode escolher. */
	record OpcaoDeComunidade(String chave, String titulo) {
	}

	/** Um cargo da trajetória: fim nulo quer dizer "até hoje"; detalhe, a equipe ou o escopo. */
	record Cargo(String cargo, Integer inicio, Integer fim, String detalhe) {
	}

	record MeuPerfil(String linha, String sobre, List<String> temas, List<Cargo> trajetoria, String momento,
			boolean mostrarCertificados) {
	}

	/**
	 * A entrada da comunidade. voce, meuPerfil e desde: nulos para a equipe, que só lê (aceitouRegras e
	 * somenteLeitura verdadeiros) e escolhe a comunidade (comunidades: vazia para o líder).
	 */
	record Inicio(Comunidade comunidade, Membro voce, boolean aceitouRegras, boolean somenteLeitura,
			List<OpcaoDeComunidade> comunidades, List<String> conteudosQueSigo, List<String> sugestoesDispensadas,
			MeuPerfil meuPerfil, Instant desde) {
	}

	/**
	 * Um post no mural. tipo: "conversa" ou "ritual" (o da própria comunidade, sem autor). reagiu: você marcou "Ajudou"
	 * (ou "Apoio", no ritual). seu: você escreveu.
	 */
	record PostResumo(String id, String tipo, Membro autor, Instant criadoEm, String texto, String conteudo, int ajudou,
			int apoio, boolean reagiu, int respostas, boolean seguindo, boolean fixado, boolean seu) {
	}

	/** Uma resposta, com as respostas a ela (só no primeiro nível; no segundo, a lista vem vazia). */
	record Resposta(String id, Membro autor, Instant criadoEm, String texto, int ajudou, boolean reagiu, boolean sua,
			List<Resposta> respostas) {
	}

	/** A conversa aberta: o resumo e a lista das respostas do primeiro nível, cada uma com as suas. */
	record Post(String id, String tipo, Membro autor, Instant criadoEm, String texto, String conteudo, int ajudou, int apoio,
			boolean reagiu, int respostas, boolean seguindo, boolean fixado, boolean seu, List<Resposta> lista) {

		static Post de(PostResumo p, List<Resposta> lista) {
			return new Post(p.id(), p.tipo(), p.autor(), p.criadoEm(), p.texto(), p.conteudo(), p.ajudou(), p.apoio(), p.reagiu(),
					p.respostas(), p.seguindo(), p.fixado(), p.seu(), lista);
		}

	}

	/** Uma página do mural. emAlta: só na primeira página do mural inteiro. cursor: o "antes" da próxima (nulo: acabou). */
	record Mural(List<PostResumo> posts, List<PostResumo> emAlta, String cursor) {
	}

	record NovoPost(String texto, String conteudo) {
	}

	/** naResposta: o id da resposta em que você respondeu (nulo: na conversa). */
	record NovaResposta(String texto, String naResposta) {
	}

	/** alvo: "post" ou "resposta". */
	record Reacao(String alvo, String id, boolean ligado) {
	}

	record ReacaoFeita(int total, boolean reagiu) {
	}

	record Seguir(boolean seguindo) {
	}

	record ConteudosQueSigo(List<String> conteudosQueSigo) {
	}

	record Dispensar(boolean dispensada) {
	}

	record SugestoesDispensadas(List<String> sugestoesDispensadas) {
	}

	/**
	 * A página de um conteúdo na comunidade. perguntaParaComecar: a do editor do conteúdo (nula: nenhuma). lideres:
	 * quantos desta comunidade estão fazendo o conteúdo (só a partir de 5). rostos: até 3 que escreveram sobre ele, os
	 * mais recentes primeiro.
	 */
	record SobreOConteudo(String perguntaParaComecar, Integer lideres, List<Membro> rostos, int conversas, int semResposta) {
	}

	record Certificado(String conteudo, String nome, Instant emitidoEm) {
	}

	record RespostaNoPerfil(PostResumo post, Resposta resposta) {
	}

	/**
	 * O perfil de um líder. certificados: nulo quando ele não mostra (você sempre vê os seus).
	 */
	record PerfilDoLider(Membro membro, Instant desde, String sobre, List<String> temas, List<Cargo> trajetoria,
			List<Certificado> certificados, List<PostResumo> conversas, List<RespostaNoPerfil> respostas) {
	}

	/** O que você salva no seu perfil. mostrarCertificados nulo: fica como estava. */
	record PerfilPedido(String linha, String sobre, List<String> temas, List<Cargo> trajetoria, String momento,
			Boolean mostrarCertificados) {
	}

	/** Uma conversa achada: o trecho do texto onde as palavras aparecem e a resposta em que apareceram (nula: no post). */
	record ConversaAchada(PostResumo post, String trecho, String respostaId) {
	}

	record Totais(int lideres, int conversas) {
	}

	record ResultadoDaBusca(List<Membro> lideres, List<ConversaAchada> conversas, Totais totais) {
	}

}
