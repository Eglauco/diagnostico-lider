package br.com.diagnosticolider.suporte;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.diagnosticolider.acesso.UsuarioLogado;
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.suporte.SuporteDtos.AgoraNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Ajustes;
import br.com.diagnosticolider.suporte.SuporteDtos.Anotar;
import br.com.diagnosticolider.suporte.SuporteDtos.AssuntoNoPainel;
import br.com.diagnosticolider.suporte.SuporteDtos.Assumir;
import br.com.diagnosticolider.suporte.SuporteDtos.Conferido;
import br.com.diagnosticolider.suporte.SuporteDtos.DiaDiferente;
import br.com.diagnosticolider.suporte.SuporteDtos.EncerrarNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.EscreverNaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Geral;
import br.com.diagnosticolider.suporte.SuporteDtos.Historico;
import br.com.diagnosticolider.suporte.SuporteDtos.HorarioDeAgora;
import br.com.diagnosticolider.suporte.SuporteDtos.Ler;
import br.com.diagnosticolider.suporte.SuporteDtos.Lider;
import br.com.diagnosticolider.suporte.SuporteDtos.Mesa;
import br.com.diagnosticolider.suporte.SuporteDtos.MudarAssunto;
import br.com.diagnosticolider.suporte.SuporteDtos.NaEquipe;
import br.com.diagnosticolider.suporte.SuporteDtos.NaMinhaMesa;
import br.com.diagnosticolider.suporte.SuporteDtos.Numeros;
import br.com.diagnosticolider.suporte.SuporteDtos.Ordem;
import br.com.diagnosticolider.suporte.SuporteDtos.Pronta;
import br.com.diagnosticolider.suporte.SuporteDtos.Registro;
import br.com.diagnosticolider.suporte.SuporteDtos.RegistroGeral;
import br.com.diagnosticolider.suporte.SuporteDtos.SalvarNaEquipe;
import br.com.diagnosticolider.suporte.SuporteDtos.Semana;
import br.com.diagnosticolider.suporte.SuporteDtos.Situar;
import br.com.diagnosticolider.suporte.SuporteDtos.Transferir;

/**
 * O Suporte no painel: a mesa de quem atende, o histórico, os números e os ajustes. As ações numa conversa devolvem a conversa como ficou,
 * com as mensagens depois da última que a tela já tem (?depois=).
 */
@RestController
@RequestMapping("/api/admin/suporte")
class SuporteNoPainelController {

	/** A foto do líder nas listas. */
	private static final int LARGURA_DA_FOTO = 128;

	private static final MediaType EXCEL = MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

	private final MesaDoSuporte mesa;

	private final RetratoDaMesa retrato;

	private final PresencaDaEquipe presenca;

	private final ImagensDoSuporte imagens;

	private final LiderNaMesa lideres;

	private final HistoricoDoSuporte historico;

	private final NumerosDoSuporte numeros;

	private final RegistroNaTela registro;

	private final CopiaDoAtendimento copia;

	private final PlanilhaDoSuporte planilha;

	private final PainelDosAjustes ajustes;

	private final PerfilDoPortal perfis;

	SuporteNoPainelController(MesaDoSuporte mesa, RetratoDaMesa retrato, PresencaDaEquipe presenca, ImagensDoSuporte imagens, LiderNaMesa lideres,
			HistoricoDoSuporte historico, NumerosDoSuporte numeros, RegistroNaTela registro, CopiaDoAtendimento copia, PlanilhaDoSuporte planilha,
			PainelDosAjustes ajustes, PerfilDoPortal perfis) {
		this.mesa = mesa;
		this.retrato = retrato;
		this.presenca = presenca;
		this.imagens = imagens;
		this.lideres = lideres;
		this.historico = historico;
		this.numeros = numeros;
		this.registro = registro;
		this.copia = copia;
		this.planilha = planilha;
		this.ajustes = ajustes;
		this.perfis = perfis;
	}

	// ------------------------------------------------------------------ a mesa

	@GetMapping("/agora")
	AgoraNaMesa agora(@AuthenticationPrincipal UsuarioLogado u) {
		return retrato.agora(u.getId());
	}

	/** ativo: a pessoa mexeu no painel desde a última leitura. */
	@GetMapping("/mesa")
	Mesa mesa(@AuthenticationPrincipal UsuarioLogado u, @RequestParam(defaultValue = "false") boolean ativo) {
		presenca.leuAMesa(u.getId(), ativo);
		return retrato.mesa(u.getId());
	}

