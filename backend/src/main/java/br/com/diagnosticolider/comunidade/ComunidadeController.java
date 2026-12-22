package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Bloqueado;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Bloquear;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.ConteudosQueSigo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Dispensar;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Inicio;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Membro;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Mural;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovaResposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovoPost;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilDoLider;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilPedido;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Post;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PostResumo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Reacao;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.ReacaoFeita;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Resposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.ResultadoDaBusca;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Seguir;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.SobreOConteudo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.SugestoesDispensadas;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A Comunidade do Portal do Líder (/api/portal/comunidade). O líder lê e escreve na comunidade dele; a equipe do
 * painel só lê. O ?comunidade= das telas antigas não escolhe mais nada (a comunidade é uma só, "aberta"). Os erros
 * trazem o texto em "mensagem" (e em "detail").
 */
@RestController
@RequestMapping("/api/portal/comunidade")
class ComunidadeController {

	private final PerfisDaComunidade perfis;

	private final MuralDaComunidade mural;

	private final BuscaNaComunidade busca;

	ComunidadeController(PerfisDaComunidade perfis, MuralDaComunidade mural, BuscaNaComunidade busca) {
		this.perfis = perfis;
		this.mural = mural;
		this.busca = busca;
	}

	@GetMapping
	Inicio inicio(@RequestParam(required = false) String comunidade, PortalService.Pessoa pessoa) {
		return perfis.inicio(pessoa, comunidade);
	}

	@PostMapping("/regras")
	Inicio aceitarRegras(PortalService.Pessoa pessoa) {
		return perfis.aceitarRegras(pessoa);
	}

	@GetMapping("/mural")
	Mural mural(@RequestParam(required = false) String filtro, @RequestParam(required = false) String conteudo,
			@RequestParam(required = false) String aba, @RequestParam(required = false) String antes,
			@RequestParam(required = false) Integer limite, @RequestParam(required = false) String comunidade,
			PortalService.Pessoa pessoa) {
		return mural.mural(pessoa, comunidade, filtro, conteudo, aba, antes, limite);
	}

	@GetMapping("/posts/{id}")
	Post post(@PathVariable String id, @RequestParam(required = false) String comunidade, PortalService.Pessoa pessoa) {
		return mural.post(pessoa, comunidade, id);
	}

	@PostMapping("/posts")
	PostResumo publicar(@RequestBody NovoPost pedido, PortalService.Pessoa pessoa) {
		return mural.publicar(pessoa, pedido);
	}

	@DeleteMapping("/posts/{id}")
	ResponseEntity<Void> apagar(@PathVariable String id, PortalService.Pessoa pessoa) {
		mural.apagar(pessoa, id);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/posts/{id}/respostas")
	Resposta responder(@PathVariable String id, @RequestBody NovaResposta pedido, PortalService.Pessoa pessoa) {
		return mural.responder(pessoa, id, pedido);
	}

	@DeleteMapping("/respostas/{id}")
	ResponseEntity<Void> apagarResposta(@PathVariable String id, PortalService.Pessoa pessoa) {
		mural.apagarResposta(pessoa, id);
		return ResponseEntity.noContent().build();
	}

	@PutMapping("/reacoes")
	ReacaoFeita reagir(@RequestBody Reacao pedido, PortalService.Pessoa pessoa) {
		return mural.reagir(pessoa, pedido);
	}

	@PutMapping("/posts/{id}/seguir")
	Seguir seguir(@PathVariable String id, @RequestBody Seguir pedido, PortalService.Pessoa pessoa) {
		return new Seguir(mural.seguir(pessoa, id, pedido.seguindo()));
	}

	@PutMapping("/conteudos/{slug}/seguir")
	ConteudosQueSigo seguirConteudo(@PathVariable String slug, @RequestBody Seguir pedido, PortalService.Pessoa pessoa) {
		return new ConteudosQueSigo(perfis.seguirConteudo(pessoa, slug, pedido.seguindo()));
	}

	@PutMapping("/sugestoes/{slug}")
	SugestoesDispensadas dispensar(@PathVariable String slug, @RequestBody Dispensar pedido, PortalService.Pessoa pessoa) {
		return new SugestoesDispensadas(perfis.dispensarSugestao(pessoa, slug, pedido.dispensada()));
	}

	@GetMapping("/conteudos/{slug}")
	SobreOConteudo conteudo(@PathVariable String slug, @RequestParam(required = false) String comunidade, PortalService.Pessoa pessoa) {
		return mural.sobreOConteudo(pessoa, comunidade, slug);
	}

	@GetMapping("/lideres/{codigo}")
	PerfilDoLider lider(@PathVariable String codigo, @RequestParam(required = false) String comunidade, PortalService.Pessoa pessoa) {
		return perfis.perfil(pessoa, comunidade, codigo);
	}

	@GetMapping("/lideres")
	List<Membro> sugeridos(@RequestParam(required = false) Integer sugeridos, @RequestParam(required = false) String comunidade,
			PortalService.Pessoa pessoa) {
		return perfis.sugeridos(pessoa, comunidade, sugeridos);
	}

	/** Quem você bloqueou (para desbloquear). */
	@GetMapping("/bloqueios")
	List<Bloqueado> bloqueados(PortalService.Pessoa pessoa) {
		return perfis.bloqueados(pessoa);
	}

	/** Bloqueia ou desbloqueia o líder do código. Devolve a lista de quem você bloqueou. */
	@PutMapping("/lideres/{codigo}/bloqueio")
	List<Bloqueado> bloquear(@PathVariable String codigo, @RequestBody Bloquear pedido, PortalService.Pessoa pessoa) {
		return perfis.bloquear(pessoa, codigo, pedido.bloqueado());
	}

	@PutMapping("/perfil")
	Inicio salvarPerfil(@RequestBody PerfilPedido pedido, PortalService.Pessoa pessoa) {
		return perfis.salvarPerfil(pessoa, pedido);
	}

	/**
	 * A foto de um líder (128 ou 480 px), para os colegas da mesma comunidade e a equipe. O endereço muda a cada foto
	 * nova (a chave), então o navegador guarda esta por muito tempo, só para ele (private).
	 */
	@GetMapping("/lideres/{codigo}/foto/{chave}/{largura}.jpg")
	ResponseEntity<byte[]> foto(@PathVariable String codigo, @PathVariable String chave, @PathVariable int largura,
			PortalService.Pessoa pessoa) {
		return perfis.foto(pessoa, codigo, chave, largura)
			.map(jpeg -> ResponseEntity.ok()
				.contentType(MediaType.IMAGE_JPEG)
				.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate().immutable())
				.body(jpeg))
			.orElseGet(() -> ResponseEntity.notFound().cacheControl(CacheControl.noStore()).build());
	}

	@GetMapping("/busca")
	ResultadoDaBusca buscar(@RequestParam(required = false) String q, @RequestParam(required = false) String tipo,
			@RequestParam(required = false) Integer limite, @RequestParam(required = false) String comunidade,
			PortalService.Pessoa pessoa) {
		return busca.buscar(pessoa, comunidade, q, tipo, limite);
	}

}
