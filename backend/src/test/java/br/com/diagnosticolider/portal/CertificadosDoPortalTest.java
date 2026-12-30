package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoDoCertificado;
import br.com.diagnosticolider.conteudos.CatalogoService.ModuloAvaliado;
import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.CertificadosDoPortal.Certificado;
import br.com.diagnosticolider.portal.CertificadosDoPortal.DaPessoa;
import br.com.diagnosticolider.portal.CertificadosDoPortal.Publico;
import br.com.diagnosticolider.portal.RegraDoCertificado.Falta;
import tools.jackson.databind.json.JsonMapper;

/** Os certificados do portal: a lista da pessoa, a emissão, a verificação pública e o que o gestor vê. */
class CertificadosDoPortalTest {

	private static final Instant AGORA = Instant.parse("2026-12-09T15:00:00Z");

	private static final String EMAIL = "simone@valenorte.example";

	private final CertificadoPortalRepository certificados = mock(CertificadoPortalRepository.class);

	private final EstadoPortalRepository estados = mock(EstadoPortalRepository.class);

	private final TentativaPortalRepository tentativas = mock(TentativaPortalRepository.class);

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final CatalogoService catalogo = mock(CatalogoService.class);

	private final PortalService portal = mock(PortalService.class);

	private final AcessoAosExclusivos acesso = mock(AcessoAosExclusivos.class);

	private final CertificadosDoPortal servico = new CertificadosDoPortal(certificados, estados, tentativas, contas,
			new AtividadeNoPortal(contas, estados, JsonMapper.builder().build()), catalogo, portal, acesso,
			new CertificadoProperties("Alê Prates", "12345678000190", " ", null, null),
			new AppProperties("https://exemplo.com/", null, null, null, null), Clock.fixed(AGORA, ZoneOffset.UTC));

	@BeforeEach
	void catalogoEEstado() {
		when(catalogo.doCertificado()).thenReturn(Map.of(
				"conversas", new ConteudoDoCertificado("conversas", "Conversas difíceis", "Trilha", List.of("Alê Prates"), 9000,
						List.of(new ModuloAvaliado(1, "Abrir a conversa"))),
				"visibilidade", new ConteudoDoCertificado("visibilidade", "Visibilidade", "Trilha", List.of(), 3600,
						List.of(new ModuloAvaliado(1, "Ser visto"), new ModuloAvaliado(2, "Ser lembrado"))),
				"palestra", new ConteudoDoCertificado("palestra", "Liderar no caos", "Palestra", List.of("Alê Prates", "Rafa Lima"), 2820,
						List.of())));
		String json = """
				{"lista":[],"progresso":{
				  "conversas":{"aula":"a3","segundos":600,"duracao":600,"quando":%d,"concluido":true,"concluidoEm":%d},
				  "visibilidade":{"aula":"a9","segundos":300,"duracao":300,"quando":%d,"concluido":true},
				  "palestra":{"aula":"a5","segundos":2820,"duracao":2820,"quando":%d,"concluido":true,"concluidoEm":%d},
				  "andando":{"aula":"a7","segundos":40,"duracao":900,"quando":%d}
				}}""".formatted(ms("2026-12-01T13:00:00Z"), ms("2026-12-01T13:00:00Z"), ms("2026-12-03T13:00:00Z"),
				ms("2026-11-28T13:00:00Z"), ms("2026-11-28T13:00:00Z"), ms("2026-12-05T13:00:00Z"));
		when(estados.findById(7L)).thenReturn(Optional.of(new EstadoPortal(7L, json, AGORA)));
		when(estados.findAllById(any())).thenReturn(List.of(new EstadoPortal(7L, json, AGORA)));
		when(tentativas.findByContaIdInOrderByTerminadaEmAscIdAsc(any())).thenReturn(List.of(
				tentativa("conversas", 1, "2026-11-30T13:00:00Z", 5, 10), tentativa("conversas", 1, "2026-12-02T13:00:00Z", 8, 10),
				tentativa("visibilidade", 1, "2026-12-02T13:00:00Z", 10, 10)));
		when(certificados.existsByCodigo(anyString())).thenReturn(false);
		when(certificados.save(any())).thenAnswer(i -> i.getArgument(0));
	}

