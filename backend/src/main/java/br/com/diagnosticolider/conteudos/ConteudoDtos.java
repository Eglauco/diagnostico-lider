package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import com.fasterxml.jackson.annotation.JsonAlias;

import br.com.diagnosticolider.conteudos.videos.Provedor;
import br.com.diagnosticolider.conteudos.videos.Video;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** O que o painel e o portal trocam com a API dos conteúdos. */
public final class ConteudoDtos {

	private ConteudoDtos() {
	}

	/** Uma imagem guardada em tamanhos diferentes (largura → endereço), com o ponto de foco (0 a 100). */
	public record Imagem(Map<Integer, String> urls, int largura, int altura, int focoX, int focoY) {
	}

	// ------------------------------------------------------------------ painel: leitura

	/** A categoria de um conteúdo no painel: o id e o nome de um item ("Trilha"). */
	public record CategoriaDoConteudo(Long id, String nome) {

		static CategoriaDoConteudo de(Categoria c) {
			return new CategoriaDoConteudo(c.getId(), c.getNome());
		}
	}

	/**
	 * capa: a imagem do cartão. imagensQueFaltam: quantos lugares ainda não têm a sua (a tela corta a do cartão neles). exclusivo: só quem tem o
	 * plano pago assiste. trailer: tem um, e é ele que mostra o conteúdo a quem ainda não assina.
	 */
	public record ConteudoResumo(Long id, String slug, CategoriaDoConteudo categoria, String nome, Conteudo.Estado estado, LocalDate estreia, Imagem capa,
			int imagensQueFaltam, int modulos, int aulas, int aulasSemVideo, List<String> mentores, Instant atualizadoEm, String atualizadoPor, boolean exclusivo,
			boolean trailer) {
	}

	public record ConteudoCurto(Long id, String nome, CategoriaDoConteudo categoria, Conteudo.Estado estado, Imagem capa) {
	}

	/**
	 * Um mentor no painel: o perfil da página dele no portal (especialidade, bio completa, frase e os
	 * links já completos), a foto, a capa larga do topo (nula: o portal monta uma com a foto) e em
	 * quantos conteúdos ele ensina.
	 */
	public record MentorResumo(Long id, String nome, String miniBio, String especialidade, String bio, String frase, String linkedin,
			String instagram, String site, Imagem foto, Imagem capa, long conteudos, AcessoNoCadastro.Acesso acesso) {

		static MentorResumo de(Mentor m, ArquivosDoCatalogo arquivos, long conteudos, AcessoNoCadastro.Acesso acesso) {
			return new MentorResumo(m.getId(), m.getNome(), m.getMiniBio(), m.getEspecialidade(), m.getBio(), m.getFrase(), m.getLinkedin(),
					m.getInstagram(), m.getSite(), arquivos.foto(m), arquivos.capa(m), conteudos, acesso);
		}
	}

	/**
	 * Um tema no painel: dimensao é o código da dimensão do diagnóstico (ou nulo); conteúdos, quantos o
	 * usam (publicados, quantos o portal mostra); naHome, se a fileira dele está na home.
	 */
	public record TemaResumo(Long id, String nome, String nomeNaHome, String dimensao, long conteudos, long publicados, boolean naHome) {
	}

	/**
	 * Uma categoria no painel, na ordem dele: conteúdos, quantos estão nela (publicados, quantos o portal
	 * mostra); naHome, se a fileira dela está na home.
	 */
	public record CategoriaResumo(Long id, String slug, String nome, String plural, String descricao, int pontos, boolean noMenu, long conteudos,
			long publicados, boolean naHome) {
	}

	/** Uma dimensão do diagnóstico para ligar aos temas (o nome e a descrição da versão mais nova do questionário). */
	public record DimensaoDoTema(String codigo, String nome, String descricao) {
	}

	/** Os temas na ordem do painel (pela dimensão, depois pelo nome) e as dimensões que dá para escolher. */
	public record TemasDto(List<TemaResumo> temas, List<DimensaoDoTema> dimensoes) {
	}

