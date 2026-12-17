package br.com.diagnosticolider.comunidade;

import static br.com.diagnosticolider.comunidade.DadosDeTeste.AGORA;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.VALE;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.erro;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.lider;
import static br.com.diagnosticolider.comunidade.DadosDeTeste.membro;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Cargo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Inicio;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilDoLider;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilPedido;
import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cartao;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.portal.RankingDoPortal;

/** O perfil na comunidade: o que o líder escreve, conferido, a cor e o endereço de cada um e os certificados de quem quis mostrar. */
class PerfisDaComunidadeTest {

	private final MembroDaComunidadeRepository membros = mock(MembroDaComunidadeRepository.class);

	private final ConsultasDaComunidade consultas = mock(ConsultasDaComunidade.class);

	private final RankingDoPortal ranking = mock(RankingDoPortal.class);

	private final CertificadosDoPortal certificados = mock(CertificadosDoPortal.class);

	private final PerfilDoPortal fotos = mock(PerfilDoPortal.class);

	private final EntradaNaComunidade entrada = new EntradaNaComunidade(membros, consultas, ranking, mock(EmpresaRepository.class),
			Clock.fixed(AGORA, ZoneOffset.UTC));

	private final PerfisDaComunidade perfis = new PerfisDaComunidade(entrada, new CartoesDaComunidade(consultas), consultas, membros,
			mock(PostDaComunidadeRepository.class), mock(EmpresaRepository.class), certificados, fotos, mock(CatalogoService.class));

	private final MembroDaComunidade simone = membro(7, "simone-cardoso-ab12", VALE, true);

	@BeforeEach
	void simoneNaValeNorte() {
		Empresa vale = mock(Empresa.class);
		when(vale.getId()).thenReturn(12L);
		when(vale.getNome()).thenReturn("Vale Norte");
		when(ranking.empresaDoLider(anyString())).thenReturn(vale);
		when(membros.findById(7L)).thenReturn(Optional.of(simone));
	}

	@Test
	void aCorEADoFrontEOCodigoEONomeSemAcentoComQuatroLetras() {
		// Os mesmos valores da conta do front (dados-da-comunidade.ts) sobre o código.
		assertThat(RegrasDaComunidade.cor("juliana-rocha-k3f9")).isEqualTo("#2f6e62");
		assertThat(RegrasDaComunidade.cor("lider-zzzz")).isEqualTo("#6f4a86");
		assertThat(RegrasDaComunidade.cor("ana-paula-moreira-0x9q")).isEqualTo("#6b5a2a");
		assertThat(RegrasDaComunidade.cor("Juliana Rocha")).isEqualTo("#85553a");

		assertThat(RegrasDaComunidade.novoCodigo("Patrícia Gomes D'Ávila")).matches("patricia-gomes-d-avila-[a-z0-9]{4}");
		assertThat(RegrasDaComunidade.novoCodigo("  ")).matches("lider-[a-z0-9]{4}");
	}

	@Test
	void salvaOPerfilSemRepetirTemasEAtualizaABusca() {
		Inicio inicio = perfis.salvarPerfil(lider(7, "Simone Cardoso"), new PerfilPedido("  Coordenadora de   logística ", "Sobre mim.",
				List.of("Feedback", " feedback ", "Escala de turnos", ""), List.of(new Cargo(" Coordenadora ", 2024, null, " Equipe de 14 ")),
				"primeira", true));

		assertThat(inicio.meuPerfil().linha()).isEqualTo("Coordenadora de logística");
		assertThat(inicio.meuPerfil().temas()).containsExactly("Feedback", "Escala de turnos");
		assertThat(inicio.meuPerfil().trajetoria()).containsExactly(new Cargo("Coordenadora", 2024, null, "Equipe de 14"));
		assertThat(inicio.meuPerfil().momento()).isEqualTo("primeira");
		assertThat(inicio.meuPerfil().mostrarCertificados()).isTrue();
		assertThat(inicio.voce().linha()).isEqualTo("Coordenadora de logística");
		assertThat(simone.getBusca()).isEqualTo("simone cardoso coordenadora de logistica feedback escala de turnos");
	}

	@Test
	void oPerfilConfereCadaCampo() {
		var pessoa = lider(7, "Simone Cardoso");

		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("x".repeat(121), List.of(), List.of(), null))), 422,
				"A linha do perfil pode ter até 120 caracteres.");
		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("", List.of("a", "b", "c", "d", "e", "f"), List.of(), null))), 422,
				"Escolha até 5 temas.");
		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("", List.of("x".repeat(41)), List.of(), null))), 422,
				"Cada tema pode ter até 40 caracteres.");
		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("", List.of(), List.of(new Cargo("Gerente", 2027, null, null)), null))),
				422, "Escreva o ano em que você começou em cada cargo, de 1950 até hoje.");
		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("", List.of(), List.of(new Cargo("Gerente", 2020, 2019, null)), null))),
				422, "O ano de saída vem depois do ano de início e vai até hoje.");
		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("", List.of(), List.of(new Cargo(" ", 2020, null, null)), null))), 422,
				"Escreva o nome de cada cargo.");
		erro(catchThrowable(() -> perfis.salvarPerfil(pessoa, pedido("", List.of(), List.of(), "diretoria"))), 422,
				"Escolha um dos momentos de liderança.");
		assertThat(simone.getLinha()).isEmpty();
	}

	@Test
	void osCertificadosSoAparecemParaOsColegasSeOLiderQuiser() {
		MembroDaComunidade juliana = membro(8, "juliana-rocha-k3f9", VALE, true);
		when(membros.findByCodigo("juliana-rocha-k3f9")).thenReturn(Optional.of(juliana));
		when(membros.findByCodigo("simone-cardoso-ab12")).thenReturn(Optional.of(simone));
		when(consultas.cartoes(any())).thenReturn(Map.of(8L, new Cartao(8L, "juliana-rocha-k3f9", "Juliana Rocha", "", null, null), 7L,
				new Cartao(7L, "simone-cardoso-ab12", "Simone Cardoso", "", null, null)));
		when(certificados.emitidosDaConta(7L))
			.thenReturn(List.of(new CertificadosDoPortal.NoPerfil("feedback-que-move", "Feedback que move", AGORA)));

		PerfilDoLider daJuliana = perfis.perfil(lider(7, "Simone Cardoso"), null, "juliana-rocha-k3f9");
		PerfilDoLider meu = perfis.perfil(lider(7, "Simone Cardoso"), null, "simone-cardoso-ab12");

		assertThat(daJuliana.certificados()).isNull();
		assertThat(daJuliana.empresa()).isEqualTo("Vale Norte");
		verify(certificados, never()).emitidosDaConta(8L);
		// Você sempre vê os seus, mesmo sem mostrar aos colegas.
		assertThat(meu.certificados()).extracting(ComunidadeDtos.Certificado::nome).containsExactly("Feedback que move");
	}

	private static PerfilPedido pedido(String linha, List<String> temas, List<Cargo> trajetoria, String momento) {
		return new PerfilPedido(linha, "", temas, trajetoria, momento, false);
	}

}
