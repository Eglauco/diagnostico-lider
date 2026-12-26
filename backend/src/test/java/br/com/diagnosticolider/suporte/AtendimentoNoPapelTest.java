package br.com.diagnosticolider.suporte;

import static br.com.diagnosticolider.suporte.Exemplos.ANA;
import static br.com.diagnosticolider.suporte.Exemplos.comAAna;
import static br.com.diagnosticolider.suporte.Exemplos.depois;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.relatorio.RelatorioPdfService;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.Exemplos.Relogio;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.SuporteDtos.LinhaDoRegistro;
import br.com.diagnosticolider.suporte.SuporteDtos.Nota;
import br.com.diagnosticolider.suporte.SuporteDtos.Registro;

/** O atendimento no papel: a cópia do líder só leva a conversa; a da equipe leva também as notas, a avaliação e o registro. */
class AtendimentoNoPapelTest {

	private final BancoDoSuporte banco = mock(BancoDoSuporte.class);

	private final CartoesDoSuporte cartoes = mock(CartoesDoSuporte.class);

	private final EquipeDoSuporte equipe = mock(EquipeDoSuporte.class);

	private final ImagensDoSuporte imagens = mock(ImagensDoSuporte.class);

	private final RelatorioPdfService pdf = mock(RelatorioPdfService.class);

	private final AtendimentoNoPapel papel = new AtendimentoNoPapel(banco, cartoes, equipe, imagens, pdf, new Relogio(depois(60)));

	private String html;

	private Atendimento atendimento;

	@BeforeEach
	void montar() {
		when(pdf.gerar(anyString(), any())).thenAnswer(i -> {
			var contexto = new Context(Locale.forLanguageTag("pt-BR"));
			contexto.setVariable("r", i.getArgument(1));
			html = Exemplos.templates().process(i.<String>getArgument(0), contexto);
			return new byte[0];
		});
		when(equipe.daId(ANA.id())).thenReturn(Optional.of(ANA));
		when(banco.mensagens(9, 0)).thenReturn(List.of(Exemplos.texto(1, Quem.LIDER, depois(0)), Exemplos.aviso(2, Quem.EQUIPE, Aviso.ENTROU, "Ana", depois(2)),
				Exemplos.texto(3, Quem.EQUIPE, depois(3)), Exemplos.imagem(4, Quem.LIDER, depois(4)),
				Exemplos.aviso(5, Quem.EQUIPE, Aviso.NAO_RESOLVIDO, "Ana", depois(9))));
		when(cartoes.abrir(any())).thenAnswer(i -> "Fala <" + i.<MensagemDoSuporte>getArgument(0).seq() + ">");
		when(cartoes.comentario(any())).thenReturn("Demorou");
		when(imagens.paraOPapel(anyLong(), eq("a1b2"))).thenReturn(Optional.empty());
		when(banco.avaliacao(9)).thenReturn(Optional.of(new BancoDoSuporte.Avaliacao(9, 0, ANA.id(), 4, "EM_PARTE", new byte[1], depois(10), null, null, null)));
		atendimento = comAAna(9);
		atendimento.encerrar(Fim.NAO_RESOLVIDO, Quem.EQUIPE, ANA.id(), depois(9));
	}

	@Test
	void aCopiaDoLiderNaoLevaOQueESoDaEquipe() {
		papel.doLider(atendimento);
		assertThat(html).contains("Beatriz Moura", "Fala &lt;1&gt;", "Ana entrou na conversa", "Fala &lt;3&gt;", "Imagem a1b2", "Quem atendeu", "Encerrado",
				"Feedback que move, aula 2: Situação e impacto")
			.doesNotContain("Ana Ribeiro", "Não resolvido", "Encerrado sem resolver", "Demorou", "nota 4", "O registro", "Notas", "Primeira resposta");
	}

	@Test
	void aDaEquipeLevaTudo() {
		var linhas = List.of(new LinhaDoRegistro(1, depois(0), "Beatriz Moura", "Pediu ajuda", "app; posição 1", null, "e7da5a14bca8"));
		papel.daEquipe(atendimento, "beatriz@exemplo.test", List.of(new Nota(1, "Ana Ribeiro", true, "Já ligou ontem", depois(5))),
				new Registro(linhas, true, true, "Tudo confere: 1 passo.", depois(60)));
		assertThat(html).contains("beatriz@exemplo.test", "Ana Ribeiro", "Não resolvido", "Já ligou ontem", "Nota 4, resolveu em parte, “Demorou”", "e7da5a14bca8",
				"Tudo confere: 1 passo.", "Galaxy Tab A9, versão 1.1.0", "Aplicativo");
	}

}
