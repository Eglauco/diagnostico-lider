package br.com.diagnosticolider.portal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.campanha.LinksDaEmpresa;
import br.com.diagnosticolider.compartilhado.Emails;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoDimensao;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.diagnostico.StatusDiagnostico;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * O Portal do Líder: uma conta por e-mail, com senha. Tem acesso quem concluiu o diagnóstico com
 * aquele e-mail, quem está na lista de gestores de alguma empresa e a equipe do painel. O primeiro
 * acesso e o "esqueci a senha" pedem um código de 6 dígitos no e-mail, então só quem recebe e-mail
 * naquele endereço cria ou retoma a conta. O aparelho fica conectado por 30 dias desde o último uso.
 * Os papéis (líder, gestor, equipe) e o que vem do diagnóstico (faixa, dimensão mais fraca) saem a
 * cada chamada: tirar alguém da lista de gestores tira o papel na hora.
 */
@Service
public class PortalService {

	private static final Logger log = LoggerFactory.getLogger(PortalService.class);

	public static final Duration LEMBRAR = Duration.ofDays(30);

	static final Duration VALIDADE_CODIGO = Duration.ofMinutes(10);

	/** O prazo de 30 dias é estendido no máximo uma vez por hora (evita gravar a cada chamada). */
	static final Duration RENOVAR_A_CADA = Duration.ofHours(1);

	static final int TENTATIVAS = 5;

	static final int SENHA_MINIMA = 8;

	static final int SENHA_MAXIMA = 128;

	static final int ESTADO_MAXIMO = 60_000;

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final SecureRandom ALEATORIO = new SecureRandom();

	/** Quem está no portal neste aparelho. */
	public record Pessoa(Long contaId, String email, String nome, boolean lider, boolean gestor, boolean equipe,
			String faixa, String faixaTitulo, String dimensaoFraca, List<EmpresaAcompanhada> empresas, boolean renovado) {
	}

	/** Uma empresa que o gestor acompanha (codigo: o da página do RH, /portal-gestor/{codigo}). */
	public record EmpresaAcompanhada(String nome, String codigo) {
	}

	/** Entrou: o token vai no cookie (só o hash fica no banco). */
	public record Entrada(String token, Pessoa pessoa) {
	}

	/** O convite do fim do diagnóstico: o e-mail e o nome já vêm preenchidos. */
	public record Convite(String email, String nome, boolean temConta) {
	}

	private final ContaPortalRepository contas;

	private final CodigoPortalRepository codigos;

	private final AcessoPortalRepository acessos;

	private final EstadoPortalRepository estados;

	private final DiagnosticoRepository diagnosticos;

	private final EmpresaRepository empresas;

	private final UsuarioRepository usuarios;

	private final LinksDaEmpresa links;

	private final ProtecaoPortal protecao;

	private final PasswordEncoder senhas;

	private final Correio correio;

	private final ITemplateEngine templates;

	private final Clock clock;

	private final String urlPublica;

	/** Para quem não tem conta a conferência leva o mesmo tempo: a resposta não revela quem tem acesso. */
	private final String hashDeMentira;

	PortalService(ContaPortalRepository contas, CodigoPortalRepository codigos, AcessoPortalRepository acessos,
			EstadoPortalRepository estados, DiagnosticoRepository diagnosticos, EmpresaRepository empresas,
			UsuarioRepository usuarios, LinksDaEmpresa links, ProtecaoPortal protecao, PasswordEncoder senhas,
			Correio correio, ITemplateEngine templates, Clock clock, AppProperties propriedades) {
		this.contas = contas;
		this.codigos = codigos;
		this.acessos = acessos;
		this.estados = estados;
		this.diagnosticos = diagnosticos;
		this.empresas = empresas;
		this.usuarios = usuarios;
		this.links = links;
		this.protecao = protecao;
		this.senhas = senhas;
		this.correio = correio;
		this.templates = templates;
		this.clock = clock;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
		this.hashDeMentira = senhas.encode(UUID.randomUUID().toString());
	}

	// ------------------------------------------------------------------ código por e-mail

