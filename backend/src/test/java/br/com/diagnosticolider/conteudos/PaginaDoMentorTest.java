package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorPedido;
import br.com.diagnosticolider.conteudos.ConteudoDtos.MentorResumo;

/** A página do mentor no portal: os links do perfil, a capa larga e a ordem escolhida no painel. */
class PaginaDoMentorTest {

	private static final Instant AGORA = Instant.parse("2026-12-02T12:00:00Z");

	private final MentorRepository mentores = mock(MentorRepository.class);

	private final AcessoNoCadastro acessos = mock(AcessoNoCadastro.class);

	private final VitrineAdminService servico = new VitrineAdminService(mock(ConteudoRepository.class), mentores, mock(ColecaoRepository.class),
			mock(VitrineRepository.class), mock(FileiraPersonalizadaRepository.class), mock(ArquivosDoCatalogo.class), mock(QuemEsta.class),
			mock(TemaRepository.class), mock(CategoriaRepository.class), acessos);

	// ------------------------------------------------------------------ links

	@Test
	void linkedinPeloEnderecoOuSoPeloPerfil() {
		assertThat(LinksDoMentor.linkedin("")).isEmpty();
		assertThat(LinksDoMentor.linkedin(null)).isEmpty();
		assertThat(LinksDoMentor.linkedin("  fulana-prates ")).isEqualTo("https://www.linkedin.com/in/fulana-prates/");
		assertThat(LinksDoMentor.linkedin("linkedin.com/in/fulana")).isEqualTo("https://www.linkedin.com/in/fulana");
		// O endereço do app (br., com rastreio) vira o endereço limpo.
		assertThat(LinksDoMentor.linkedin("https://br.linkedin.com/in/fulana/?utm_source=share&utm_medium=member_ios"))
			.isEqualTo("https://www.linkedin.com/in/fulana/");
		assertThat(LinksDoMentor.linkedin("http://www.linkedin.com/company/empresa-x")).isEqualTo("https://www.linkedin.com/company/empresa-x");
	}

	@Test
	void linkedinRecusaOutroSiteEEnderecoDisfarcado() {
		recusa(() -> LinksDoMentor.linkedin("https://evil.com/in/fulana"), "O link do LinkedIn precisa ser um endereço do linkedin.com.");
		recusa(() -> LinksDoMentor.linkedin("https://notlinkedin.com/in/fulana"), "O link do LinkedIn precisa ser um endereço do linkedin.com.");
		// Usuário no endereço: o navegador abriria evil.com.
		recusa(() -> LinksDoMentor.linkedin("https://linkedin.com@evil.com/in/x"), "O link do LinkedIn não é um endereço válido.");
		recusa(() -> LinksDoMentor.linkedin("javascript:alert(1)"), "O link do LinkedIn não é um endereço válido.");
		recusa(() -> LinksDoMentor.linkedin("https://www.linkedin.com/"), "Use o endereço do perfil no LinkedIn");
		recusa(() -> LinksDoMentor.linkedin("ftp://linkedin.com/in/x"), "O link do LinkedIn precisa começar com https://.");
	}

	@Test
	void instagramPeloArrobaOuPeloEndereco() {
		assertThat(LinksDoMentor.instagram("@Fulana.Prates")).isEqualTo("https://www.instagram.com/fulana.prates/");
		assertThat(LinksDoMentor.instagram("fulana_prates")).isEqualTo("https://www.instagram.com/fulana_prates/");
		assertThat(LinksDoMentor.instagram("instagram.com/fulana")).isEqualTo("https://www.instagram.com/fulana/");
		assertThat(LinksDoMentor.instagram("https://www.instagram.com/fulana/?igsh=MWx0ZXh0")).isEqualTo("https://www.instagram.com/fulana/");
		assertThat(LinksDoMentor.instagram(" ")).isEmpty();
	}

	@Test
	void instagramRecusaPostOutroSiteEArrobaInvalido() {
		recusa(() -> LinksDoMentor.instagram("https://www.instagram.com/p/C1x2y3/"), "não o de um post");
		recusa(() -> LinksDoMentor.instagram("https://www.instagram.com/reel/C1x2y3/"), "não o de um post");
		recusa(() -> LinksDoMentor.instagram("https://evilinstagram.com/fulana"), "O link do Instagram precisa ser um endereço do instagram.com.");
		recusa(() -> LinksDoMentor.instagram("fulana prates"), "Escreva o @ do Instagram");
		recusa(() -> LinksDoMentor.instagram("@fulana!"), "Escreva o @ do Instagram");
	}