	@PutMapping("/eu/situacao")
	Mesa situar(@AuthenticationPrincipal UsuarioLogado u, @RequestBody Situar pedido) {
		presenca.situar(u.getId(), pedido.situacao());
		return retrato.mesa(u.getId());
	}

	/** "Atender o próximo" (204: não há ninguém esperando). */
	@PostMapping("/proximo")
	ResponseEntity<NaMinhaMesa> proximo(@AuthenticationPrincipal UsuarioLogado u) {
		return mesa.proximo(u.getId())
			.or(() -> mesa.proximoEsperandoAVez(u.getId()))
			.map(id -> ResponseEntity.ok(retrato.depoisDeAgir(u.getId(), id, 0)))
			.orElseGet(() -> ResponseEntity.noContent().build());
	}

	// ------------------------------------------------------------------ uma conversa

	@GetMapping("/atendimentos/{id}")
	NaMinhaMesa um(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		return retrato.um(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/assumir")
	NaMinhaMesa assumir(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody Assumir pedido,
			@RequestParam(defaultValue = "0") long depois) {
		mesa.assumir(u.getId(), id, Boolean.TRUE.equals(pedido.tomar()));
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/mensagens")
	NaMinhaMesa escrever(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody EscreverNaMesa pedido,
			@RequestParam(defaultValue = "0") long depois) {
		mesa.escrever(u.getId(), id, pedido);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping(value = "/atendimentos/{id}/imagens", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	NaMinhaMesa imagem(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestPart("arquivo") MultipartFile arquivo,
			@RequestParam String chave, @RequestParam(required = false) Long lidaAte, @RequestParam(defaultValue = "0") long depois) throws IOException {
		mesa.antesDaImagem(u.getId(), id);
		imagens.enviar(id, arquivo.getBytes(), imagem -> {
			mesa.imagem(u.getId(), id, chave, imagem, lidaAte);
			return imagem;
		});
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@GetMapping("/atendimentos/{id}/imagens/{chave}.jpg")
	ResponseEntity<byte[]> imagem(@PathVariable long id, @PathVariable String chave) {
		return SuporteController.jpeg(imagens.ler(id, chave));
	}

	@PutMapping("/atendimentos/{id}/leitura")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void ler(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody Ler pedido) {
		mesa.ler(u.getId(), id, pedido.ate());
	}

	@PostMapping("/atendimentos/{id}/notas")
	NaMinhaMesa anotar(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody Anotar pedido,
			@RequestParam(defaultValue = "0") long depois) {
		mesa.anotar(u.getId(), id, pedido);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PutMapping("/atendimentos/{id}/assunto")
	NaMinhaMesa assunto(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody MudarAssunto pedido,
			@RequestParam(defaultValue = "0") long depois) {
		mesa.assunto(u.getId(), id, pedido.assunto());
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/transferir")
	NaMinhaMesa transferir(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody Transferir pedido,
			@RequestParam(defaultValue = "0") long depois) {
		mesa.transferir(u.getId(), id, pedido);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/devolver")
	NaMinhaMesa devolver(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		mesa.devolver(u.getId(), id);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/perguntar")
	NaMinhaMesa perguntar(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		mesa.perguntar(u.getId(), id);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/avisar")
	NaMinhaMesa avisar(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		mesa.avisar(u.getId(), id);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/encerrar")
	NaMinhaMesa encerrar(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody EncerrarNaMesa pedido,
			@RequestParam(defaultValue = "0") long depois) {
		mesa.encerrar(u.getId(), id, pedido);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@PostMapping("/atendimentos/{id}/retomar")
	NaMinhaMesa retomar(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		mesa.retomar(u.getId(), id);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	/** "Já olhei": a avaliação sai de Pede atenção. */
	@PutMapping("/atendimentos/{id}/avaliacao/vista")
	NaMinhaMesa vista(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestParam(defaultValue = "0") long depois) {
		mesa.vista(u.getId(), id);
		return retrato.depoisDeAgir(u.getId(), id, depois);
	}

	@GetMapping("/atendimentos/{id}/lider")
	Lider lider(@PathVariable long id) {
		return lideres.doAtendimento(id);
	}

	@GetMapping("/atendimentos/{id}/registro")
	Registro registro(@PathVariable long id) {
		return registro.doAtendimento(id);
	}

	/** A conversa, as notas e o registro num arquivo só. */
	@GetMapping("/atendimentos/{id}/atendimento.pdf")
	ResponseEntity<byte[]> pdf(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id) {
		CopiaDoAtendimento.Arquivo arquivo = copia.paraAEquipe(u.getId(), id);
		return arquivo(MediaType.APPLICATION_PDF, arquivo.nome(), arquivo.pdf());
	}

	/** A foto de um líder que tem um atendimento, para as listas e a ficha. */
	@GetMapping("/lideres/{conta}/foto/{chave}.jpg")
	ResponseEntity<byte[]> foto(@PathVariable long conta, @PathVariable String chave) {
		return SuporteController.jpeg(perfis.fotoDaConta(conta, chave, LARGURA_DA_FOTO));
	}

	@GetMapping("/equipe/{usuario}/{chave}.jpg")
	ResponseEntity<byte[]> rosto(@PathVariable long usuario, @PathVariable String chave) {
		return SuporteController.jpeg(imagens.rosto(usuario, chave));
	}

	// ------------------------------------------------------------------ o histórico e os números

	@GetMapping("/historico")
	Historico historico(@RequestParam(required = false) String busca, @RequestParam(required = false) String situacao,
			@RequestParam(required = false) LocalDate de, @RequestParam(required = false) LocalDate ate, @RequestParam(required = false) Long atendente,
			@RequestParam(required = false) Long assunto, @RequestParam(required = false) String fim, @RequestParam(required = false) String avaliacao,
			@RequestParam(required = false) String por, @RequestParam(defaultValue = "false") boolean testes, @RequestParam(defaultValue = "1") int pagina) {
		return historico.buscar(new HistoricoDoSuporte.Filtro(busca, situacao, de, ate, por, atendente, assunto, fim, avaliacao, testes), pagina);
	}

	@GetMapping("/historico.xlsx")
	ResponseEntity<byte[]> planilha(@AuthenticationPrincipal UsuarioLogado u, @RequestParam(required = false) String busca,
			@RequestParam(required = false) String situacao, @RequestParam(required = false) LocalDate de, @RequestParam(required = false) LocalDate ate,
			@RequestParam(required = false) Long atendente, @RequestParam(required = false) Long assunto, @RequestParam(required = false) String fim,
			@RequestParam(required = false) String avaliacao, @RequestParam(required = false) String por,
			@RequestParam(defaultValue = "false") boolean testes) {
		return arquivo(EXCEL, "suporte.xlsx",
				planilha.gerar(u.getId(), new HistoricoDoSuporte.Filtro(busca, situacao, de, ate, por, atendente, assunto, fim, avaliacao, testes)));
	}

	@GetMapping("/numeros")
	Numeros numeros(@RequestParam LocalDate de, @RequestParam LocalDate ate) {
		return numeros.doPeriodo(de, ate);
	}

	/** O registro do Suporte inteiro: a presença da equipe, o horário e os ajustes. */
	@GetMapping("/registro")
	RegistroGeral registroGeral(@RequestParam(required = false) Integer antes) {
		return registro.doSuporte(antes);
	}

	@GetMapping("/registro/conferencia")
	Conferido conferencia() {
		return registro.conferirOSuporte();
	}

	// ------------------------------------------------------------------ os ajustes

	@GetMapping("/ajustes")
	Ajustes ajustes() {
		return ajustes.ler();
	}

	@PutMapping("/ajustes/geral")
	Ajustes geral(@AuthenticationPrincipal UsuarioLogado u, @RequestBody Geral pedido) {
		ajustes.geral(u.getId(), pedido);
		return ajustes.ler();
	}

	@PutMapping("/ajustes/semana")
	Ajustes semana(@AuthenticationPrincipal UsuarioLogado u, @RequestBody Semana pedido) {
		ajustes.semana(u.getId(), pedido);
		return ajustes.ler();
	}

	@PostMapping("/ajustes/agora")
	Ajustes deAgora(@AuthenticationPrincipal UsuarioLogado u, @RequestBody HorarioDeAgora pedido) {
		ajustes.deAgora(u.getId(), pedido.acao());
		return ajustes.ler();
	}

	@PutMapping("/ajustes/dias")
	Ajustes dia(@AuthenticationPrincipal UsuarioLogado u, @RequestBody DiaDiferente pedido) {
		ajustes.dia(u.getId(), pedido);
		return ajustes.ler();
	}

	@DeleteMapping("/ajustes/dias/{dia}")
	Ajustes tirarDia(@AuthenticationPrincipal UsuarioLogado u, @PathVariable LocalDate dia) {
		ajustes.tirarDia(u.getId(), dia);
		return ajustes.ler();
	}

	@PostMapping("/ajustes/assuntos")
	Ajustes novoAssunto(@AuthenticationPrincipal UsuarioLogado u, @RequestBody AssuntoNoPainel pedido) {
		ajustes.assunto(u.getId(), null, pedido);
		return ajustes.ler();
	}

	@PutMapping("/ajustes/assuntos/ordem")
	Ajustes ordem(@AuthenticationPrincipal UsuarioLogado u, @RequestBody Ordem pedido) {
		ajustes.ordenarAssuntos(u.getId(), pedido.ids());
		return ajustes.ler();
	}

	@PutMapping("/ajustes/assuntos/{id}")
	Ajustes assunto(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody AssuntoNoPainel pedido) {
		ajustes.assunto(u.getId(), id, pedido);
		return ajustes.ler();
	}

	@DeleteMapping("/ajustes/assuntos/{id}")
	Ajustes tirarAssunto(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id) {
		ajustes.tirarAssunto(u.getId(), id);
		return ajustes.ler();
	}

	@GetMapping("/prontas")
	List<Pronta> prontas() {
		return ajustes.prontas();
	}

	@PostMapping("/prontas/{id}/uso")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void usou(@PathVariable long id) {
		ajustes.usou(id);
	}

	@PostMapping("/ajustes/prontas")
	Ajustes novaPronta(@AuthenticationPrincipal UsuarioLogado u, @RequestBody Pronta pedido) {
		ajustes.pronta(u.getId(), null, pedido);
		return ajustes.ler();
	}

	@PutMapping("/ajustes/prontas/{id}")
	Ajustes pronta(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id, @RequestBody Pronta pedido) {
		ajustes.pronta(u.getId(), id, pedido);
		return ajustes.ler();
	}

	@DeleteMapping("/ajustes/prontas/{id}")
	Ajustes tirarPronta(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long id) {
		ajustes.tirarPronta(u.getId(), id);
		return ajustes.ler();
	}

	// ------------------------------------------------------------------ quem atende (a tela é a dos Usuários)

	@GetMapping("/atendentes")
	List<NaEquipe> atendentes() {
		return ajustes.equipe();
	}

	/** O ponto de partida de um usuário novo. */
	@GetMapping("/atendentes/modelo")
	NaEquipe modelo() {
		return PainelDosAjustes.modelo();
	}

	@PutMapping("/atendentes/{usuario}")
	List<NaEquipe> atendente(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long usuario, @RequestBody SalvarNaEquipe pedido) {
		ajustes.naEquipe(u.getId(), usuario, pedido);
		return ajustes.equipe();
	}

	@PutMapping(value = "/atendentes/{usuario}/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	List<NaEquipe> foto(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long usuario, @RequestPart("arquivo") MultipartFile arquivo)
			throws IOException {
		trocarFoto(u.getId(), usuario, imagens.gravarRosto(usuario, arquivo.getBytes()));
		return ajustes.equipe();
	}

	@DeleteMapping("/atendentes/{usuario}/foto")
	List<NaEquipe> tirarFoto(@AuthenticationPrincipal UsuarioLogado u, @PathVariable long usuario) {
		trocarFoto(u.getId(), usuario, null);
		return ajustes.equipe();
	}

	private void trocarFoto(long eu, long usuario, String chave) {
		String antes = ajustes.trocarFoto(eu, usuario, chave);
		if (antes != null) {
			imagens.apagarRosto(usuario, antes);
		}
	}

	// ------------------------------------------------------------------ apoio

	private static ResponseEntity<byte[]> arquivo(MediaType tipo, String nome, byte[] bytes) {
		return ResponseEntity.ok()
			.contentType(tipo)
			.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(nome, StandardCharsets.UTF_8).build().toString())
			.cacheControl(CacheControl.noStore())
			.body(bytes);
	}

}
