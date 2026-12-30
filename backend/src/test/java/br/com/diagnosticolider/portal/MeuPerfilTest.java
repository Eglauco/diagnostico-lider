package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.assertj.core.api.InstanceOfAssertFactories;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.ITemplateEngine;

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.diagnostico.Respondente;
import br.com.diagnosticolider.notificacao.Correio;

/**
 * Meu perfil do Portal do Líder: o nome e o WhatsApp (com a mesma regra do diagnóstico, e o número novo
 * levado aos cadastros das empresas), a foto (só JPEG, chave nova a cada troca, servida só para a dona) e
 * a troca da senha com a senha atual (os outros aparelhos saem, este continua conectado).
 */
class MeuPerfilTest {

	private static final String EMAIL = "ana@exemplo.com";

	private static final long CONTA = 41L;

	private static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3 };

	private final PortalDaEquipeTest.Relogio relogio = new PortalDaEquipeTest.Relogio();

	/** Sem o custo do embaralhamento: o teste é sobre qual senha vale. */
	private final PasswordEncoder senhas = new PasswordEncoder() {

		@Override
		public String encode(CharSequence senha) {
			return "{teste}" + senha;
		}

		@Override
		public boolean matches(CharSequence senha, String hash) {
			return hash.equals("{teste}" + senha);
		}

	};

	/** O armazenamento na memória: o caminho de cada arquivo gravado e os bytes. */
	private final Map<String, byte[]> arquivos = new HashMap<>();

	private final Armazenamento armazenamento = new Armazenamento() {

		@Override
		public void gravar(String caminho, byte[] conteudo, String tipo) {
			arquivos.put(caminho, conteudo);
		}

		@Override
		public Optional<byte[]> ler(String caminho) {
			return Optional.ofNullable(arquivos.get(caminho));
		}

		@Override
		public void apagar(String caminho) {
			arquivos.remove(caminho);
		}

		@Override
		public String urlDireta(String caminho) {
			return "https://bucket.exemplo/" + caminho;
		}

		@Override
		public void preparar() {
		}

		@Override
		public String descricao() {
			return "memória";
		}

	};

	private final ContaPortalRepository contas = mock(ContaPortalRepository.class);

	private final AcessoPortalRepository acessos = mock(AcessoPortalRepository.class);

	private final DiagnosticoRepository diagnosticos = mock(DiagnosticoRepository.class);

	private final UsuarioRepository usuarios = mock(UsuarioRepository.class);


	private ContaPortal conta;

	private PerfilDoPortal perfis;

	private PortalService portal;

	@BeforeEach
	void montar() {
		conta = new ContaPortal(EMAIL, "Ana Souza", senhas.encode("senha-de-agora"), relogio.agora.minus(Duration.ofDays(40)));
		ReflectionTestUtils.setField(conta, "id", CONTA);
		when(contas.findById(CONTA)).thenReturn(Optional.of(conta));
		when(acessos.save(any())).thenAnswer(i -> i.getArgument(0));
		perfis = new PerfilDoPortal(contas, diagnosticos, armazenamento);
		var templates = mock(ITemplateEngine.class);
		when(templates.process(anyString(), any())).thenReturn("<p>e-mail</p>");
		portal = new PortalService(contas, mock(CodigoPortalRepository.class), acessos, mock(EstadoPortalRepository.class),
				diagnosticos, new DiagnosticoIndividual(false), usuarios, new ProtecaoPortal(relogio),
				new ProtecaoLogin(relogio), mock(MentoresDoPortal.class), mock(AcessosDosRevisores.class),
				mock(AceitesDosTermos.class), senhas, mock(Correio.class), templates, relogio,
				new AppProperties("https://exemplo.com", null, null, null, null));
	}

	private static PortalService.Pessoa ana(boolean equipe, String foto) {
		return new PortalService.Pessoa(CONTA, EMAIL, "Ana Souza", true, equipe, "PLATO", "Platô", "Visibilidade",
				"VISIBILIDADE", false, foto);
	}

	private static PortalService.Pessoa ana() {
		return ana(false, null);
	}

	/** O diagnóstico mais recente de Ana, com este WhatsApp (como o banco guarda: com o 55 do país). */
	private void diagnosticoCom(String whatsapp) {
		var d = mock(Diagnostico.class);
		when(d.getRespondente()).thenReturn(Respondente.de("Ana Souza", EMAIL, whatsapp, null));
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(d));
	}

	/** Recusa com o status (pelo número: o 422 tem dois nomes no Spring) e, se dado, a mensagem no campo. */
	private static void recusa(ThrowingCallable acao, HttpStatus status, String campo) {
		assertThatThrownBy(acao).isInstanceOfSatisfying(RegraNegocioException.class, e -> {
			assertThat(e.getStatusCode().value()).isEqualTo(status.value());
			if (campo != null) {
				assertThat(e.getBody().getProperties()).extractingByKey("campos")
					.asInstanceOf(InstanceOfAssertFactories.MAP)
					.containsKey(campo);
			}
		});
	}

	// ------------------------------------------------------------------ o nome e o WhatsApp

	@Test
	void semPerfilSalvoAPaginaSugereOWhatsappDoDiagnostico() {
		diagnosticoCom("(11) 98765-4321");

		var perfil = perfis.perfil(ana());

		assertThat(perfil.nome()).isEqualTo("Ana Souza");
		assertThat(perfil.email()).isEqualTo(EMAIL);
		assertThat(perfil.whatsapp()).isEqualTo("(11) 98765-4321");
		assertThat(perfil.whatsappSugerido()).isTrue();
		assertThat(perfil.foto()).isNull();
	}

	@Test
	void salvaONomeSemEspacosSobrandoEOWhatsappSoComOsDigitos() {
		var salvo = perfis.salvarDados(ana(), "  Ana   Paula  Souza ", "(21) 99876-5432");

		assertThat(conta.getNome()).isEqualTo("Ana Paula Souza");
		assertThat(conta.getWhatsapp()).isEqualTo("21998765432");
		assertThat(salvo.perfil().whatsapp()).isEqualTo("(21) 99876-5432");
		assertThat(salvo.perfil().whatsappSugerido()).isFalse();
		// O topo do portal já mostra o nome novo.
		assertThat(salvo.pessoa().nome()).isEqualTo("Ana Paula Souza");
	}

	@Test
	void oWhatsappDoDiagnosticoDaEmpresaNaoViraSugestao() {
		// O link da empresa não pede WhatsApp; um número antigo de lá também não entra no portal.
		var daEmpresa = mock(Diagnostico.class);
		when(daEmpresa.getEmpresa()).thenReturn(mock(br.com.diagnosticolider.empresa.Empresa.class));
		when(daEmpresa.getRespondente()).thenReturn(Respondente.de("Ana Souza", EMAIL, "11987654321", null));
		when(diagnosticos.concluidosDoEmail(EMAIL)).thenReturn(List.of(daEmpresa));

		var perfil = perfis.perfil(ana());

		assertThat(perfil.whatsapp()).isEmpty();
		assertThat(perfil.whatsappSugerido()).isFalse();
	}

	@Test
	void tirarONumeroFicaVazioENaoVoltaASugestao() {
		diagnosticoCom("5511987654321");

		var salvo = perfis.salvarDados(ana(), "Ana Souza", "");

		assertThat(conta.getWhatsapp()).isEmpty();
		assertThat(salvo.perfil().whatsapp()).isEmpty();
		assertThat(perfis.perfil(ana()).whatsapp()).isEmpty();
	}

	@Test
	void recusaNomeCurtoEWhatsappErradoNoCampoCerto() {
		recusa(() -> perfis.salvarDados(ana(), " A ", "(11) 98765-4321"), HttpStatus.UNPROCESSABLE_CONTENT, "nome");
		recusa(() -> perfis.salvarDados(ana(), "Suporte Liderança", "(11) 98765-4321"), HttpStatus.UNPROCESSABLE_CONTENT, "nome");
		recusa(() -> perfis.salvarDados(ana(), "Ana", "(20) 98765-4321"), HttpStatus.UNPROCESSABLE_CONTENT, "whatsapp");
		recusa(() -> perfis.salvarDados(ana(), "Ana", "(11) 8765-432"), HttpStatus.UNPROCESSABLE_CONTENT, "whatsapp");
		assertThat(conta.getNome()).isEqualTo("Ana Souza");
		assertThat(conta.getWhatsapp()).isNull();
	}

	// ------------------------------------------------------------------ a foto

	@Test
	void aFotoGanhaUmaChaveNovaEADeAntesSai() {
		var primeira = perfis.trocarFoto(ana(), Map.of(128, JPEG, 480, JPEG));
		String chave1 = conta.getFoto();
		assertThat(chave1).matches("[0-9a-f]{16}");
		assertThat(arquivos).containsOnlyKeys("portal/contas/41/foto-" + chave1 + "-128.jpg",
				"portal/contas/41/foto-" + chave1 + "-480.jpg");
		assertThat(primeira.perfil().foto().pequena()).isEqualTo("/api/portal/perfil/foto/" + chave1 + "/128.jpg");
		assertThat(primeira.perfil().foto().grande()).isEqualTo("/api/portal/perfil/foto/" + chave1 + "/480.jpg");
		assertThat(primeira.pessoa().foto()).isEqualTo(chave1);

		perfis.trocarFoto(ana(false, chave1), Map.of(128, JPEG, 480, JPEG));
		String chave2 = conta.getFoto();

		assertThat(chave2).isNotEqualTo(chave1);
		assertThat(arquivos).containsOnlyKeys("portal/contas/41/foto-" + chave2 + "-128.jpg",
				"portal/contas/41/foto-" + chave2 + "-480.jpg");
	}

	@Test
	void soAceitaAsDuasLargurasEmJpeg() {
		byte[] png = { (byte) 0x89, 'P', 'N', 'G' };
		recusa(() -> perfis.trocarFoto(ana(), Map.of(128, JPEG)), HttpStatus.UNPROCESSABLE_CONTENT, null);
		recusa(() -> perfis.trocarFoto(ana(), Map.of(128, JPEG, 480, png)), HttpStatus.UNPROCESSABLE_CONTENT, null);
		recusa(() -> perfis.trocarFoto(ana(), Map.of(128, JPEG, 480, new byte[PerfilDoPortal.MAXIMO_FOTO + 1])),
				HttpStatus.CONTENT_TOO_LARGE, null);
		assertThat(arquivos).isEmpty();
		assertThat(conta.getFoto()).isNull();
	}

	@Test
	void tirarAFotoApagaOsArquivos() {
		perfis.trocarFoto(ana(), Map.of(128, JPEG, 480, JPEG));

		var salvo = perfis.tirarFoto(ana(false, conta.getFoto()));

		assertThat(conta.getFoto()).isNull();
		assertThat(arquivos).isEmpty();
		assertThat(salvo.perfil().foto()).isNull();
		assertThat(salvo.pessoa().foto()).isNull();
	}

	@Test
	void aFotoSoSaiParaADonaComAChaveAtual() {
		perfis.trocarFoto(ana(), Map.of(128, JPEG, 480, JPEG));
		String chave = conta.getFoto();

		assertThat(perfis.foto(ana(false, chave), chave, 128)).contains(JPEG);
		// Outra pessoa (a chave dela é outra), uma chave antiga, uma largura que não existe.
		assertThat(perfis.foto(ana(false, "0123456789abcdef"), chave, 128)).isEmpty();
		assertThat(perfis.foto(ana(false, chave), "0123456789abcdef", 128)).isEmpty();
		assertThat(perfis.foto(ana(false, chave), chave, 1920)).isEmpty();
		assertThat(perfis.foto(ana(false, "../../segredo"), "../../segredo", 128)).isEmpty();
	}

	// ------------------------------------------------------------------ a senha

	@Test
	void trocarASenhaTiraOsOutrosAparelhosEDeixaEsteConectado() {
		var outroAparelho = new AcessoPortal(CONTA, PortalService.hash("token-do-celular"), relogio.agora.minus(Duration.ofDays(2)),
				PortalService.LEMBRAR, "celular");
		var esteAparelho = new AcessoPortal(CONTA, PortalService.hash("token-deste"), relogio.agora.minus(Duration.ofDays(1)),
				PortalService.LEMBRAR, "computador");
		when(acessos.findByTokenHash(PortalService.hash("token-do-celular"))).thenReturn(Optional.of(outroAparelho));
		when(acessos.findByTokenHash(PortalService.hash("token-deste"))).thenReturn(Optional.of(esteAparelho));
		relogio.agora = relogio.agora.plusSeconds(60);

		var entrada = portal.trocarSenha(ana(), "senha-de-agora", "uma senha nova", "10.0.0.1", "computador", "token-deste");

		assertThat(senhas.matches("uma senha nova", conta.getSenhaHash())).isTrue();
		assertThat(conta.getCredenciaisEm()).isEqualTo(relogio.agora);
		// O acesso de antes deste aparelho saiu; o novo vale.
		assertThat(esteAparelho.valido(relogio.agora)).isFalse();
		var novo = ArgumentCaptor.forClass(AcessoPortal.class);
		verify(acessos).save(novo.capture());
		when(acessos.findByTokenHash(PortalService.hash(entrada.token()))).thenReturn(Optional.of(novo.getValue()));
		assertThat(portal.pessoa(entrada.token())).isPresent();
		// O celular, conectado antes da troca, saiu.
		assertThat(portal.pessoa("token-do-celular")).isEmpty();
	}

	@Test
	void aSenhaAtualErradaNaoTrocaEContaNoFreio() {
		for (int i = 0; i < ProtecaoPortal.ERROS_POR_EMAIL; i++) {
			recusa(() -> portal.trocarSenha(ana(), "outra-senha", "uma senha nova", "10.0.0.1", "computador", "token"),
					HttpStatus.UNPROCESSABLE_CONTENT, "senhaAtual");
		}

		recusa(() -> portal.trocarSenha(ana(), "senha-de-agora", "uma senha nova", "10.0.0.1", "computador", "token"),
				HttpStatus.TOO_MANY_REQUESTS, null);
		assertThat(senhas.matches("senha-de-agora", conta.getSenhaHash())).isTrue();
	}

	@Test
	void aSenhaNovaSegueAsRegrasEPrecisaSerOutra() {
		recusa(() -> portal.trocarSenha(ana(), "senha-de-agora", "curta", "10.0.0.1", "computador", "token"),
				HttpStatus.UNPROCESSABLE_CONTENT, "novaSenha");
		recusa(() -> portal.trocarSenha(ana(), "senha-de-agora", "senha-de-agora", "10.0.0.1", "computador", "token"),
				HttpStatus.UNPROCESSABLE_CONTENT, "novaSenha");
		assertThat(senhas.matches("senha-de-agora", conta.getSenhaHash())).isTrue();
	}

	@Test
	void aEquipeTrocaASenhaNoPainel() {
		recusa(() -> portal.trocarSenha(ana(true, null), "senha-de-agora", "uma senha nova", "10.0.0.1", "computador", "token"),
				HttpStatus.CONFLICT, null);
		assertThat(senhas.matches("senha-de-agora", conta.getSenhaHash())).isTrue();
	}

}