	/**
	 * Manda o código de 6 dígitos. No cadastro, só se o e-mail tem acesso (diagnóstico concluído,
	 * gestor ou equipe); para quem não tem, responde igual e não manda nada. Quem já tem conta é
	 * avisado (para entrar com a senha). No "esqueci a senha", só se a conta existe, sem revelar.
	 */
	@Transactional
	public void pedirCodigo(String bruto, FinalidadeCodigo finalidade, String ip) {
		String email = normalizar(bruto);
		Emails.problema(email).ifPresent(problema -> {
			throw RegraNegocioException.comStatus(HttpStatus.BAD_REQUEST, problema);
		});
		protecao.bloqueioDePedido(email, ip).ifPresent(espera -> {
			throw bloqueado(espera, "Você já pediu alguns códigos: confira a caixa de entrada e o spam.");
		});
		if (!correio.ativo()) {
			throw RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE,
					"O envio de e-mail está desligado neste servidor, então o código não tem como chegar.");
		}
		boolean temConta = contas.existsByEmail(email);
		if (finalidade == FinalidadeCodigo.CADASTRO && temConta) {
			throw RegraNegocioException.conflito(
					"Você já tem uma conta com este e-mail. Entre com a sua senha ou use \"Esqueci a senha\".");
		}
		protecao.pediu(email, ip);
		boolean pode = finalidade == FinalidadeCodigo.CADASTRO ? temAcesso(email) : temConta;
		if (!pode) {
			log.info("Código do portal ({}) pedido para um e-mail sem acesso.", finalidade);
			return;
		}
		Instant agora = clock.instant();
		String codigo = "%06d".formatted(ALEATORIO.nextInt(1_000_000));
		codigos.save(new CodigoPortal(email, finalidade, hash(codigo), agora, agora.plus(VALIDADE_CODIGO)));
		var modelo = new CodigoPortalEmail(codigo, finalidade == FinalidadeCodigo.CADASTRO, "10 minutos",
				urlPublica + "/portal-lider");
		enviar(email, codigo + " é o seu código do Portal do Líder", modelo);
	}

	// ------------------------------------------------------------------ criar, entrar, trocar a senha

	/** O primeiro acesso: o código do e-mail, o nome e a senha. Já sai conectado. */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada criarConta(String bruto, String codigoDigitado, String senha, String nomeBruto, String ip,
			String aparelho) {
		String email = normalizar(bruto);
		String nome = nomeBruto == null ? "" : nomeBruto.strip().replaceAll("\\s+", " ");
		if (nome.length() < 2 || nome.length() > 120) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_ENTITY, "Digite o seu nome.");
		}
		validarSenha(senha);
		CodigoPortal c = conferirCodigo(email, FinalidadeCodigo.CADASTRO, codigoDigitado, ip);
		if (contas.existsByEmail(email)) {
			throw RegraNegocioException.conflito(
					"Você já tem uma conta com este e-mail. Entre com a sua senha.");
		}
		if (!temAcesso(email)) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "Este e-mail não tem acesso ao Portal do Líder.");
		}
		Instant agora = clock.instant();
		c.usar(agora);
		ContaPortal conta = contas.save(new ContaPortal(email, nome, senhas.encode(senha), agora));
		return criarAcesso(conta, aparelho, agora);
	}

	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada entrar(String bruto, String senha, String ip, String aparelho) {
		String email = normalizar(bruto);
		protecao.bloqueioDeTentativa(email, ip).ifPresent(espera -> {
			throw bloqueado(espera, "Muitas tentativas de entrar.");
		});
		ContaPortal conta = contas.findByEmail(email).filter(ContaPortal::isAtiva).orElse(null);
		String digitada = senha == null ? "" : senha;
		boolean confere = senhas.matches(digitada, conta == null ? hashDeMentira : conta.getSenhaHash());
		if (conta == null || !confere) {
			protecao.errou(email, ip);
			throw naoEntrou("E-mail ou senha incorretos. Confira os dois ou use \"Esqueci a senha\".");
		}
		protecao.acertou(email);
		return criarAcesso(conta, aparelho, clock.instant());
	}

	/** Esqueci a senha: o código do e-mail e a senha nova. Os outros aparelhos saem; este fica conectado. */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada redefinirSenha(String bruto, String codigoDigitado, String senha, String ip, String aparelho) {
		String email = normalizar(bruto);
		validarSenha(senha);
		CodigoPortal c = conferirCodigo(email, FinalidadeCodigo.SENHA, codigoDigitado, ip);
		ContaPortal conta = contas.findByEmail(email)
			.filter(ContaPortal::isAtiva)
			.orElseThrow(() -> naoEntrou("Este código venceu ou já foi usado. Peça um novo."));
		Instant agora = clock.instant();
		c.usar(agora);
		conta.trocarSenha(senhas.encode(senha), agora);
		protecao.acertou(email);
		return criarAcesso(conta, aparelho, agora);
	}

	private CodigoPortal conferirCodigo(String email, FinalidadeCodigo finalidade, String digitado, String ip) {
		protecao.bloqueioDeTentativa(email, ip).ifPresent(espera -> {
			throw bloqueado(espera, "Muitas tentativas erradas.");
		});
		String codigo = digitado == null ? "" : digitado.replaceAll("\\D", "");
		Instant agora = clock.instant();
		CodigoPortal c = codigos.findFirstByEmailAndFinalidadeOrderByCriadoEmDescIdDesc(email, finalidade)
			.filter(x -> x.valido(agora, TENTATIVAS))
			.orElseThrow(() -> naoEntrou("Este código venceu ou já foi usado. Peça um novo."));
		if (!MessageDigest.isEqual(hash(codigo).getBytes(StandardCharsets.UTF_8),
				c.getCodigoHash().getBytes(StandardCharsets.UTF_8))) {
			c.errou();
			protecao.errou(email, ip);
			int restam = TENTATIVAS - c.getTentativas();
			throw naoEntrou(restam <= 0 ? "Código incorreto, e as tentativas deste código acabaram. Peça um novo."
					: "Código incorreto. Confira os 6 números do e-mail mais recente%s.".formatted(
							restam == 1 ? " (resta 1 tentativa)" : ""));
		}
		return c;
	}

	private Entrada criarAcesso(ContaPortal conta, String aparelho, Instant agora) {
		String token = tokenAleatorio();
		acessos.save(new AcessoPortal(conta.getId(), hash(token), agora, LEMBRAR, aparelho));
		conta.acessou(agora);
		return new Entrada(token, pessoaDe(conta, true));
	}

	// ------------------------------------------------------------------ sessão

	/** Quem está neste aparelho, se o acesso ainda vale (não venceu, não saiu, não trocou a senha depois). */
	@Transactional
	public Optional<Pessoa> pessoa(String token) {
		if (token == null || token.isBlank()) {
			return Optional.empty();
		}
		Instant agora = clock.instant();
		AcessoPortal acesso = acessos.findByTokenHash(hash(token)).filter(a -> a.valido(agora)).orElse(null);
		if (acesso == null) {
			return Optional.empty();
		}
		ContaPortal conta = contas.findById(acesso.getContaId()).filter(ContaPortal::isAtiva).orElse(null);
		if (conta == null || conta.getCredenciaisEm().isAfter(acesso.getCriadoEm())) {
			return Optional.empty();
		}
		boolean renovado = acesso.usar(agora, LEMBRAR, RENOVAR_A_CADA);
		if (renovado) {
			conta.acessou(agora);
		}
		return Optional.of(pessoaDe(conta, renovado));
	}

	@Transactional
	public void sair(String token) {
		if (token != null && !token.isBlank()) {
			acessos.findByTokenHash(hash(token)).ifPresent(a -> a.encerrar(clock.instant()));
		}
	}

	// ------------------------------------------------------------------ o que a pessoa faz no portal

	@Transactional(readOnly = true)
	public String estado(Pessoa pessoa) {
		return estados.findById(pessoa.contaId()).map(EstadoPortal::getDados).orElse(null);
	}

	@Transactional
	public void salvarEstado(Pessoa pessoa, String dados) {
		if (dados == null || dados.length() > ESTADO_MAXIMO || !dados.strip().startsWith("{")) {
			throw RegraNegocioException.comStatus(HttpStatus.BAD_REQUEST, "Não deu para guardar o que você fez no portal.");
		}
		Instant agora = clock.instant();
		estados.findById(pessoa.contaId())
			.ifPresentOrElse(e -> e.atualizar(dados, agora), () -> estados.save(new EstadoPortal(pessoa.contaId(), dados, agora)));
	}

	// ------------------------------------------------------------------ convite do fim do diagnóstico

	/** O e-mail e o nome do diagnóstico concluído (o id é a chave do resultado), e se já tem conta. */
	@Transactional(readOnly = true)
	public Convite convite(UUID diagnosticoId) {
		Diagnostico d = diagnosticos.findById(diagnosticoId)
			.filter(x -> x.getStatus() == StatusDiagnostico.CONCLUIDO)
			.orElseThrow(() -> new NaoEncontradoException("Diagnóstico não encontrado."));
		String email = normalizar(d.getRespondente().getEmail());
		return new Convite(email, d.getRespondente().getNome(), contas.existsByEmail(email));
	}

	// ------------------------------------------------------------------ apoio

	private boolean temAcesso(String email) {
		return diagnosticos.concluiuComEmail(email) || !empresas.dosGestores(email).isEmpty()
				|| usuarios.findByEmailIgnoreCase(email).filter(Usuario::isAtivo).isPresent();
	}

	/** Os papéis e o que vem do diagnóstico mais recente (o que não foi trocado por outra resposta). */
	private Pessoa pessoaDe(ContaPortal conta, boolean renovado) {
		String email = conta.getEmail();
		List<Diagnostico> feitos = diagnosticos.concluidosDoEmail(email);
		Diagnostico ultimo = feitos.stream()
			.filter(d -> d.getSubstituidoPor() == null)
			.findFirst()
			.orElse(feitos.isEmpty() ? null : feitos.getFirst());
		String faixa = null;
		String faixaTitulo = null;
		String dimensaoFraca = null;
		if (ultimo != null && ultimo.getFaixa() != null) {
			faixa = ultimo.getFaixa().getCodigo();
			faixaTitulo = ultimo.getFaixa().getTitulo();
			dimensaoFraca = ultimo.dimensoesOrdenadas()
				.stream()
				.min(Comparator.comparingInt(DiagnosticoDimensao::getPontuacao))
				.map(d -> d.getDimensao().getNome())
				.orElse(null);
		}
		List<Empresa> acompanha = empresas.dosGestores(email);
		Map<Long, String> codigosDosLinks = acompanha.isEmpty() ? Map.of()
				: links.codigos(acompanha.stream().map(Empresa::getId).toList());
		List<EmpresaAcompanhada> lista = acompanha.stream()
			.map(e -> new EmpresaAcompanhada(e.getNome(), codigosDosLinks.get(e.getId())))
			.toList();
		boolean equipe = usuarios.findByEmailIgnoreCase(email).filter(Usuario::isAtivo).isPresent();
		return new Pessoa(conta.getId(), email, conta.getNome(), !feitos.isEmpty(), !lista.isEmpty(), equipe, faixa,
				faixaTitulo, dimensaoFraca, lista, renovado);
	}

	private static void validarSenha(String senha) {
		if (senha == null || senha.length() < SENHA_MINIMA) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_ENTITY,
					"A senha precisa de pelo menos %d caracteres.".formatted(SENHA_MINIMA));
		}
		if (senha.length() > SENHA_MAXIMA) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_ENTITY,
					"A senha pode ter no máximo %d caracteres.".formatted(SENHA_MAXIMA));
		}
	}

	private void enviar(String email, String assunto, CodigoPortalEmail modelo) {
		var contexto = new Context(PT_BR);
		contexto.setVariable("a", modelo);
		String html = templates.process("email/acesso-portal", contexto);
		try {
			correio.enviar(new EmailSender.Mensagem(email, assunto, html, List.of()),
					new Correio.Origem(EmailEnviado.Tipo.ACESSO_PORTAL, null, null, null));
		}
		catch (EmailSender.FalhaEnvio e) {
			throw RegraNegocioException.comStatus(HttpStatus.BAD_GATEWAY,
					"O e-mail não saiu agora (" + e.getMessage() + "). Tente de novo em instantes.");
		}
	}

	static String normalizar(String email) {
		return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
	}

	private static String tokenAleatorio() {
		byte[] bytes = new byte[32];
		ALEATORIO.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	static String hash(String valor) {
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(valor.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	private static RegraNegocioException naoEntrou(String mensagem) {
		return RegraNegocioException.comStatus(HttpStatus.UNAUTHORIZED, mensagem);
	}

	private static RegraNegocioException bloqueado(Duration espera, String motivo) {
		long minutos = Math.max(1, (espera.toSeconds() + 59) / 60);
		var erro = RegraNegocioException.comStatus(HttpStatus.TOO_MANY_REQUESTS,
				"%s Tente de novo em %d %s.".formatted(motivo, minutos, minutos == 1 ? "minuto" : "minutos"));
		erro.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(espera.toSeconds()));
		return erro;
	}

}
