package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.VALE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.conversa;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.equipe;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.equipeVendo;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.gestor;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.lider;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.matches;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Inicio;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovaResposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.NovoPost;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.OpcaoDeComunidade;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilPedido;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Reacao;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.portal.PortalService;
import br.com.diagnosticolider.portal.RankingDoPortal;

/**
 * Quem lê e quem escreve: o líder na comunidade da empresa dele, a equipe só lendo a que escolheu, ninguém escreve
 * antes de aceitar os combinados e o que é de outra comunidade não aparece (404).
 */
class PermissoesDaComunidadeTest {

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final RankingDoPortal ranking = mock(RankingDoPortal.class);

	private final EmpresaRepository empresas = mock(EmpresaRepository.class);

	private final PostDaComunidadeRepository posts = mock(PostDaComunidadeRepository.class);

	private final RespostaDaComunidadeRepository respostas = mock(RespostaDaComunidadeRepository.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, ranking, empresas,
			Clock.fixed(AGORA, ZoneOffset.UTC));

	private final CartoesDaComunidade cartoes = new CartoesDaComunidade(consultas);

	private final MuralDaComunidade mural = new MuralDaComunidade(entrada, cartoes, consultas, posts, respostas,
			mock(CatalogoService.class), mock(AvisosDaComunidade.class));

	private final PerfisDaComunidade perfis = new PerfisDaComunidade(entrada, cartoes, consultas, membros, posts, empresas,
			mock(CertificadosDoPortal.class), mock(PerfilDoPortal.class), mock(CatalogoService.class));

	private final Empresa vale = mock(Empresa.class);

	@BeforeEach
	void valeNorte() {
		when(vale.getId()).thenReturn(12L);
		when(vale.getNome()).thenReturn("Vale Norte");
		when(empresas.findById(12L)).thenReturn(Optional.of(vale));
		when(ranking.empresaDoLider(anyString())).thenReturn(vale);
	}

	@Test
	void aEquipeLeAComunidadeQueEscolheEnxergaAsOpcoesENaoTemPerfil() {
		when(consultas.comunidadesComMembros()).thenReturn(List.of("aberta", VALE));
		when(empresas.findAllById(List.of(12L))).thenReturn(List.of(vale));
		when(consultas.lideres(VALE)).thenReturn(1_240L);
		when(consultas.ativos(eq(VALE), any())).thenReturn(4L);

		Inicio inicio = perfis.inicio(equipe(3), VALE);

		assertThat(inicio.comunidade().chave()).isEqualTo(VALE);
		assertThat(inicio.comunidade().titulo()).isEqualTo("Comunidade da Vale Norte");
		assertThat(inicio.comunidade().quemLe()).isEqualTo("Só líderes da Vale Norte e a equipe que cuida da comunidade leem o que se escreve aqui. O RH não lê.");
		assertThat(inicio.comunidade().lideres()).isEqualTo(1_240);
		// Menos de 5: o número não aparece.
		assertThat(inicio.comunidade().ativos()).isNull();
		assertThat(inicio.somenteLeitura()).isTrue();
		assertThat(inicio.aceitouRegras()).isTrue();
		assertThat(inicio.voce()).isNull();
		assertThat(inicio.meuPerfil()).isNull();
		assertThat(inicio.comunidades()).containsExactly(new OpcaoDeComunidade("aberta", "Comunidade aberta"),
				new OpcaoDeComunidade(VALE, "Comunidade da Vale Norte"));
		verify(membros, never()).findById(anyLong());

		// Sem o ?comunidade=, a da empresa que a equipe escolheu ver no portal.
		assertThat(perfis.inicio(equipeVendo(3, 12L, "Vale Norte"), null).comunidade().chave()).isEqualTo(VALE);
		assertThat(perfis.inicio(equipeVendo(3, null, null), null).comunidade().chave()).isEqualTo("aberta");

		// Sem escolher, a aberta.
		Inicio aberta = perfis.inicio(equipe(3), null);
		assertThat(aberta.comunidade().chave()).isEqualTo("aberta");
		assertThat(aberta.comunidade().quemLe())
			.isEqualTo("Só líderes que entraram pelo link aberto, sem empresa, e a equipe que cuida da comunidade leem o que se escreve aqui.");
	}

	@Test
	void aEquipeNaoEscreveNada() {
		PortalService.Pessoa equipe = equipe(3);
		String mensagem = "Contas da equipe só leem a comunidade.";

		erro(catchThrowable(() -> perfis.aceitarRegras(equipe)), 403, mensagem);
		erro(catchThrowable(() -> mural.publicar(equipe, new NovoPost("Oi", null))), 403, mensagem);
		erro(catchThrowable(() -> mural.responder(equipe, "1", new NovaResposta("Oi", null))), 403, mensagem);
		erro(catchThrowable(() -> mural.reagir(equipe, new Reacao("post", "1", true))), 403, mensagem);
		erro(catchThrowable(() -> mural.seguir(equipe, "1", true)), 403, mensagem);
		erro(catchThrowable(() -> perfis.salvarPerfil(equipe, new PerfilPedido("", "", List.of(), List.of(), null, false))), 403, mensagem);
		verify(posts, never()).save(any());
	}

	@Test
	void aEquipeNaoAbreUmaComunidadeQueNaoExiste() {
		when(empresas.findById(99L)).thenReturn(Optional.empty());

		erro(catchThrowable(() -> perfis.inicio(equipe(3), "empresa-99")), 404, "Esta comunidade não existe.");
		erro(catchThrowable(() -> perfis.inicio(equipe(3), "qualquer")), 404, "Esta comunidade não existe.");
	}