	@Test
	void siteGanhaOHttpsESoAceitaEnderecoDaWeb() {
		assertThat(LinksDoMentor.site("aleprates.com.br")).isEqualTo("https://aleprates.com.br");
		assertThat(LinksDoMentor.site("https://aleprates.com.br/palestras")).isEqualTo("https://aleprates.com.br/palestras");
		assertThat(LinksDoMentor.site("HTTP://Exemplo.com/x")).isEqualTo("http://Exemplo.com/x");

		recusa(() -> LinksDoMentor.site("javascript:alert(document.cookie)"), "O endereço do site não é um endereço válido.");
		recusa(() -> LinksDoMentor.site("mailto:contato@exemplo.com"), "O endereço do site não é um endereço válido.");
		recusa(() -> LinksDoMentor.site("ftp://exemplo.com"), "O endereço do site precisa começar com https://.");
		recusa(() -> LinksDoMentor.site("localhost"), "O endereço do site não é um endereço válido.");
		recusa(() -> LinksDoMentor.site("exemplo .com"), "Confira se não há espaços no meio.");
		recusa(() -> LinksDoMentor.site("exemplo.com/" + "a".repeat(300)), "ficou longo demais");
	}

	// ------------------------------------------------------------------ o perfil

	@Test
	void criarCompletaOsLinksLimpaOsTextosEPoeNoFim() {
		when(mentores.ultimaPosicao()).thenReturn(7);
		when(mentores.save(any(Mentor.class))).thenAnswer(i -> comId(i.getArgument(0), 8L));

		MentorResumo novo = servico.criarMentor(new MentorPedido(" Beatriz Nogueira ", "Mentora de carreira.", " Liderança de\n alta performance ",
				"Primeiro parágrafo.  \r\n\r\n\r\n\r\nSegundo parágrafo.", "  “Liderar é servir.”  ", "beatriz-nogueira", "@Bia.Nogueira",
				"bianogueira.com.br", null));

		assertThat(novo.nome()).isEqualTo("Beatriz Nogueira");
		assertThat(novo.especialidade()).isEqualTo("Liderança de alta performance");
		assertThat(novo.bio()).isEqualTo("Primeiro parágrafo.\n\nSegundo parágrafo.");
		// As aspas, o portal põe.
		assertThat(novo.frase()).isEqualTo("Liderar é servir.");
		assertThat(novo.linkedin()).isEqualTo("https://www.linkedin.com/in/beatriz-nogueira/");
		assertThat(novo.instagram()).isEqualTo("https://www.instagram.com/bia.nogueira/");
		assertThat(novo.site()).isEqualTo("https://bianogueira.com.br");

		var salvo = org.mockito.ArgumentCaptor.forClass(Mentor.class);
		verify(mentores).save(salvo.capture());
		assertThat(salvo.getValue().getPosicao()).isEqualTo(8);
	}

	@Test
	void linkInvalidoNaoSalvaNada() {
		assertThatThrownBy(() -> servico.criarMentor(new MentorPedido("Paulo Lima", "", "", "", "", "", "", "javascript:alert(1)", null)))
			.isInstanceOf(RegraNegocioException.class);
		verify(mentores, never()).save(any(Mentor.class));
	}

	@Test
	void editarTrocaOPerfilEApagaOQueFicouVazio() {
		Mentor m = mentor(3L, "Diego Tavares", 2);
		m.perfil("Vendas", "Bio antiga", "Frase antiga", "https://www.linkedin.com/in/diego/", "", "", AGORA);
		when(mentores.findById(3L)).thenReturn(Optional.of(m));

		MentorResumo editado = servico.atualizarMentor(3L, new MentorPedido("Diego Tavares", "", "Negociação", "", "", "", "", "", null));

		assertThat(editado.especialidade()).isEqualTo("Negociação");
		assertThat(editado.bio()).isEmpty();
		assertThat(editado.frase()).isEmpty();
		assertThat(editado.linkedin()).isEmpty();
		// A posição não muda ao editar.
		assertThat(m.getPosicao()).isEqualTo(2);
	}

	/** O e-mail e a senha vão no mesmo pedido: quem guarda o acesso recebe o mentor já com o id, na mesma transação. */
	@Test
	void oAcessoVaiJuntoComOCadastro() {
		when(mentores.save(any(Mentor.class))).thenAnswer(i -> comId(i.getArgument(0), 8L));
		var acesso = new AcessoNoCadastro.Acesso("ATIVO", "bia@exemplo.test", "MENTOR", null, 0);
		when(acessos.de(8L)).thenReturn(acesso);
		var pedido = new AcessoNoCadastro.Pedido("bia@exemplo.test", "senha-forte-1");

		MentorResumo novo = servico.criarMentor(new MentorPedido(" Beatriz Nogueira ", "", "", "", "", "", "", "", pedido));

		verify(acessos).guardar(8L, "Beatriz Nogueira", pedido);
		assertThat(novo.acesso()).isEqualTo(acesso);
	}