	public record AlternativaDto(Long id, String texto, boolean correta) {
	}

	public record PerguntaDto(Long id, String enunciado, String explicacao, List<AlternativaDto> alternativas) {
	}

	public record MaterialDto(Long id, String nome, String tipo, int bytes, String url) {
	}

	/** video: o link dele na Panda Video (ou no Vimeo, o que já estava lá). miniatura: a chave da imagem na S3; miniaturaUrl, o endereço. */
	public record AulaDto(Long id, String nome, String resumo, String video, int segundos, String miniatura, String miniaturaUrl,
			List<MaterialDto> materiais) {
	}

	public record ModuloDto(Long id, String nome, List<AulaDto> aulas, List<PerguntaDto> perguntas) {
	}

	/** Um clipe (o vídeo curto em pé da tela Clipes do app): o link, o que o player precisa para a prévia, a duração, a frase e a imagem na S3. */
	public record ClipeDto(Long id, String video, VideoDoPortal player, int segundos, String frase, String miniaturaUrl) {
	}

	/**
	 * imagens: a de cada lugar que já tem a sua, pelo código dele ({@link LugarDaImagem}). pendencias: o que falta para publicar (vazio: pode
	 * publicar). perguntaParaComecar: a que abre as conversas sobre o
	 * conteúdo na comunidade (nula: nenhuma).
	 */
	public record ConteudoDetalhe(Long id, String slug, CategoriaDoConteudo categoria, String nome, String resumo, Conteudo.Estado estado, LocalDate estreia,
			Instant publicadoEm, int ano, int nivel, List<String> temas, List<String> clima, List<String> faixas, List<String> premios,
			Conteudo.Selo selo, boolean original, int popularidade, Map<String, Imagem> imagens, String trailer,
			String perguntaParaComecar, List<MentorResumo> mentores, List<ModuloDto> modulos, List<ClipeDto> clipes, List<String> pendencias,
			Instant atualizadoEm, String atualizadoPor, boolean exclusivo) {
	}

	/**
	 * O que a Panda Video diz do vídeo de um link colado: o link como ele fica guardado, o título e a duração. miniatura: a chave da imagem
	 * dele, já copiada para a S3 (nula se não deu); miniaturaUrl: o endereço dela, para a prévia no painel.
	 */
	public record InfoDoVideo(String link, String titulo, int segundos, String miniatura, String miniaturaUrl) {
	}

	/** fundo: a imagem da faixa na home (nulo: a faixa usa o fundo desenhado da marca). */
	public record ColecaoDto(Long id, String slug, String nome, String nomeDeCima, String nomeDeBaixo, String descricao, boolean publicada,
			List<ConteudoCurto> conteudos, Imagem fundo) {
	}

	/** personalizadas: as fileiras FILEIRA:{id} da lista, na mesma ordem. */
	public record VitrineDto(ConteudoCurto destaque, String frase, List<String> fileiras, List<FileiraDto> personalizadas) {
	}

	/** Uma fileira personalizada: o nome (com {nome}, cada líder vê o próprio), a frase, o estilo e os conteúdos. */
	public record FileiraDto(Long id, String nome, String frase, boolean numerada, List<ConteudoCurto> conteudos) {
	}

	public record Importados(int conteudos, int mentores, int colecoes, int ignorados) {
	}

	// ------------------------------------------------------------------ painel: pedidos

	public record NovoConteudo(@NotNull(message = "Escolha a categoria.") Long categoria,
			@NotBlank(message = "Dê um nome ao conteúdo.") @Size(max = 120, message = "Use até 120 caracteres no nome.") String nome) {
	}