	@Test
	void quemNaoELiderNemDaEquipeNaoEntra() {
		erro(catchThrowable(() -> perfis.inicio(gestor(5), null)), 403, "A comunidade é dos líderes que fizeram o diagnóstico.");
		erro(catchThrowable(() -> mural.mural(gestor(5), null, null, null, null, null, null)), 403,
				"A comunidade é dos líderes que fizeram o diagnóstico.");
	}

	@Test
	void antesDeAceitarOsCombinadosOLiderSoLe() {
		MembroDaComunidade simone = membro(7, "simone-cardoso-ab12", VALE, false);
		when(membros.findById(7L)).thenReturn(Optional.of(simone));
		PortalService.Pessoa pessoa = lider(7, "Simone Cardoso");

		Inicio antes = perfis.inicio(pessoa, null);
		assertThat(antes.aceitouRegras()).isFalse();
		assertThat(antes.somenteLeitura()).isFalse();
		assertThat(antes.voce().codigo()).isEqualTo("simone-cardoso-ab12");
		erro(catchThrowable(() -> mural.publicar(pessoa, new NovoPost("Oi", null))), 403,
				"Aceite os combinados da comunidade antes de escrever.");
		erro(catchThrowable(() -> mural.reagir(pessoa, new Reacao("post", "1", true))), 403,
				"Aceite os combinados da comunidade antes de escrever.");

		Inicio depois = perfis.aceitarRegras(pessoa);

		assertThat(depois.aceitouRegras()).isTrue();
		assertThat(depois.desde()).isEqualTo(AGORA);
		when(posts.save(any())).thenAnswer(inv -> {
			PostDaComunidade p = inv.getArgument(0);
			ReflectionTestUtils.setField(p, "id", 40L);
			return p;
		});
		assertThat(mural.publicar(pessoa, new NovoPost(" Como vocês fazem o 1:1? ", null)).texto()).isEqualTo("Como vocês fazem o 1:1?");
	}

	@Test
	void oQueEDeOutraComunidadeNaoAparece() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", VALE, true)));
		PostDaComunidade deOutra = conversa(1, 8L, 5);
		ReflectionTestUtils.setField(deOutra, "comunidade", "empresa-7");
		when(posts.findById(1L)).thenReturn(Optional.of(deOutra));
		when(membros.findByCodigo("joao-lima-x1y2")).thenReturn(Optional.of(membro(8, "joao-lima-x1y2", "empresa-7", true)));
		PortalService.Pessoa pessoa = lider(7, "Simone Cardoso");
		String conversa = "Esta conversa não existe mais ou não é desta comunidade.";

		erro(catchThrowable(() -> mural.post(pessoa, null, "1")), 404, conversa);
		erro(catchThrowable(() -> mural.responder(pessoa, "1", new NovaResposta("Oi", null))), 404, conversa);
		erro(catchThrowable(() -> mural.reagir(pessoa, new Reacao("post", "1", true))), 404, conversa);
		erro(catchThrowable(() -> mural.apagar(pessoa, "1")), 404, conversa);
		erro(catchThrowable(() -> mural.post(pessoa, null, "abc")), 404, conversa);
		erro(catchThrowable(() -> perfis.perfil(pessoa, null, "joao-lima-x1y2")), 404, "Este líder não está nesta comunidade.");
		// O ?comunidade= da equipe não vale para o líder.
		erro(catchThrowable(() -> mural.post(pessoa, "empresa-7", "1")), 404, conversa);
	}

	@Test
	void oLiderNaoApagaAConversaDeOutroDaComunidade() {
		when(membros.findById(7L)).thenReturn(Optional.of(membro(7, "simone-cardoso-ab12", VALE, true)));
		when(posts.findById(1L)).thenReturn(Optional.of(conversa(1, 8L, 5)));

		erro(catchThrowable(() -> mural.apagar(lider(7, "Simone Cardoso"), "1")), 403, "Só quem escreveu pode apagar esta conversa.");
	}

	@Test
	void noPrimeiroAcessoOLiderGanhaOMembroNaComunidadeDaEmpresa() {
		MembroDaComunidade criado = membro(7, "simone-cardoso-q7w2", VALE, false);
		when(membros.findById(7L)).thenReturn(Optional.empty(), Optional.of(criado));

		Inicio inicio = perfis.inicio(lider(7, "Simone Cardoso"), null);

		verify(consultas).inserirMembro(eq(7L), matches("simone-cardoso-[a-z0-9]{4}"), eq(VALE), eq("simone cardoso"), eq(AGORA));
		assertThat(inicio.comunidade().chave()).isEqualTo(VALE);
		assertThat(inicio.voce().codigo()).isEqualTo("simone-cardoso-q7w2");
		assertThat(inicio.comunidades()).isEmpty();
	}

	@Test
	void aComunidadeDoLiderAcompanhaAEmpresaDeHoje() {
		MembroDaComunidade simone = membro(7, "simone-cardoso-ab12", "aberta", true);
		when(membros.findById(7L)).thenReturn(Optional.of(simone));

		Inicio inicio = perfis.inicio(lider(7, "Simone Cardoso"), "aberta");

		assertThat(simone.getComunidade()).isEqualTo(VALE);
		assertThat(inicio.comunidade().chave()).isEqualTo(VALE);
		assertThat(simone.getBusca()).isEqualTo("simone cardoso");
	}

}
