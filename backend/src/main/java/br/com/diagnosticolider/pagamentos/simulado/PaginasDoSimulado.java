package br.com.diagnosticolider.pagamentos.simulado;

import java.net.URI;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

import org.springframework.context.annotation.Conditional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.pagamentos.Referencias;
import br.com.diagnosticolider.pagamentos.simulado.ProvedorSimulado.Guardada;

/** As duas páginas do provedor de mentira: a do pagamento e a da assinatura, com os botões que fazem o tempo passar. */
@RestController
@Conditional(SimuladoLigado.class)
@RequestMapping(PaginasDoSimulado.CAMINHO)
class PaginasDoSimulado {

	static final String CAMINHO = "/api/public/pagamento-simulado";

	static final String CARTAO = "Visa final 4242";

	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy, HH:mm", Locale.forLanguageTag("pt-BR"));

	private final ProvedorSimulado provedor;

	PaginasDoSimulado(ProvedorSimulado provedor) {
		this.provedor = provedor;
	}

	@GetMapping(value = "/{ref}", produces = MediaType.TEXT_HTML_VALUE)
	String pagamento(@PathVariable String ref) {
		Guardada g = achar(ref);
		return pagina("Pagamento", """
				<p class="valor">%s <small>por %s</small></p>
				<p>%s, para %s.</p>
				%s%s%s%s%s
				""".formatted(reais(g.centavos()), g.periodo() == Periodo.ANUAL ? "ano" : "mês", texto(g.plano()), texto(g.email()),
				botao(ref, "pagar", "Pagar com o cartão final 4242", true), botao(ref, "pix", "Pagar com Pix Automático", false),
				botao(ref, "analisar", "Pagar, e o pagamento vai para análise", false), botao(ref, "recusar", "Usar um cartão recusado", false),
				botao(ref, "desistir", "Desistir", false)));
	}

	@GetMapping(value = "/assinatura/{ref}", produces = MediaType.TEXT_HTML_VALUE)
	String assinatura(@PathVariable String ref, @RequestParam(required = false) String volta) {
		Guardada g = achar(ref);
		String ate = g.valeAte() == null ? "sem data" : DIA.format(g.valeAte().atZone(Datas.FUSO));
		return pagina("Assinatura", """
				<p>%s, de %s. Situação aqui: <strong>%s</strong>%s. Vale até %s. Pagamento: %s.</p>
				<h2>O que a pessoa faz</h2>
				%s%s%s%s%s
				<h2>Para fazer o tempo passar</h2>
				%s%s%s%s
				<p><a href="%s">Voltar ao portal</a></p>
				""".formatted(texto(g.plano()), texto(g.email()), g.situacao(), g.renova() ? "" : " (não renova)", ate, texto(g.pagamento()),
				botao(ref, "trocar", "Trocar para o Mastercard final 5454", true), botao(ref, "acertar", "Pagar o que está em atraso", false),
				botao(ref, "segurar", "Pagar com o Mastercard final 5454, e o pagamento vai para análise", false),
				botao(ref, "contestar", "Contestar o último pagamento no banco", false), g.loja() == null ? "" : naLoja(g),
				g.cobrancas().stream().noneMatch(c -> c.situacao() == CobrancaNoProvedor.Situacao.EM_ANALISE) ? ""
						: botao(ref, "aprovar", "A análise aprovou o pagamento", false) + botao(ref, "reprovar", "A análise recusou o pagamento", false),
				botao(ref, "renovar", "Renovar: mais um período pago", false), botao(ref, "falhar", "A renovação foi recusada", false),
				botao(ref, "acabar", "O período pago acaba agora", false),
				texto(volta == null ? g.aoPagar() : volta)));
	}

	/** O que só a loja de aplicativos deixa a pessoa fazer. */
	private static String naLoja(Guardada g) {
		return (g.renova() ? botao(g.ref(), "cancelar", "Cancelar a assinatura", false) : botao(g.ref(), "voltar", "Voltar a renovar", false))
				+ botao(g.ref(), "devolver", "Pedir o dinheiro de volta", false);
	}