	@Test
	void aPessoaVeOsQueGanhouEOQueFaltaNosConcluidos() {
		when(certificados.findByContaIdOrderByConcluidoEmDescIdDesc(7L)).thenReturn(List.of(emitido("antigo", "Simone C. Cardoso")));
		when(contas.findById(7L)).thenReturn(Optional.of(contaQueEscolheu("Simone C. Cardoso")));

		DaPessoa d = servico.daPessoa(pessoa(7L, "Simone"));

		assertThat(d.nome()).isEqualTo("Simone C. Cardoso");
		assertThat(d.certificados()).extracting(Certificado::conteudo, Certificado::codigo, Certificado::concluidoEm, Certificado::minutos,
				Certificado::avaliado)
			.containsExactly(
					// Cumpriu tudo com a nota 8 de 2/12, depois da conclusão de 1/12.
					tuple("conversas", null, Instant.parse("2026-12-02T13:00:00Z"), 150, true),
					tuple("palestra", null, Instant.parse("2026-11-28T13:00:00Z"), 47, false),
					tuple("antigo", "7KQ9-M2XD-4TBW", Instant.parse("2026-10-10T13:00:00Z"), 40, false));
		assertThat(d.pendentes()).singleElement().satisfies(p -> {
			assertThat(p.conteudo()).isEqualTo("visibilidade");
			assertThat(p.faltam()).containsExactly(new Falta(2, "Ser lembrado", null));
		});
	}

	@Test
	void semCertificadoAindaONomeEODaConta() {
		assertThat(servico.daPessoa(pessoa(7L, "  Simone   Cardoso ")).nome()).isEqualTo("Simone Cardoso");
	}

	@Test
	void emitirGuardaORetratoDeHojeComUmCodigoNovo() {
		when(certificados.findByContaIdAndConteudo(7L, "palestra")).thenReturn(Optional.empty());

		String codigo = servico.emitir(pessoa(7L, " Simone  Cardoso"), "palestra").codigo();

		assertThat(codigo).matches("[" + CertificadosDoPortal.ALFABETO + "]{4}-[" + CertificadosDoPortal.ALFABETO + "]{4}-["
				+ CertificadosDoPortal.ALFABETO + "]{4}");
		ArgumentCaptor<CertificadoPortal> salvo = ArgumentCaptor.forClass(CertificadoPortal.class);
		verify(certificados).save(salvo.capture());
		CertificadoPortal c = salvo.getValue();
		assertThat(c.getCodigo()).isEqualTo(codigo.replace("-", ""));
		assertThat(c.getNome()).isEqualTo("Simone Cardoso");
		assertThat(c.getConteudoNome()).isEqualTo("Liderar no caos");
		assertThat(c.getCategoria()).isEqualTo("Palestra");
		assertThat(c.getMentores()).containsExactly("Alê Prates", "Rafa Lima");
		assertThat(c.getSegundos()).isEqualTo(2820);
		assertThat(c.isAvaliado()).isFalse();
		assertThat(c.getConcluidoEm()).isEqualTo(Instant.parse("2026-11-28T13:00:00Z"));
		assertThat(c.getEmitidoEm()).isEqualTo(AGORA);
	}

	@Test
	void oProximoCertificadoSegueONomeJaCorrigido() {
		when(certificados.findByContaIdAndConteudo(7L, "conversas")).thenReturn(Optional.empty());
		when(contas.findById(7L)).thenReturn(Optional.of(contaQueEscolheu("Simone C. Cardoso")));

		servico.emitir(pessoa(7L, "simone"), "conversas");

		ArgumentCaptor<CertificadoPortal> salvo = ArgumentCaptor.forClass(CertificadoPortal.class);
		verify(certificados).save(salvo.capture());
		assertThat(salvo.getValue().getNome()).isEqualTo("Simone C. Cardoso");
		assertThat(salvo.getValue().isAvaliado()).isTrue();
	}

	@Test
	void emitirDeNovoDevolveOMesmoCodigo() {
		when(certificados.findByContaIdAndConteudo(7L, "antigo")).thenReturn(Optional.of(emitido("antigo", "Simone")));

		assertThat(servico.emitir(pessoa(7L, "Simone"), "antigo").codigo()).isEqualTo("7KQ9-M2XD-4TBW");
		verify(certificados, never()).save(any());
	}