	/**
	 * perguntaParaComecar: opcional; o serviço tira os espaços das pontas, a vazia vira nula e passa de 300 caracteres é
	 * 422 no campo.
	 */
	public record DadosDoConteudo(@NotBlank(message = "Dê um nome ao conteúdo.") @Size(max = 120, message = "Use até 120 caracteres no nome.") String nome,
			@NotNull(message = "Escolha a categoria.") Long categoria,
			@NotBlank(message = "Escolha o endereço do conteúdo.") @Size(max = 80, message = "Use até 80 caracteres no endereço.")
			@Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*", message = "Use só letras minúsculas sem acento, números e hífen.") String slug,
			@Size(max = 600, message = "Use até 600 caracteres no resumo.") String resumo,
			@Min(value = 2000, message = "Confira o ano.") @Max(value = 2100, message = "Confira o ano.") int ano,
			@Min(value = 1, message = "Escolha o nível.") @Max(value = 3, message = "Escolha o nível.") int nivel,
			@Size(max = 6, message = "Use até 6 temas.") List<@Size(max = 40) String> temas,
			@Size(max = 4, message = "Use até 4 palavras de clima.") List<@Size(max = 30) String> clima,
			List<@Pattern(regexp = "TRAVADA|PLATO|ASCENSAO") String> faixas,
			@Size(max = 2, message = "Use até 2 prêmios.") List<@Size(max = 40) String> premios, Conteudo.Selo selo, boolean original,
			@Min(0) @Max(100) int popularidade,
			@Size(max = 4, message = "Escolha até 4 mentores.") List<Long> mentores, String trailer, String perguntaParaComecar) {

		DadosDoConteudo comTrailer(String link) {
			return new DadosDoConteudo(nome, categoria, slug, resumo, ano, nivel, temas, clima, faixas, premios, selo, original, popularidade, mentores,
					link, perguntaParaComecar);
		}

	}

	public record AlternativaPedido(Long id,
			@NotBlank(message = "Escreva a alternativa.") @Size(max = 240, message = "Use até 240 caracteres na alternativa.") String texto,
			boolean correta) {
	}

	public record PerguntaPedido(Long id,
			@NotBlank(message = "Escreva a pergunta.") @Size(max = 400, message = "Use até 400 caracteres na pergunta.") String enunciado,
			@Size(max = 600, message = "Use até 600 caracteres na explicação.") String explicacao,
			@Size(min = 2, max = 5, message = "Cada pergunta tem de 2 a 5 alternativas.") List<@Valid AlternativaPedido> alternativas) {
	}

	public record AulaPedido(Long id,
			@NotBlank(message = "Dê um nome à aula.") @Size(max = 120, message = "Use até 120 caracteres no nome da aula.") String nome,
			@Size(max = 400, message = "Use até 400 caracteres no resumo da aula.") String resumo, @JsonAlias("vimeo") String video,
			@Min(value = 0, message = "Confira a duração.") int segundos, @Size(max = 16) String miniatura) {

		AulaPedido comVideo(String link) {
			return new AulaPedido(id, nome, resumo, link, segundos, miniatura);
		}

	}

	public record ModuloPedido(Long id,
			@NotBlank(message = "Dê um nome ao módulo.") @Size(max = 120, message = "Use até 120 caracteres no nome do módulo.") String nome,
			@NotNull List<@Valid AulaPedido> aulas, List<@Valid PerguntaPedido> perguntas) {
	}

	public record EstruturaPedido(@NotNull List<@Valid ModuloPedido> modulos) {

		/** A mesma estrutura, com o link de cada aula que esta conta der. */
		EstruturaPedido comVideos(Function<AulaPedido, String> link) {
			return new EstruturaPedido(modulos.stream()
				.map(m -> new ModuloPedido(m.id(), m.nome(), m.aulas().stream().map(a -> a.comVideo(link.apply(a))).toList(), m.perguntas()))
				.toList());
		}

	}

	/** Quem pode assistir: todos, ou só quem tem o plano pago. */
	public record AcessoPedido(@NotNull(message = "Escolha quem pode assistir.") Boolean exclusivo) {
	}

	/** O mesmo para vários de uma vez (o painel dos planos). */
	public record AcessoDeVarios(@NotNull(message = "Escolha os conteúdos.") List<Long> ids,
			@NotNull(message = "Escolha quem pode assistir.") Boolean exclusivo) {
	}