	@PostMapping("/{ref}/{acao}")
	ResponseEntity<Void> fazer(@PathVariable String ref, @PathVariable String acao) {
		Guardada g = achar(ref);
		String depois = switch (acao) {
			case "pagar" -> {
				provedor.pagar(ref, CARTAO);
				yield g.aoPagar();
			}
			case "pix" -> {
				provedor.pagar(ref, "Pix Automático");
				yield g.aoPagar();
			}
			case "analisar" -> {
				provedor.segurar(ref, CARTAO);
				yield g.aoPagar();
			}
			case "recusar" -> CAMINHO + "/" + ref;
			case "desistir" -> g.aoDesistir();
			default -> {
				switch (acao) {
					case "trocar" -> provedor.trocarOPagamento(ref, "Mastercard final 5454");
					case "acertar", "renovar" -> provedor.renovar(ref);
					case "segurar" -> provedor.segurar(ref, "Mastercard final 5454");
					case "aprovar" -> provedor.aprovar(ref);
					case "reprovar" -> provedor.reprovar(ref);
					case "contestar" -> provedor.contestar(ref);
					case "falhar" -> provedor.recusarARenovacao(ref);
					case "acabar" -> provedor.acabarOPeriodo(ref);
					case "cancelar" -> provedor.cancelar(referencias(g));
					case "voltar" -> provedor.desfazerCancelamento(referencias(g));
					case "devolver" -> provedor.devolver(referencias(g), g.cobrancas().getLast().referencia());
					default -> throw new NaoEncontradoException("Não existe este botão.");
				}
				yield CAMINHO + "/assinatura/" + ref;
			}
		};
		return ResponseEntity.status(HttpStatus.SEE_OTHER).header(HttpHeaders.LOCATION, URI.create(depois).toString()).build();
	}

	private static Referencias referencias(Guardada g) {
		return new Referencias(g.codigo(), null, g.ref(), null);
	}

	private Guardada achar(String ref) {
		return provedor.achar(ref).orElseThrow(() -> new NaoEncontradoException("Este pagamento de mentira não existe."));
	}

	private static String botao(String ref, String acao, String rotulo, boolean forte) {
		return "<form method=\"post\" action=\"%s/%s/%s\"><button%s>%s</button></form>\n".formatted(CAMINHO, texto(ref), acao,
				forte ? " class=\"forte\"" : "", texto(rotulo));
	}

	private static String reais(int centavos) {
		return "R$ " + centavos / 100 + "," + "%02d".formatted(centavos % 100);
	}

	private static String texto(String bruto) {
		return bruto == null ? "nenhum" : HtmlUtils.htmlEscape(bruto);
	}

	private static String pagina(String titulo, String miolo) {
		return """
				<!doctype html>
				<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
				<title>%s de mentira</title>
				<style>
				body{margin:0;background:#eef0f3;color:#1c2128;font:16px/1.5 system-ui,sans-serif}
				main{max-width:460px;margin:0 auto;padding:32px 20px 48px}
				.aviso{margin:0 0 20px;padding:10px 14px;border-radius:10px;background:#ffe9b8;font-size:14px}
				h1{margin:0 0 8px;font-size:24px} h2{margin:28px 0 8px;font-size:16px}
				.valor{margin:0;font-size:32px;font-weight:700} .valor small{font-size:16px;font-weight:400}
				button{width:100%%;min-height:48px;margin-top:10px;border:1px solid #aab2bd;border-radius:10px;background:#fff;font:inherit;cursor:pointer}
				button.forte{border-color:#1c2128;background:#1c2128;color:#fff}
				</style></head><body><main>
				<p class="aviso">Pagamento de mentira, só no computador de quem desenvolve. Nenhum dinheiro sai daqui.</p>
				<h1>%s</h1>
				%s
				</main></body></html>
				""".formatted(titulo, titulo, miolo);
	}

}