	@Test
	void semANotaDoModuloORecusaDizOQueFalta() {
		when(certificados.findByContaIdAndConteudo(7L, "visibilidade")).thenReturn(Optional.empty());

		assertThatThrownBy(() -> servico.emitir(pessoa(7L, "Simone"), "visibilidade")).isInstanceOfSatisfying(RegraNegocioException.class,
				e -> {
					assertThat(e.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
					assertThat(e.getBody().getDetail()).isEqualTo("Falta a avaliação do módulo 2: o certificado pede nota 7,0.");
				});
		verify(certificados, never()).save(any());
	}

	@Test
	void conteudoQueNaoConcluiuOuSaiuDoPortalNaoDaCertificado() {
		when(certificados.findByContaIdAndConteudo(any(), anyString())).thenReturn(Optional.empty());

		assertThatThrownBy(() -> servico.emitir(pessoa(7L, "Simone"), "sumiu")).isInstanceOf(NaoEncontradoException.class);
		when(catalogo.doCertificado()).thenReturn(Map.of("andando",
				new ConteudoDoCertificado("andando", "Em andamento", "Trilha", List.of(), 900, List.of())));
		assertThatThrownBy(() -> servico.emitir(pessoa(7L, "Simone"), "andando")).isInstanceOfSatisfying(RegraNegocioException.class,
				e -> assertThat(e.getBody().getDetail()).isEqualTo("Termine as aulas deste conteúdo para ganhar o certificado."));
	}

	@Test
	void aVerificacaoPublicaAceitaOCodigoComoAPessoaDigitaEDizSeEDela() {
		when(certificados.findByCodigo("7KQ9M2XD4TBW")).thenReturn(Optional.of(emitido("antigo", "Simone Cardoso")));
		when(portal.pessoa("dela")).thenReturn(Optional.of(pessoa(7L, "Simone")));
		when(portal.pessoa("de outra")).thenReturn(Optional.of(pessoa(8L, "Outra")));

		Publico p = servico.publico(" 7kq9 m2xd-4tbw ", "dela");

		assertThat(p.codigo()).isEqualTo("7KQ9-M2XD-4TBW");
		assertThat(p.nome()).isEqualTo("Simone Cardoso");
		assertThat(p.endereco()).isEqualTo("https://exemplo.com/certificado/7KQ9-M2XD-4TBW");
		assertThat(p.minutos()).isEqualTo(40);
		assertThat(p.emissor().nome()).isEqualTo("Alê Prates");
		assertThat(p.emissor().cnpj()).isEqualTo("12.345.678/0001-90");
		assertThat(p.emissor().assinatura()).isNull();
		assertThat(p.seu()).isTrue();
		assertThat(servico.publico("7KQ9-M2XD-4TBW", "de outra").seu()).isFalse();
		assertThat(servico.publico("7KQ9-M2XD-4TBW", null).seu()).isFalse();
	}

	@Test
	void codigoQueNaoTemOTamanhoNemConsultaOBanco() {
		assertThatThrownBy(() -> servico.publico("7KQ9-M2XD", null)).isInstanceOf(NaoEncontradoException.class);
		verify(certificados, never()).findByCodigo(anyString());
	}

	@Test
	void aPreviaDoLinkDizQuemConcluiuOQue() {
		when(certificados.findByCodigo("7KQ9M2XD4TBW")).thenReturn(Optional.of(emitido("antigo", "Simone Cardoso")));

		assertThat(servico.tagsDaPagina("7KQ9-M2XD-4TBW"))
			.contains("<meta property=\"og:title\" content=\"Certificado: Conteúdo antigo\">")
			.contains("Simone Cardoso concluiu Conteúdo antigo no Portal do Líder em 10 de outubro de 2026. Confira a autenticidade.")
			.contains("https://exemplo.com/certificado/7KQ9-M2XD-4TBW");
		assertThat(servico.tagsDaPagina("nao-existe")).contains("Certificado do Portal do Líder").doesNotContain("Simone");
	}

	@Test
	void corrigirONomeMudaTodosOsCertificadosDaPessoa() {
		CertificadoPortal a = emitido("antigo", "simone");
		CertificadoPortal b = emitido("palestra", "simone");
		ContaPortal conta = new ContaPortal(EMAIL, "simone", "hash", AGORA);
		when(certificados.findByContaIdOrderByConcluidoEmDescIdDesc(7L)).thenReturn(List.of(a, b));
		when(contas.findById(7L)).thenReturn(Optional.of(conta));

		servico.corrigirNome(pessoa(7L, "simone"), "  Simone   Cardoso ");

		assertThat(List.of(a.getNome(), b.getNome(), conta.getNomeNoCertificado())).containsOnly("Simone Cardoso");
		assertThatThrownBy(() -> servico.corrigirNome(pessoa(7L, "simone"), " S ")).isInstanceOf(RegraNegocioException.class);
	}

	@Test
	void corrigirAntesDoPrimeiroCertificadoValeParaOsProximos() {
		ContaPortal conta = new ContaPortal(EMAIL, "simone", "hash", AGORA);
		when(contas.findById(7L)).thenReturn(Optional.of(conta));
		when(certificados.findByContaIdAndConteudo(7L, "palestra")).thenReturn(Optional.empty());

		servico.corrigirNome(pessoa(7L, "simone"), "Simone Cardoso");

		assertThat(servico.daPessoa(pessoa(7L, "simone")).nome()).isEqualTo("Simone Cardoso");
		servico.emitir(pessoa(7L, "simone"), "palestra");
		ArgumentCaptor<CertificadoPortal> salvo = ArgumentCaptor.forClass(CertificadoPortal.class);
		verify(certificados).save(salvo.capture());
		assertThat(salvo.getValue().getNome()).isEqualTo("Simone Cardoso");
	}

	@Test
	void noPapelTudoSaiEscrito() {
		when(certificados.findByCodigo("7KQ9M2XD4TBW")).thenReturn(Optional.of(emitido("antigo", "Simone Cardoso")));

		CertificadosDoPortal.NoPapel papel = servico.noPapel("7KQ9-M2XD-4TBW");

		assertThat(papel.data()).isEqualTo("10 de outubro de 2026");
		assertThat(papel.carga()).isEqualTo("40 min");
		assertThat(papel.mentores()).isEqualTo("Alê Prates");
		assertThat(papel.enderecoCurto()).isEqualTo("exemplo.com/certificado/7KQ9-M2XD-4TBW");
		assertThat(papel.qrTamanho()).isGreaterThanOrEqualTo(21);
		assertThat(papel.qrCaminho()).startsWith("M0 0h7v1h-7z");
		assertThat(papel.nomeArquivo()).isEqualTo("Certificado - Conteúdo antigo - Simone Cardoso.pdf");
	}

	@Test
	void oGestorVeEmQuaisConteudosCadaLiderGanhou() {
		ContaPortal conta = new ContaPortal(EMAIL, "Simone", "hash", AGORA);
		ReflectionTestUtils.setField(conta, "id", 7L);
		ReflectionTestUtils.setField(conta, "ativa", true);
		when(contas.findByEmailIn(any())).thenReturn(List.of(conta));
		when(certificados.findByContaIdIn(any())).thenReturn(List.of(emitido("antigo", "Simone")));

		assertThat(servico.ganhosDosEmails(List.of(" Simone@ValeNorte.example"))).containsOnlyKeys(EMAIL);
		assertThat(servico.ganhosDosEmails(List.of(EMAIL)).get(EMAIL)).containsExactlyInAnyOrder("antigo", "conversas", "palestra");
	}

	@Test
	void aCargaEOsNomesComoSaemNoPapel() {
		assertThat(CertificadosDoPortal.carga(0)).isNull();
		assertThat(CertificadosDoPortal.carga(20)).isEqualTo("1 min");
		assertThat(CertificadosDoPortal.carga(59 * 60)).isEqualTo("59 min");
		assertThat(CertificadosDoPortal.carga(3600)).isEqualTo("1h");
		assertThat(CertificadosDoPortal.carga(3900)).isEqualTo("1h05");
		assertThat(CertificadosDoPortal.carga(9000)).isEqualTo("2h30");
		assertThat(CertificadosDoPortal.juntar(List.of("Ana", "Bia", "Caio"))).isEqualTo("Ana, Bia e Caio");
		assertThat(CertificadosDoPortal.cnpj("12.345.678/0001-90")).isEqualTo("12.345.678/0001-90");
		assertThat(CertificadosDoPortal.cnpj("")).isNull();
	}

	private static PortalService.Pessoa pessoa(Long contaId, String nome) {
		return new PortalService.Pessoa(contaId, EMAIL, nome, true, false, "PLATO", "Platô", "Visibilidade", "VISIBILIDADE", false, null);
	}

	private static ContaPortal contaQueEscolheu(String nomeNoCertificado) {
		ContaPortal conta = new ContaPortal(EMAIL, "Simone", "hash", AGORA);
		conta.escolherNomeNoCertificado(nomeNoCertificado);
		return conta;
	}

	private static CertificadoPortal emitido(String conteudo, String nome) {
		return new CertificadoPortal("7KQ9M2XD4TBW", 7L, conteudo, nome, "Conteúdo antigo", "Palestra", List.of("Alê Prates"), 2400, false,
				Instant.parse("2026-10-10T13:00:00Z"), Instant.parse("2026-10-11T13:00:00Z"));
	}

	private static TentativaPortal tentativa(String conteudo, int modulo, String em, int acertos, int total) {
		Instant fim = Instant.parse(em);
		return new TentativaPortal(7L, UUID.randomUUID(), conteudo, modulo, fim.minusSeconds(120), fim, acertos, total,
				UsoNoPortal.Aparelho.CELULAR, "[]");
	}

	private static long ms(String instante) {
		return Instant.parse(instante).toEpochMilli();
	}

}