	public record PublicacaoPedido(@NotNull(message = "Escolha como o conteúdo fica.") Conteudo.Estado estado, LocalDate estreia) {
	}

	public record FocoPedido(@Min(0) @Max(100) int x, @Min(0) @Max(100) int y) {
	}

	/** Um clipe novo: o link do vídeo e a frase (opcional). */
	public record NovoClipe(@NotBlank(message = "Cole o link do vídeo na Panda Video.") String video, String frase) {
	}

	public record FraseDoClipe(String frase) {
	}

	/** A ordem dos clipes: os ids de todos. */
	public record OrdemDosClipes(@NotNull List<@NotNull Long> ids) {
	}

	public record MaterialPedido(@NotBlank(message = "Dê um nome ao material.") @Size(max = 120, message = "Use até 120 caracteres.") String nome) {
	}

	/** Os links podem vir sem o https:// (e o Instagram, só com o @): o painel devolve como ficaram. */
	public record MentorPedido(@NotBlank(message = "Escreva o nome.") @Size(max = 120, message = "Use até 120 caracteres no nome.") String nome,
			@Size(max = 400, message = "Use até 400 caracteres na mini bio.") String miniBio,
			@Size(max = 80, message = "Use até 80 caracteres na especialidade.") String especialidade,
			@Size(max = 2000, message = "Use até 2.000 caracteres na bio completa.") String bio,
			@Size(max = 200, message = "Use até 200 caracteres na frase em destaque.") String frase,
			@Size(max = 300, message = "Use até 300 caracteres no link do LinkedIn.") String linkedin,
			@Size(max = 300, message = "Use até 300 caracteres no Instagram.") String instagram,
			@Size(max = 300, message = "Use até 300 caracteres no endereço do site.") String site, AcessoNoCadastro.Pedido acesso) {
	}

	public record SituacaoDoAcesso(@NotNull(message = "Diga se o acesso fica ativo.") Boolean ativo) {
	}

	/** A ordem da página Mentores no portal: os ids, do primeiro ao último. */
	public record OrdemDosMentores(@NotNull(message = "Envie a ordem dos mentores.") @Size(max = 500) List<Long> ids) {
	}

	public record TemaPedido(@NotBlank(message = "Escreva o nome do tema.") @Size(max = 40, message = "Use até 40 caracteres no nome.") String nome,
			@Size(max = 80, message = "Use até 80 caracteres no título da fileira.") String nomeNaHome,
			@Size(max = 30) String dimensao) {
	}

	/** O plural é o nome do grupo (menu, página e fileira); a descrição vai no topo da página da categoria. */
	public record CategoriaPedido(@NotBlank(message = "Escreva o nome de um conteúdo da categoria.") @Size(max = 40, message = "Use até 40 caracteres no nome.") String nome,
			@NotBlank(message = "Escreva o nome no plural.") @Size(max = 40, message = "Use até 40 caracteres no plural.") String plural,
			@Size(max = 240, message = "Use até 240 caracteres na descrição.") String descricao,
			@Min(value = 0, message = "Use de 0 a 1.000 pontos.") @Max(value = 1000, message = "Use de 0 a 1.000 pontos.") int pontos, boolean noMenu) {
	}

	/** A ordem das categorias (menu e páginas do portal): os ids, da primeira à última. */
	public record OrdemDasCategorias(@NotNull(message = "Envie a ordem das categorias.") @Size(max = 100) List<Long> ids) {
	}

	public record ColecaoPedido(@NotBlank(message = "Dê um nome à coleção.") @Size(max = 80, message = "Use até 80 caracteres.") String nome,
			@Size(max = 40, message = "Use até 40 caracteres.") String nomeDeCima, @Size(max = 40, message = "Use até 40 caracteres.") String nomeDeBaixo,
			@Size(max = 400, message = "Use até 400 caracteres na descrição.") String descricao, boolean publicada,
			@Size(max = 30, message = "Use até 30 conteúdos numa coleção.") List<Long> conteudos) {
	}

