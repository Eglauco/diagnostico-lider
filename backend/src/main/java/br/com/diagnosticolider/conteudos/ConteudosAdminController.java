package br.com.diagnosticolider.conteudos;

import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.diagnosticolider.conteudos.ConteudoDtos.AcessoDeVarios;
import br.com.diagnosticolider.conteudos.ConteudoDtos.AcessoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.CategoriaResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ColecaoDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ColecaoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ConteudoDetalhe;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ConteudoResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.DadosDoConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.EstruturaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.FocoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.FraseDoClipe;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ImportacaoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.Importados;
import br.com.diagnosticolider.conteudos.ConteudoDtos.InfoDoVideo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MaterialPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.NovoClipe;
import br.com.diagnosticolider.conteudos.ConteudoDtos.NovoConteudo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.OrdemDasCategorias;
import br.com.diagnosticolider.conteudos.ConteudoDtos.OrdemDosClipes;
import br.com.diagnosticolider.conteudos.ConteudoDtos.OrdemDosMentores;
import br.com.diagnosticolider.conteudos.ConteudoDtos.SituacaoDoAcesso;
import br.com.diagnosticolider.conteudos.ConteudoDtos.PublicacaoPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemaResumo;
import br.com.diagnosticolider.conteudos.ConteudoDtos.TemasDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VitrineDto;
import br.com.diagnosticolider.conteudos.ConteudoDtos.VitrinePedido;

/** Os conteúdos do Portal do Líder no painel (/api/admin/**: só quem entrou no painel). */
@RestController
class ConteudosAdminController {

	/** O campo de cada tamanho de uma imagem: "tamanho1280". */
	private static final Pattern TAMANHO = Pattern.compile("tamanho(\\d{1,5})");

	private final ConteudoAdminService conteudos;

	private final VitrineAdminService vitrine;

	private final VideosDoCatalogo videos;

	private final TemaAdminService temas;

	private final CategoriaAdminService categorias;

	private final ClipesAdminService clipes;

	ConteudosAdminController(ConteudoAdminService conteudos, VitrineAdminService vitrine, VideosDoCatalogo videos, TemaAdminService temas,
			CategoriaAdminService categorias, ClipesAdminService clipes) {
		this.conteudos = conteudos;
		this.vitrine = vitrine;
		this.videos = videos;
		this.temas = temas;
		this.categorias = categorias;
		this.clipes = clipes;
	}

	// ------------------------------------------------------------------ conteúdos

	@GetMapping("/api/admin/conteudos")
	List<ConteudoResumo> lista() {
		return conteudos.lista();
	}

	@PostMapping("/api/admin/conteudos")
	@ResponseStatus(HttpStatus.CREATED)
	ConteudoDetalhe criar(@RequestBody @Validated NovoConteudo pedido) {
		return conteudos.criar(pedido);
	}

	@GetMapping("/api/admin/conteudos/{id}")
	ConteudoDetalhe detalhe(@PathVariable Long id) {
		return conteudos.detalhe(id);
	}

	@PutMapping("/api/admin/conteudos/{id}")
	ConteudoDetalhe atualizar(@PathVariable Long id, @RequestBody @Validated DadosDoConteudo pedido) {
		return conteudos.atualizar(id, videos.enderecoDoTrailer(pedido));
	}

	@DeleteMapping("/api/admin/conteudos/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void apagar(@PathVariable Long id) {
		conteudos.apagar(id);
	}

	@PutMapping("/api/admin/conteudos/{id}/estrutura")
	ConteudoDetalhe estrutura(@PathVariable Long id, @RequestBody @Validated EstruturaPedido pedido) {
		return conteudos.salvarEstrutura(id, videos.enderecos(pedido));
	}

	@PutMapping("/api/admin/conteudos/{id}/publicacao")
	ConteudoDetalhe publicar(@PathVariable Long id, @RequestBody @Validated PublicacaoPedido pedido) {
		return conteudos.publicar(id, pedido);
	}

	@PutMapping("/api/admin/conteudos/{id}/acesso")
	ConteudoDetalhe acesso(@PathVariable Long id, @RequestBody @Validated AcessoPedido pedido) {
		return conteudos.acesso(id, pedido.exclusivo());
	}