	@Test
	void semOAcessoNoPedidoEleFicaComoEsta() {
		when(mentores.findById(3L)).thenReturn(Optional.of(mentor(3L, "Diego Tavares", 2)));

		servico.atualizarMentor(3L, new MentorPedido("Diego Tavares", "Nova bio", "", "", "", "", "", "", null));

		verify(acessos, never()).guardar(org.mockito.ArgumentMatchers.anyLong(), any(), any());
	}

	private static Mentor comId(Mentor m, Long id) {
		ReflectionTestUtils.setField(m, "id", id);
		return m;
	}

	// ------------------------------------------------------------------ a ordem

	@Test
	void ordenarSegueOsIdsEQuemFicouDeForaVaiParaOFim() {
		Mentor ale = mentor(1L, "Alê Prates", 1);
		Mentor beatriz = mentor(3L, "Beatriz Nogueira", 2);
		Mentor diego = mentor(6L, "Diego Tavares", 3);
		Mentor paulo = mentor(7L, "Paulo Lima", 4);
		when(mentores.findAllByOrderByPosicaoAscNomeAsc()).thenReturn(List.of(ale, beatriz, diego, paulo));

		// 99 não existe e o nulo não conta; beatriz (3) ficou de fora (criada em outra aba, por exemplo).
		servico.ordenarMentores(Arrays.asList(7L, null, 99L, 1L, 6L, 7L));

		assertThat(paulo.getPosicao()).isEqualTo(1);
		assertThat(ale.getPosicao()).isEqualTo(2);
		assertThat(diego.getPosicao()).isEqualTo(3);
		assertThat(beatriz.getPosicao()).isEqualTo(4);
	}

	@Test
	void oPortalRecebeOsMentoresNaOrdemDoPainel() {
		Mentor ale = mentor(1L, "Alê Prates", 2);
		Mentor marina = mentor(5L, "marina Castro", 1);
		Mentor juliana = mentor(2L, "Juliana Ferraz", 1);
		Mentor rafael = mentor(4L, "Rafael Moura", 3);

		// Empate na posição (um importado junto, por exemplo): pelo nome, sem ligar para maiúsculas.
		assertThat(CatalogoService.naOrdemDoPainel(List.of(ale, marina, rafael, juliana))).containsExactly(juliana, marina, ale, rafael);
	}

	// ------------------------------------------------------------------ a capa

	@Test
	void trocarACapaSobeAVersaoETirarNaoReaproveita() {
		Mentor m = mentor(4L, "Rafael Moura", 1);
		assertThat(m.temCapa()).isFalse();

		assertThat(m.trocarCapa(1920, 800, 30, 20, AGORA)).isNull();
		assertThat(m.temCapa()).isTrue();
		assertThat(m.getCapaVersao()).isEqualTo(1);
		assertThat(m.trocarCapa(1920, 1080, 50, 50, AGORA)).isEqualTo(1);

		m.focarCapa(10, 90, AGORA);
		assertThat(m.getCapaFocoX()).isEqualTo(10);
		assertThat(m.getCapaFocoY()).isEqualTo(90);

		assertThat(m.removerCapa(AGORA)).isEqualTo(2);
		assertThat(m.temCapa()).isFalse();
		assertThat(m.getCapaLargura()).isNull();
		assertThat(m.removerCapa(AGORA)).isNull();
		// O endereço da versão 2 nunca volta a valer.
		assertThat(m.trocarCapa(1600, 900, 50, 50, AGORA)).isNull();
		assertThat(m.getCapaVersao()).isEqualTo(3);
	}

	@Test
	void aCapaTemTresLargurasNaPastaDoMentor() {
		assertThat(ArquivosDoCatalogo.caminhosDaCapaDoMentor(4, 2)).containsExactly("mentores/4/capa-v2-640.jpg", "mentores/4/capa-v2-1280.jpg",
				"mentores/4/capa-v2-1920.jpg");
		assertThat(ArquivosDoCatalogo.caminhosDaCapaDoMentor(4, null)).isEmpty();
	}

	@Test
	void focarSemCapaAvisa() {
		when(mentores.findById(4L)).thenReturn(Optional.of(mentor(4L, "Rafael Moura", 1)));

		recusa(() -> servico.focarCapa(4L, 20, 20), "O mentor ainda não tem capa.");
	}

	private static void recusa(Runnable acao, String trecho) {
		assertThatThrownBy(acao::run).isInstanceOf(RegraNegocioException.class).hasMessageContaining(trecho);
	}

	private static Mentor mentor(Long id, String nome, int posicao) {
		Mentor m = new Mentor(nome, Instant.EPOCH);
		ReflectionTestUtils.setField(m, "id", id);
		m.posicionar(posicao);
		return m;
	}

}