	/**
	 * A home inteira: as fileiras personalizadas vão junto e se ligam à lista pelo FILEIRA:{chave} (a
	 * chave é o id, ou uma provisória como "nova-1" para a que ainda não foi salva).
	 */
	public record VitrinePedido(Long destaque, @Size(max = 200, message = "Use até 200 caracteres na frase.") String frase,
			@NotNull @Size(max = 20, message = "Use até 20 fileiras.") List<@Size(max = 100) String> fileiras,
			@Size(max = 20, message = "Use até 20 fileiras.") List<@Valid FileiraPedido> personalizadas) {
	}

	public record FileiraPedido(@NotNull @Pattern(regexp = "[a-z0-9-]{1,40}", message = "Uma das fileiras não existe mais. Recarregue a página.") String chave,
			@NotBlank(message = "Dê um nome a cada fileira personalizada.") @Size(max = 80, message = "Use até 80 caracteres no nome da fileira.") String nome,
			@Size(max = 160, message = "Use até 160 caracteres na frase da fileira.") String frase, boolean numerada,
			@NotNull @Size(max = 30, message = "Use até 30 conteúdos numa fileira.") List<@NotNull Long> conteudos) {
	}

	// ------------------------------------------------------------------ o catálogo de exemplo (o painel envia)

	public record ExemploAula(String nome, String resumo, int minutos) {
	}

	public record ExemploModulo(String nome, List<ExemploAula> aulas) {
	}

	public record ExemploConteudo(String id, String categoria, String nome, String resumo, int ano, int nivel,
			List<String> temas, List<String> clima, List<String> mentores, List<String> faixas, int popularidade, Integer minutos,
			List<ExemploModulo> modulos, String selo, Boolean original, List<String> premios) {
	}

	public record ExemploColecao(String id, String nome, String nomeDeCima, String nomeDeBaixo, String descricao, List<String> itens) {
	}

	public record ImportacaoPedido(@NotNull List<ExemploConteudo> conteudos, List<ExemploColecao> colecoes) {
	}

	// ------------------------------------------------------------------ portal (o formato do front)

	/**
	 * Um vídeo para o player do portal e do app: quem o toca ("panda" ou "vimeo"), o código dele lá e a chave que o player pede junto (na Panda
	 * Video, a biblioteca). vimeo e hash só vêm nos vídeos que ainda estão no Vimeo: são os nomes que o app até a 1.3.0 lê.
	 */
	public record VideoDoPortal(String provedor, String id, String chave, String vimeo, String hash) {

		static VideoDoPortal de(Video v) {
			boolean vimeo = v.provedor() == Provedor.VIMEO;
			return new VideoDoPortal(v.provedor().codigo(), v.ref(), v.chave(), vimeo ? v.ref() : null, vimeo ? v.chave() : null);
		}

	}

	public record MaterialDoPortal(String nome, String tipo, int bytes, String url) {
	}

	/** Sem dizer qual é a correta: quem corrige é o servidor, e o líder vê só a nota final. */
	public record AlternativaDoPortal(String id, String texto) {
	}

	/** Sem a explicação da resposta, pelo mesmo motivo: nada no portal entrega o gabarito. */
	public record PerguntaDoPortal(String id, String enunciado, List<AlternativaDoPortal> alternativas) {
	}

	/** Um material que existe, mas que esta pessoa não pode baixar: sem o endereço. */
	public record MaterialFechado(String nome, String tipo, int bytes) {
	}

	/** materiaisFechados: o nome dos materiais, para quem ainda não assiste ao conteúdo (os materiais e o vídeo não vêm). */
	public record AulaDoPortal(String id, int numero, String nome, String resumo, int minutos, int segundos, VideoDoPortal video,
			String miniatura, List<MaterialDoPortal> materiais, List<MaterialFechado> materiaisFechados) {
	}

	/** perguntasFechadas: quantas a avaliação tem, para quem não pode fazer (as perguntas não vêm). */
	public record ModuloDoPortal(int numero, String nome, List<AulaDoPortal> aulas, List<PerguntaDoPortal> perguntas, int perguntasFechadas) {
	}