	/** Vários de uma vez, na tela dos planos. */
	@PutMapping("/api/admin/conteudos/acesso")
	List<ConteudoResumo> acesso(@RequestBody @Validated AcessoDeVarios pedido) {
		return conteudos.acesso(pedido.ids(), pedido.exclusivo());
	}

	/** A imagem de um lugar (cartao, poster, destaque-largo, destaque-em-pe): um JPEG em cada largura dele, no campo "tamanho" mais a largura. */
	@PutMapping(value = "/api/admin/conteudos/{id}/imagens/{lugar}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ConteudoDetalhe enviarImagem(@PathVariable Long id, @PathVariable String lugar, @RequestParam Map<String, MultipartFile> partes)
			throws IOException {
		Map<Integer, byte[]> tamanhos = new HashMap<>();
		for (Map.Entry<String, MultipartFile> parte : partes.entrySet()) {
			Matcher campo = TAMANHO.matcher(parte.getKey());
			if (campo.matches()) {
				tamanhos.put(Integer.valueOf(campo.group(1)), parte.getValue().getBytes());
			}
		}
		return conteudos.enviarImagem(id, lugar, tamanhos);
	}

	@DeleteMapping("/api/admin/conteudos/{id}/imagens/{lugar}")
	ConteudoDetalhe removerImagem(@PathVariable Long id, @PathVariable String lugar) {
		return conteudos.removerImagem(id, lugar);
	}

	@PostMapping(value = "/api/admin/conteudos/{id}/aulas/{aulaId}/materiais", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ConteudoDetalhe enviarMaterial(@PathVariable Long id, @PathVariable Long aulaId, @RequestPart("arquivo") MultipartFile arquivo) throws IOException {
		return conteudos.enviarMaterial(id, aulaId, arquivo.getOriginalFilename(), arquivo.getBytes());
	}

	@PutMapping("/api/admin/conteudos/{id}/materiais/{materialId}")
	ConteudoDetalhe renomearMaterial(@PathVariable Long id, @PathVariable Long materialId, @RequestBody @Validated MaterialPedido pedido) {
		return conteudos.renomearMaterial(id, materialId, pedido.nome());
	}

	@DeleteMapping("/api/admin/conteudos/{id}/materiais/{materialId}")
	ConteudoDetalhe apagarMaterial(@PathVariable Long id, @PathVariable Long materialId) {
		return conteudos.apagarMaterial(id, materialId);
	}

	/** Um clipe novo, pelo link: só entra vídeo em pé e com até 3 minutos. */
	@PostMapping("/api/admin/conteudos/{id}/clipes")
	ConteudoDetalhe adicionarClipe(@PathVariable Long id, @RequestBody @Validated NovoClipe pedido) {
		return clipes.adicionar(id, pedido.video(), pedido.frase());
	}

	@PutMapping("/api/admin/conteudos/{id}/clipes/{clipeId}")
	ConteudoDetalhe escreverClipe(@PathVariable Long id, @PathVariable Long clipeId, @RequestBody @Validated FraseDoClipe pedido) {
		return clipes.escrever(id, clipeId, pedido.frase());
	}

	@PutMapping("/api/admin/conteudos/{id}/clipes/ordem")
	ConteudoDetalhe ordenarClipes(@PathVariable Long id, @RequestBody @Validated OrdemDosClipes pedido) {
		return clipes.ordenar(id, pedido.ids());
	}

	@DeleteMapping("/api/admin/conteudos/{id}/clipes/{clipeId}")
	ConteudoDetalhe tirarClipe(@PathVariable Long id, @PathVariable Long clipeId) {
		return clipes.tirar(id, clipeId);
	}

	/** O título, a duração e a imagem de um vídeo da Panda Video, pelo link colado (a do trailer ninguém usa: imagem=false). */
	@GetMapping("/api/admin/videos")
	InfoDoVideo video(@RequestParam String link, @RequestParam(defaultValue = "true") boolean imagem) {
		return videos.info(link, imagem);
	}

	@PostMapping("/api/admin/conteudos/importar-exemplo")
	Importados importar(@RequestBody @Validated ImportacaoPedido pedido) {
		return vitrine.importarExemplo(pedido);
	}

	// ------------------------------------------------------------------ mentores

	@GetMapping("/api/admin/mentores")
	List<MentorResumo> mentores() {
		return vitrine.mentores();
	}

	@PostMapping("/api/admin/mentores")
	@ResponseStatus(HttpStatus.CREATED)
	MentorResumo criarMentor(@RequestBody @Validated MentorPedido pedido) {
		return vitrine.criarMentor(pedido);
	}

	@PutMapping("/api/admin/mentores/{id}")
	MentorResumo atualizarMentor(@PathVariable Long id, @RequestBody @Validated MentorPedido pedido) {
		return vitrine.atualizarMentor(id, pedido);
	}

	/** Desativa ou devolve o acesso do mentor ao portal e ao app (o e-mail e a senha vão no próprio cadastro). */
	@PutMapping("/api/admin/mentores/{id}/acesso")
	MentorResumo situacaoDoAcesso(@PathVariable Long id, @RequestBody @Validated SituacaoDoAcesso pedido) {
		return vitrine.mudarSituacaoDoAcesso(id, pedido.ativo());
	}

	@DeleteMapping("/api/admin/mentores/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void apagarMentor(@PathVariable Long id) {
		vitrine.apagarMentor(id);
	}

	/** A foto em duas larguras (240 e 640), já em JPEG, e o ponto de foco. */
	@PutMapping(value = "/api/admin/mentores/{id}/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	MentorResumo foto(@PathVariable Long id, @RequestPart("tamanho240") MultipartFile pequena, @RequestPart("tamanho640") MultipartFile grande,
			@RequestParam(defaultValue = "50") int focoX, @RequestParam(defaultValue = "50") int focoY) throws IOException {
		Map<Integer, byte[]> tamanhos = new HashMap<>();
		tamanhos.put(240, pequena.getBytes());
		tamanhos.put(640, grande.getBytes());
		return vitrine.enviarFoto(id, tamanhos, focoX, focoY);
	}

	@DeleteMapping("/api/admin/mentores/{id}/foto")
	MentorResumo removerFoto(@PathVariable Long id) {
		return vitrine.removerFoto(id);
	}

	/** A capa larga da página do mentor em três larguras (640, 1280 e 1920), já em JPEG, e o ponto de foco. */
	@PutMapping(value = "/api/admin/mentores/{id}/capa", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	MentorResumo capaDoMentor(@PathVariable Long id, @RequestPart("tamanho640") MultipartFile pequena, @RequestPart("tamanho1280") MultipartFile media,
			@RequestPart("tamanho1920") MultipartFile grande, @RequestParam(defaultValue = "50") int focoX,
			@RequestParam(defaultValue = "50") int focoY) throws IOException {
		Map<Integer, byte[]> tamanhos = new HashMap<>();
		tamanhos.put(640, pequena.getBytes());
		tamanhos.put(1280, media.getBytes());
		tamanhos.put(1920, grande.getBytes());
		return vitrine.enviarCapa(id, tamanhos, focoX, focoY);
	}

	@PutMapping("/api/admin/mentores/{id}/capa/foco")
	MentorResumo focarCapaDoMentor(@PathVariable Long id, @RequestBody @Validated FocoPedido pedido) {
		return vitrine.focarCapa(id, pedido.x(), pedido.y());
	}

	@DeleteMapping("/api/admin/mentores/{id}/capa")
	MentorResumo removerCapaDoMentor(@PathVariable Long id) {
		return vitrine.removerCapa(id);
	}

	/** A ordem da página Mentores no portal. Devolve a lista na ordem nova. */
	@PutMapping("/api/admin/mentores/ordem")
	List<MentorResumo> ordenarMentores(@RequestBody @Validated OrdemDosMentores pedido) {
		return vitrine.ordenarMentores(pedido.ids());
	}

	// ------------------------------------------------------------------ categorias

	@GetMapping("/api/admin/categorias")
	List<CategoriaResumo> categorias() {
		return categorias.lista();
	}

	@PostMapping("/api/admin/categorias")
	@ResponseStatus(HttpStatus.CREATED)
	CategoriaResumo criarCategoria(@RequestBody @Validated CategoriaPedido pedido) {
		return categorias.criar(pedido);
	}

	@PutMapping("/api/admin/categorias/{id}")
	CategoriaResumo atualizarCategoria(@PathVariable Long id, @RequestBody @Validated CategoriaPedido pedido) {
		return categorias.atualizar(id, pedido);
	}

	/** Só a categoria sem conteúdos; a fileira dela sai da home. */
	@DeleteMapping("/api/admin/categorias/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void apagarCategoria(@PathVariable Long id) {
		categorias.apagar(id);
	}

	/** A ordem do menu e das páginas do portal. Devolve a lista na ordem nova. */
	@PutMapping("/api/admin/categorias/ordem")
	List<CategoriaResumo> ordenarCategorias(@RequestBody @Validated OrdemDasCategorias pedido) {
		return categorias.ordenar(pedido.ids());
	}

	// ------------------------------------------------------------------ temas

	@GetMapping("/api/admin/temas")
	TemasDto temas() {
		return temas.lista();
	}

	@PostMapping("/api/admin/temas")
	@ResponseStatus(HttpStatus.CREATED)
	TemaResumo criarTema(@RequestBody @Validated TemaPedido pedido) {
		return temas.criar(pedido);
	}

	/** Renomear troca o nome nos conteúdos e na fileira da home. */
	@PutMapping("/api/admin/temas/{id}")
	TemaResumo atualizarTema(@PathVariable Long id, @RequestBody @Validated TemaPedido pedido) {
		return temas.atualizar(id, pedido);
	}

	/** Tira o tema dos conteúdos e a fileira dele da home. */
	@DeleteMapping("/api/admin/temas/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void apagarTema(@PathVariable Long id) {
		temas.apagar(id);
	}

	// ------------------------------------------------------------------ coleções e a home

	@GetMapping("/api/admin/colecoes")
	List<ColecaoDto> colecoes() {
		return vitrine.colecoes();
	}

	@PostMapping("/api/admin/colecoes")
	@ResponseStatus(HttpStatus.CREATED)
	ColecaoDto criarColecao(@RequestBody @Validated ColecaoPedido pedido) {
		return vitrine.criarColecao(pedido);
	}

	@PutMapping("/api/admin/colecoes/{id}")
	ColecaoDto atualizarColecao(@PathVariable Long id, @RequestBody @Validated ColecaoPedido pedido) {
		return vitrine.atualizarColecao(id, pedido);
	}

	@DeleteMapping("/api/admin/colecoes/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void apagarColecao(@PathVariable Long id) {
		vitrine.apagarColecao(id);
	}

	/** O fundo da faixa da coleção em três larguras (640, 1280 e 1920), já em JPEG, e o ponto de foco. */
	@PutMapping(value = "/api/admin/colecoes/{id}/fundo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ColecaoDto fundo(@PathVariable Long id, @RequestPart("tamanho640") MultipartFile pequeno, @RequestPart("tamanho1280") MultipartFile medio,
			@RequestPart("tamanho1920") MultipartFile grande, @RequestParam(defaultValue = "50") int focoX,
			@RequestParam(defaultValue = "50") int focoY) throws IOException {
		Map<Integer, byte[]> tamanhos = new HashMap<>();
		tamanhos.put(640, pequeno.getBytes());
		tamanhos.put(1280, medio.getBytes());
		tamanhos.put(1920, grande.getBytes());
		return vitrine.enviarFundo(id, tamanhos, focoX, focoY);
	}

	@PutMapping("/api/admin/colecoes/{id}/fundo/foco")
	ColecaoDto focarFundo(@PathVariable Long id, @RequestBody @Validated FocoPedido pedido) {
		return vitrine.focarFundo(id, pedido.x(), pedido.y());
	}

	@DeleteMapping("/api/admin/colecoes/{id}/fundo")
	ColecaoDto removerFundo(@PathVariable Long id) {
		return vitrine.removerFundo(id);
	}

	@GetMapping("/api/admin/vitrine")
	VitrineDto vitrine() {
		return vitrine.vitrineDto();
	}

	@PutMapping("/api/admin/vitrine")
	VitrineDto salvarVitrine(@RequestBody @Validated VitrinePedido pedido) {
		return vitrine.salvarVitrine(pedido);
	}

}