	/**
	 * Um clipe na tela Clipes do app: o vídeo em pé, a duração, a frase (vazia: o resumo do conteúdo) e a chave da
	 * imagem na S3 ("arquivo:clipe-…", nos endereços de imagens; nula: a capa do conteúdo).
	 */
	public record ClipeDoPortal(String id, VideoDoPortal video, int segundos, String frase, String miniatura) {
	}

	/**
	 * categoria: o slug da categoria (o id dela no portal). foto: a chave da imagem do cartão na S3 ("arquivo:…", nos
	 * endereços de imagens); poster, destaqueLargo e destaqueEmPe: a dos outros lugares ({@link LugarDaImagem}), nula enquanto não há uma, e a
	 * tela usa a que menos se corta ali. minutos: a duração do conteúdo inteiro
	 * (nula enquanto não há vídeo). publicadoEm: quando entrou no portal (nulo nos "em breve"), para as
	 * novidades e os avisos. exclusivo: faz parte do plano pago (falso com a chave dos exclusivos desligada). bloqueado: esta pessoa não o
	 * assiste, e só então a tela mostra a marca do plano.
	 */
	public record TituloDoPortal(String id, String categoria, String nome, String resumo, String foto, String poster, String destaqueLargo,
			String destaqueEmPe, VideoDoPortal video, int ano, int nivel,
			List<String> temas, List<String> clima, List<String> mentores, List<String> faixas, int popularidade, Integer minutos,
			List<ModuloDoPortal> modulos, String selo, boolean original, List<String> premios, String estreia,
			Instant publicadoEm, List<ClipeDoPortal> clipes, boolean exclusivo, boolean bloqueado) {
	}

	/** fundo: a chave da imagem da faixa ("arquivo:…", nos endereços de imagens) ou nulo (o fundo desenhado). */
	public record ColecaoDoPortal(String id, String nome, String nomeDeCima, String nomeDeBaixo, String descricao, List<String> itens,
			String fundo) {
	}

	/** Uma imagem enviada no painel: o endereço de cada largura, o tamanho original e o ponto de foco (0 a 100). */
	public record ImagemDoPortal(String chave, Map<Integer, String> urls, int largura, int altura, int focoX, int focoY) {
	}

	/**
	 * Quem ensina, no portal, na ordem do painel: o id liga a fileira do mentor na home (MENTOR:{id}) e a
	 * página dele; os títulos citam o mentor pelo nome. foto e capa: chaves de imagem ("arquivo:…", nos
	 * endereços de imagens) ou nulas. Os links vêm completos (https://…) ou vazios.
	 */
	public record MentorDoPortal(String id, String nome, String miniBio, String especialidade, String bio, String frase, String linkedin,
			String instagram, String site, String foto, String capa) {
	}

	/** Uma fileira personalizada no portal: o nome e a frase ({nome}: o primeiro nome de quem vê) e os títulos, na ordem. */
	public record FileiraDoPortal(String id, String nome, String frase, boolean numerada, List<String> itens) {
	}

	/**
	 * Um tema no portal: nomeNaHome é o título da fileira dele (vazio: o nome); dimensao, o código da
	 * dimensão do diagnóstico que ele trabalha (ou nulo).
	 */
	public record TemaDoPortal(String nome, String nomeNaHome, String dimensao) {
	}

	/**
	 * Uma categoria no portal, na ordem do painel: o id é o slug (o endereço da página e a fileira
	 * CATEGORIA:{slug} da home); noMenu, se entra no menu quando tem conteúdo à mostra.
	 */
	public record CategoriaDoPortal(String id, String nome, String plural, String descricao, int pontos, boolean noMenu) {
	}

	public record CatalogoDoPortal(List<TituloDoPortal> titulos, List<ColecaoDoPortal> colecoes, String destaque, String destaqueFrase,
			List<String> fileiras, List<FileiraDoPortal> personalizadas, List<ImagemDoPortal> imagens, List<MentorDoPortal> mentores,
			List<TemaDoPortal> temas, List<CategoriaDoPortal> categorias) {
	}

}
