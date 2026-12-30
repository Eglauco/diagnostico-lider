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
import java.util.Objects;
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

import br.com.diagnosticolider.acesso.ProtecaoLogin;
import br.com.diagnosticolider.acesso.Usuario;
import br.com.diagnosticolider.acesso.UsuarioRepository;
import br.com.diagnosticolider.compartilhado.Emails;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.NomeDePessoa;
import br.com.diagnosticolider.compartilhado.PalavrasOfensivas;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoDimensao;
import br.com.diagnosticolider.diagnostico.DiagnosticoIndividual;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.diagnostico.StatusDiagnostico;
import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailSender;

/**
 * O Portal do Líder: uma conta por e-mail, com senha. O cadastro é direto, no app (desde 21/12/2026) e no site (desde 30/12/2026): qualquer
 * pessoa cria a conta dela. Com o diagnóstico individual ligado (DiagnosticoIndividual), o site só aceita quem o concluiu com aquele e-mail.
 * O diagnóstico de uma empresa nunca teve a ver com a conta: é só um diagnóstico, dela, e o gestor só recebe os e-mails da avaliação. O
 * primeiro acesso e o "esqueci a senha" pedem um código de 6 dígitos no e-mail, então só quem recebe e-mail
 * naquele endereço cria ou retoma a conta. A equipe do painel não cria acesso nem troca a senha
 * aqui: entra com o e-mail e a senha do painel (a conta do portal nasce no primeiro acesso), e
 * trocar a senha no painel (ou desativar a pessoa) tira os aparelhos dela do portal também.
 * O aparelho fica conectado por 30 dias desde o último uso. Os papéis (líder, equipe) e o que vem do diagnóstico
 * (faixa, dimensão mais fraca) saem a cada chamada.
 */
@Service
public class PortalService {

	private static final Logger log = LoggerFactory.getLogger(PortalService.class);

	public static final Duration LEMBRAR = Duration.ofDays(30);

	/** No app, o aparelho fica conectado por 180 dias desde o último uso (como nos apps de vídeo). */
	public static final Duration LEMBRAR_NO_APP = Duration.ofDays(180);

	static final Duration VALIDADE_CODIGO = Duration.ofMinutes(10);

	/** O prazo de 30 dias é estendido no máximo uma vez por hora (evita gravar a cada chamada). */
	static final Duration RENOVAR_A_CADA = Duration.ofHours(1);

	static final int TENTATIVAS = 5;

	static final int SENHA_MINIMA = 8;

	static final int SENHA_MAXIMA = 128;

	static final int ESTADO_MAXIMO = 60_000;

	static final String EQUIPE_ENTRA_COM_O_PAINEL = "Você é da equipe do painel, então já tem acesso: "
			+ "entre com o e-mail e a senha do painel.";

	static final String EQUIPE_TROCA_NO_PAINEL = "Você é da equipe do painel: a sua senha aqui é a mesma de lá. "
			+ "Para trocá-la, entre no painel e use \"Trocar minha senha\".";

	static final String MENTOR_DESATIVADO = "O seu acesso de mentor está desativado. Fale com a equipe da plataforma.";

	/** Só para quem acertou a senha (ou o código): quem erra não descobre que a conta está suspensa. */
	static final String CONTA_SUSPENSA = "Suspendemos esta conta porque ela descumpriu as regras da comunidade. Para pedir a revisão, "
			+ "escreva para contato@liderancaadulta.com.br.";

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final SecureRandom ALEATORIO = new SecureRandom();

	/**
	 * Quem está no portal neste aparelho. faixa e dimensaoFraca: do diagnóstico individual mais recente (nulas com ele desligado; o da empresa
	 * não entra no portal); dimensaoFraca é o nome da dimensão em que a pessoa foi pior e dimensaoFracaCodigo, o código
	 * dela (liga aos temas). foto: a chave da foto de perfil (nula: sem foto). A equipe do painel entra direto: o portal é
	 * um só para todos (desde a V46), então não há empresa para escolher ver. comoMentor: o papel de mentor (nulo: não é).
	 * teste: a conta dos revisores das lojas ou da demonstração, que vive em separado dos líderes de verdade (V64).
	 * aceitarTermos: falta aceitar os Termos de uso de hoje, e sem isso ela não publica nem conversa (a equipe não precisa).
	 */
	public record Pessoa(Long contaId, String email, String nome, boolean lider, boolean equipe, String faixa,
			String faixaTitulo, String dimensaoFraca, String dimensaoFracaCodigo, boolean renovado, String foto,
			MentoresDoPortal.ComoMentor comoMentor, boolean teste, boolean aceitarTermos) {

		/** Quem não é mentor. */
		public Pessoa(Long contaId, String email, String nome, boolean lider, boolean equipe, String faixa, String faixaTitulo,
				String dimensaoFraca, String dimensaoFracaCodigo, boolean renovado, String foto) {
			this(contaId, email, nome, lider, equipe, faixa, faixaTitulo, dimensaoFraca, dimensaoFracaCodigo, renovado, foto, null);
		}

		public Pessoa(Long contaId, String email, String nome, boolean lider, boolean equipe, String faixa, String faixaTitulo,
				String dimensaoFraca, String dimensaoFracaCodigo, boolean renovado, String foto, MentoresDoPortal.ComoMentor comoMentor) {
			this(contaId, email, nome, lider, equipe, faixa, faixaTitulo, dimensaoFraca, dimensaoFracaCodigo, renovado, foto, comoMentor,
					false, false);
		}

		public boolean mentor() {
			return comoMentor != null;
		}

		/** O nome na comunidade: o mentor aparece com o nome do cadastro de mentores, o mesmo da página dele. */
		public String nomePublico() {
			return comoMentor == null ? nome : comoMentor.nome();
		}

		/** A mesma pessoa depois de salvar o Meu perfil (o nome e a foto que o topo do portal mostra). */
		Pessoa comPerfil(String novoNome, String novaFoto) {
			return new Pessoa(contaId, email, novoNome, lider, equipe, faixa, faixaTitulo, dimensaoFraca, dimensaoFracaCodigo,
					renovado, novaFoto, comoMentor, teste, aceitarTermos);
		}

		/** A mesma pessoa depois de aceitar os Termos de uso. */
		Pessoa comTermosAceitos() {
			return new Pessoa(contaId, email, nome, lider, equipe, faixa, faixaTitulo, dimensaoFraca, dimensaoFracaCodigo, renovado, foto,
					comoMentor, teste, false);
		}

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

	private final DiagnosticoIndividual individual;

	private final UsuarioRepository usuarios;

	private final ProtecaoPortal protecao;

	/** O freio do login do painel: a equipe entra aqui com a mesma senha, então os erros somam. */
	private final ProtecaoLogin protecaoDoPainel;

	private final MentoresDoPortal mentores;

	private final AcessosDosRevisores revisores;

	private final AceitesDosTermos aceites;

	private final PasswordEncoder senhas;

	private final Correio correio;

	private final ITemplateEngine templates;

	private final Clock clock;

	private final String urlPublica;

	/** Para quem não tem conta a conferência leva o mesmo tempo: a resposta não revela quem tem acesso. */
	private final String hashDeMentira;

	PortalService(ContaPortalRepository contas, CodigoPortalRepository codigos, AcessoPortalRepository acessos,
			EstadoPortalRepository estados, DiagnosticoRepository diagnosticos, DiagnosticoIndividual individual,
			UsuarioRepository usuarios, ProtecaoPortal protecao, ProtecaoLogin protecaoDoPainel,
			MentoresDoPortal mentores, AcessosDosRevisores revisores, AceitesDosTermos aceites, PasswordEncoder senhas, Correio correio,
			ITemplateEngine templates, Clock clock, AppProperties propriedades) {
		this.contas = contas;
		this.codigos = codigos;
		this.acessos = acessos;
		this.estados = estados;
		this.diagnosticos = diagnosticos;
		this.individual = individual;
		this.usuarios = usuarios;
		this.protecao = protecao;
		this.protecaoDoPainel = protecaoDoPainel;
		this.mentores = mentores;
		this.revisores = revisores;
		this.aceites = aceites;
		this.senhas = senhas;
		this.correio = correio;
		this.templates = templates;
		this.clock = clock;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
		this.hashDeMentira = senhas.encode(UUID.randomUUID().toString());
	}

	// ------------------------------------------------------------------ código por e-mail

	/**
	 * Manda o código de 6 dígitos. No cadastro, para qualquer e-mail; com o diagnóstico individual ligado, o site só manda para quem o
	 * concluiu, e para os outros responde igual. Quem já tem conta é avisado (para
	 * entrar com a senha). No "esqueci a senha", só se a conta existe, sem revelar. A equipe do painel
	 * não precisa de código: recebe um e-mail que explica que entra com a senha do painel e a troca
	 * por lá. A tela responde igual, então não revela quem é da equipe.
	 */
	@Transactional
	public void pedirCodigo(String bruto, FinalidadeCodigo finalidade, String ip) {
		pedirCodigo(bruto, finalidade, ip, false);
	}

	/**
	 * peloApp: o pedido veio do app Liderança Adulta, onde o cadastro sempre foi direto, sem o diagnóstico (decisão do dono em
	 * 21/12/2026).
	 */
	@Transactional
	public void pedirCodigo(String bruto, FinalidadeCodigo finalidade, String ip, boolean peloApp) {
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
		Usuario daEquipe = daEquipe(email).orElse(null);
		if (daEquipe != null) {
			if (finalidade == FinalidadeCodigo.EXCLUSAO) {
				log.info("Código de excluir a conta pedido pela equipe do painel: as contas da equipe saem pelo painel.");
				return;
			}
			avisarEquipe(daEquipe, finalidade);
			return;
		}
		if (dosRevisores(email)) {
			log.info("Código do portal ({}) pedido para a conta dos revisores das lojas: o endereço dela não recebe.", finalidade);
			return;
		}
		boolean pode = finalidade == FinalidadeCodigo.CADASTRO ? peloApp || !individual.ligado() || temAcesso(email) : temConta;
		if (!pode) {
			log.info("Código do portal ({}) pedido para um e-mail sem acesso.", finalidade);
			return;
		}
		Instant agora = clock.instant();
		String codigo = "%06d".formatted(ALEATORIO.nextInt(1_000_000));
		codigos.save(new CodigoPortal(email, finalidade, hash(codigo), agora, agora.plus(VALIDADE_CODIGO)));
		boolean exclusao = finalidade == FinalidadeCodigo.EXCLUSAO;
		var modelo = new CodigoPortalEmail(codigo, finalidade == FinalidadeCodigo.CADASTRO, "10 minutos",
				urlPublica + "/portal-lider", peloApp, exclusao);
		String assunto = exclusao ? codigo + " é o seu código para excluir a conta"
				: codigo + (peloApp ? " é o seu código do app Liderança Adulta" : " é o seu código do Portal do Líder");
		enviar(email, assunto, "email/acesso-portal", modelo);
	}

	/** No lugar do código, a equipe recebe o caminho: entrar com a senha do painel e trocá-la por lá. */
	private void avisarEquipe(Usuario usuario, FinalidadeCodigo finalidade) {
		log.info("Código do portal ({}) pedido pela equipe do painel: foi o aviso de entrar com a senha do painel.",
				finalidade);
		String nome = usuario.getNome() == null ? "" : usuario.getNome().strip();
		var modelo = new AvisoEquipeEmail(nome.isEmpty() ? null : nome.split("\\s+")[0],
				finalidade == FinalidadeCodigo.CADASTRO, urlPublica + "/portal-lider", urlPublica + "/administrador");
		enviar(usuario.getEmail(), "Entre no Portal do Líder com a senha do painel", "email/acesso-portal-equipe", modelo);
	}

	// ------------------------------------------------------------------ criar, entrar, trocar a senha

	/** O primeiro acesso: o código do e-mail, o nome e a senha. Já sai conectado. */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada criarConta(String bruto, String codigoDigitado, String senha, String nomeBruto, String ip,
			String aparelho) {
		return criarConta(bruto, codigoDigitado, senha, nomeBruto, ip, aparelho, false);
	}

	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada criarConta(String bruto, String codigoDigitado, String senha, String nomeBruto, String ip,
			String aparelho, boolean peloApp) {
		return criarConta(bruto, codigoDigitado, senha, nomeBruto, ip, aparelho, peloApp, null);
	}

	/**
	 * peloApp: o pedido veio do app, e o aparelho fica conectado por mais tempo. termos: a versão dos Termos de uso que a
	 * tela mostrou e a pessoa aceitou (nula: um app de antes deles).
	 */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada criarConta(String bruto, String codigoDigitado, String senha, String nomeBruto, String ip,
			String aparelho, boolean peloApp, String termos) {
		String email = normalizar(bruto);
		String nome = nomeBruto == null ? "" : nomeBruto.strip().replaceAll("\\s+", " ");
		if (nome.length() < 2 || nome.length() > 120) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_ENTITY, "Digite o seu nome.");
		}
		if (NomeDePessoa.pareceDaEquipe(nome)) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_ENTITY, NomeDePessoa.USE_O_SEU);
		}
		if (PalavrasOfensivas.pesada(nome)) {
			throw RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_ENTITY, NomeDePessoa.SEM_OFENSA);
		}
		validarSenha(senha);
		CodigoPortal c = conferirCodigo(email, FinalidadeCodigo.CADASTRO, codigoDigitado, ip);
		if (contas.existsByEmail(email)) {
			throw RegraNegocioException.conflito(
					"Você já tem uma conta com este e-mail. Entre com a sua senha.");
		}
		if (daEquipe(email).isPresent()) {
			throw RegraNegocioException.conflito(EQUIPE_ENTRA_COM_O_PAINEL);
		}
		boolean doDiagnostico = diagnosticos.concluiuIndividualComEmail(email);
		boolean mentor = mentores.doEmail(email).isPresent();
		if (individual.ligado() && !doDiagnostico && !mentor && !peloApp) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "Este e-mail não tem acesso ao Portal do Líder.");
		}
		Instant agora = clock.instant();
		c.usar(agora);
		var nova = new ContaPortal(email, nome, senhas.encode(senha), agora);
		if (!doDiagnostico) {
			// O mentor não vira líder por criar a própria conta: fica fora do ranking e da Loja.
			if (mentor) {
				nova.nasceuComoMentor();
			}
			else {
				nova.nasceuDireto();
			}
		}
		ContaPortal conta = contas.save(nova);
		// Uma versão que não vale mais não conta como aceite: a tela pede de novo logo depois.
		if (TermosDeUso.vale(termos)) {
			aceitar(conta, termos, peloApp, agora);
		}
		return criarAcesso(conta, aparelho, agora, peloApp);
	}

	// ------------------------------------------------------------------ os Termos de uso (V64)

	/** Quem já tem conta aceita os Termos de uso (a versão que a tela mostrou). Devolve a pessoa já sem o pedido de aceite. */
	@Transactional
	public Pessoa aceitarTermos(Pessoa pessoa, String versao, boolean peloApp) {
		if (!TermosDeUso.vale(versao)) {
			throw RegraNegocioException.conflito("Os Termos de uso mudaram. Atualize a página, ou o aplicativo, para ler a versão nova.");
		}
		ContaPortal conta = contas.findById(pessoa.contaId())
			.filter(ContaPortal::isAtiva)
			.orElseThrow(() -> naoEntrou("Entre de novo para continuar."));
		aceitar(conta, versao, peloApp, clock.instant());
		return pessoa.comTermosAceitos();
	}

	private void aceitar(ContaPortal conta, String versao, boolean peloApp, Instant agora) {
		if (!versao.equals(conta.getTermosVersao())) {
			conta.aceitarOsTermos(versao, agora);
			aceites.anotar(conta.getId(), versao, peloApp, agora);
		}
	}

	/** De quem é um e-mail, para o cadastro do mentor. A equipe vem antes: a senha dela é a do painel. */
	enum DeQuem {
		NINGUEM, MENTOR, LIDER, EQUIPE
	}

	@Transactional(readOnly = true)
	DeQuem deQuemE(String email) {
		if (daEquipe(email).isPresent()) {
			return DeQuem.EQUIPE;
		}
		return contas.findByEmail(email).map(c -> c.isCadastroDeMentor() ? DeQuem.MENTOR : DeQuem.LIDER).orElse(DeQuem.NINGUEM);
	}

	/**
	 * A conta do mentor com o e-mail e a senha do cadastro dele no painel. A senha nova vale só para a conta que nasceu
	 * como mentor: a equipe não define a senha de um líder nem a de alguém do painel, que entram com a que já usam.
	 * antes: o e-mail de antes (nulo: o primeiro acesso); se só ele mudou, a conta e a senha seguem no e-mail novo.
	 */
	@Transactional
	void guardarContaDoMentor(String antes, String email, String nome, String senha) {
		DeQuem dono = deQuemE(email);
		if (dono == DeQuem.EQUIPE || dono == DeQuem.LIDER) {
			return;
		}
		if (senha != null) {
			try {
				validarSenha(senha);
			}
			catch (RegraNegocioException e) {
				throw e.noCampo("senha");
			}
		}
		Instant agora = clock.instant();
		ContaPortal conta = contas.findByEmail(dono == DeQuem.NINGUEM && antes != null ? antes : email)
			.filter(ContaPortal::isCadastroDeMentor)
			.orElse(null);
		if (conta == null) {
			if (senha == null) {
				throw new RegraNegocioException("Defina uma senha para o mentor entrar.").noCampo("senha");
			}
			var nova = new ContaPortal(email, nome, senhas.encode(senha), agora);
			nova.nasceuNoCadastroDoMentor();
			contas.save(nova);
			return;
		}
		if (!conta.getEmail().equals(email)) {
			conta.mudarEmail(email, agora);
		}
		if (senha != null) {
			conta.trocarSenha(senhas.encode(senha), agora);
		}
	}

	/**
	 * Entra com o e-mail e a senha. A equipe do painel usa a senha do painel, e a conta do portal
	 * nasce no primeiro acesso, com o nome de lá; os outros usam a senha do portal. É sempre uma
	 * conferência só, do mesmo custo: a resposta não revela quem é da equipe nem quem tem conta. Os
	 * erros também contam no freio do painel (pelo e-mail): as duas portas somam as tentativas. O e-mail dos
	 * revisores das lojas não trava: muita gente entra com ele, e o erro de uma pessoa trancaria as outras (o IP
	 * continua contando).
	 */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada entrar(String bruto, String senha, String ip, String aparelho) {
		return entrar(bruto, senha, ip, aparelho, false);
	}

	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada entrar(String bruto, String senha, String ip, String aparelho, boolean peloApp) {
		String email = normalizar(bruto);
		String noFreio = dosRevisores(email) ? null : email;
		protecao.bloqueioDeTentativa(noFreio, ip)
			.or(() -> noFreio == null ? Optional.empty() : protecaoDoPainel.bloqueioDoEmail(noFreio))
			.ifPresent(espera -> {
				throw bloqueado(espera, "Muitas tentativas de entrar.");
			});
		Usuario daEquipe = daEquipe(email).orElse(null);
		ContaPortal conta = contas.findByEmail(email).orElse(null);
		String hash = daEquipe != null ? daEquipe.getSenhaHash() : conta != null ? conta.getSenhaHash() : hashDeMentira;
		boolean confere = senhas.matches(senha == null ? "" : senha, hash);
		// A equipe entra mesmo sem conta (ela nasce agora).
		if (!confere || (conta == null && daEquipe == null)) {
			protecao.errou(noFreio, ip);
			if (noFreio != null) {
				protecaoDoPainel.falhouNoPortal(noFreio);
			}
			throw naoEntrou("E-mail ou senha incorretos. Confira os dois ou use \"Esqueci a senha\".");
		}
		if (noFreio != null) {
			protecao.acertou(noFreio);
			protecaoDoPainel.entrou(noFreio);
		}
		if (conta != null && !conta.isAtiva()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, CONTA_SUSPENSA);
		}
		Instant agora = clock.instant();
		if (conta == null) {
			// A senha da conta não vale para a equipe (vale a do painel): fica uma aleatória, que ninguém sabe.
			conta = contas.save(new ContaPortal(email, nomeDaConta(daEquipe), senhas.encode(tokenAleatorio()), agora));
		}
		return criarAcesso(conta, aparelho, agora, peloApp);
	}

	/** Esqueci a senha: o código do e-mail e a senha nova. Os outros aparelhos saem; este fica conectado. */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada redefinirSenha(String bruto, String codigoDigitado, String senha, String ip, String aparelho) {
		return redefinirSenha(bruto, codigoDigitado, senha, ip, aparelho, false);
	}

	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada redefinirSenha(String bruto, String codigoDigitado, String senha, String ip, String aparelho,
			boolean peloApp) {
		String email = normalizar(bruto);
		validarSenha(senha);
		CodigoPortal c = conferirCodigo(email, FinalidadeCodigo.SENHA, codigoDigitado, ip);
		if (daEquipe(email).isPresent()) {
			throw RegraNegocioException.conflito(EQUIPE_TROCA_NO_PAINEL);
		}
		ContaPortal conta = contas.findByEmail(email)
			.orElseThrow(() -> naoEntrou("Este código venceu ou já foi usado. Peça um novo."));
		Instant agora = clock.instant();
		c.usar(agora);
		protecao.acertou(email);
		if (!conta.isAtiva()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, CONTA_SUSPENSA);
		}
		conta.trocarSenha(senhas.encode(senha), agora);
		return criarAcesso(conta, aparelho, agora, peloApp);
	}

	/**
	 * Trocar a senha já conectado (Meu perfil): confere a atual (os erros contam no freio do login) e a
	 * nova segue as regras de sempre. Os outros aparelhos saem; este ganha um acesso novo e continua
	 * conectado. A equipe do painel troca a senha no painel.
	 */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada trocarSenha(Pessoa pessoa, String atual, String nova, String ip, String aparelho, String tokenAtual) {
		return trocarSenha(pessoa, atual, nova, ip, aparelho, tokenAtual, false);
	}

	@Transactional(noRollbackFor = RegraNegocioException.class)
	public Entrada trocarSenha(Pessoa pessoa, String atual, String nova, String ip, String aparelho, String tokenAtual,
			boolean peloApp) {
		if (pessoa.equipe()) {
			throw RegraNegocioException.conflito(EQUIPE_TROCA_NO_PAINEL);
		}
		String email = pessoa.email();
		if (dosRevisores(email)) {
			throw RegraNegocioException.conflito("A senha da conta de demonstração não muda por aqui.");
		}
		protecao.bloqueioDeTentativa(email, ip).ifPresent(espera -> {
			throw bloqueado(espera, "Muitas tentativas com a senha atual errada.");
		});
		ContaPortal conta = contas.findById(pessoa.contaId())
			.filter(ContaPortal::isAtiva)
			.orElseThrow(() -> naoEntrou("Entre de novo para trocar a senha."));
		if (!senhas.matches(atual == null ? "" : atual, conta.getSenhaHash())) {
			protecao.errou(email, ip);
			throw new RegraNegocioException("A senha atual não confere.").noCampo("senhaAtual");
		}
		try {
			validarSenha(nova);
		}
		catch (RegraNegocioException e) {
			throw e.noCampo("novaSenha");
		}
		if (senhas.matches(nova, conta.getSenhaHash())) {
			throw new RegraNegocioException("A senha nova precisa ser diferente da atual.").noCampo("novaSenha");
		}
		Instant agora = clock.instant();
		conta.trocarSenha(senhas.encode(nova), agora);
		protecao.acertou(email);
		sair(tokenAtual);
		return criarAcesso(conta, aparelho, agora, peloApp);
	}

	/** A conta que acabou de sair: o nome (para o e-mail de confirmação) e a chave da foto (que sai da S3 depois). */
	public record ContaExcluida(long contaId, String email, String nome, String foto, List<String> avisos) {
	}

	/**
	 * Exclui a conta de vez (no app, em Meu perfil, e na página pública /excluir-conta, sem o app): o código que foi
	 * por e-mail confirma, e a conta sai com tudo o que é dela, porque o banco apaga em cascata o progresso, os
	 * certificados, os pontos, os créditos, os pedidos da Loja, o endereço, o perfil e o que a pessoa escreveu na
	 * comunidade (V53). Os aparelhos conectados saem junto. Os acertos refazem o que foi calculado a partir da pessoa (os
	 * números dos posts dos colegas). A equipe do painel não sai por aqui.
	 * <p>
	 * A conta dos revisores das lojas sai do mesmo jeito, com tudo o que é dela: só o código é outro, o combinado com eles, porque o
	 * endereço não tem caixa. Minutos depois ela volta ({@link AcessosDosRevisores}).
	 */
	@Transactional(noRollbackFor = RegraNegocioException.class)
	public ContaExcluida excluirConta(String bruto, String codigoDigitado, String ip, List<AoExcluirConta> acertos) {
		String email = normalizar(bruto);
		if (daEquipe(email).isPresent()) {
			throw RegraNegocioException.conflito("Contas da equipe do painel saem pelo painel, não por aqui.");
		}
		AcessosDosRevisores.Acesso dosRevisores = revisores.doEmail(email).orElse(null);
		CodigoPortal c = null;
		if (dosRevisores == null) {
			c = conferirCodigo(email, FinalidadeCodigo.EXCLUSAO, codigoDigitado, ip);
		}
		else {
			conferirCombinado(dosRevisores, codigoDigitado, ip);
		}
		ContaPortal conta = contas.findByEmail(email)
			.orElseThrow(() -> naoEntrou("Este código venceu ou já foi usado. Peça um novo."));
		if (c != null) {
			c.usar(clock.instant());
			protecao.acertou(email);
		}
		ContaExcluida excluida = sair(conta, acertos);
		if (dosRevisores != null) {
			revisores.excluiu(email, clock.instant());
		}
		log.info("Conta {} do portal excluída a pedido da pessoa.", excluida.contaId());
		return excluida;
	}

	/** Tira uma conta de demonstração (só elas), para o pacote revisores a refazer. Vazio: ela já não existe. */
	@Transactional
	Optional<ContaExcluida> excluirDeTeste(long contaId, List<AoExcluirConta> acertos) {
		ContaPortal conta = contas.findById(contaId).orElse(null);
		if (conta == null) {
			return Optional.empty();
		}
		if (!conta.isTeste()) {
			throw new IllegalStateException("A conta " + contaId + " não é de teste: ela só sai a pedido da pessoa");
		}
		return Optional.of(sair(conta, acertos));
	}

	/** A conta sai com tudo o que é dela, e quem tinha números feitos com ela os refaz, na mesma transação. */
	private ContaExcluida sair(ContaPortal conta, List<AoExcluirConta> acertos) {
		// Travada antes de listar o que é dela: uma mensagem que chega neste instante espera, e não fica de fora dos acertos.
		contas.travarParaExcluir(conta.getId());
		var excluida = new ContaExcluida(conta.getId(), conta.getEmail(), conta.getNome(), conta.getFoto(),
				acertos.stream().map(a -> a.avisar(conta.getId())).filter(Objects::nonNull).toList());
		List<Runnable> depois = acertos.stream().map(a -> a.preparar(excluida.contaId())).toList();
		contas.delete(conta);
		contas.flush();
		depois.forEach(Runnable::run);
		return excluida;
	}

	/** O código combinado com os revisores das lojas, no lugar do que iria por e-mail. Só o IP conta os erros. */
	private void conferirCombinado(AcessosDosRevisores.Acesso acesso, String digitado, String ip) {
		protecao.bloqueioDeTentativa(null, ip).ifPresent(espera -> {
			throw bloqueado(espera, "Muitas tentativas erradas.");
		});
		String codigo = digitado == null ? "" : digitado.replaceAll("\\D", "");
		if (!MessageDigest.isEqual(codigo.getBytes(StandardCharsets.UTF_8), acesso.codigo().getBytes(StandardCharsets.UTF_8))) {
			protecao.errou(null, ip);
			throw naoEntrou("Código incorreto. Confira os 6 números.");
		}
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

	private Entrada criarAcesso(ContaPortal conta, String aparelho, Instant agora, boolean peloApp) {
		Pessoa pessoa = pessoaDe(conta, true);
		if (semPapel(conta, pessoa)) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, MENTOR_DESATIVADO);
		}
		String token = tokenAleatorio();
		acessos.save(new AcessoPortal(conta.getId(), hash(token), agora, peloApp ? LEMBRAR_NO_APP : LEMBRAR, aparelho, peloApp));
		conta.acessou(agora);
		return new Entrada(token, pessoa);
	}

	/** A conta que só existia para o mentor, depois que o acesso dele saiu: não entra mais. */
	private static boolean semPapel(ContaPortal conta, Pessoa pessoa) {
		return conta.isCadastroDeMentor() && !pessoa.mentor() && !pessoa.lider() && !pessoa.equipe();
	}

	// ------------------------------------------------------------------ sessão

	/**
	 * Quem está neste aparelho, se o acesso ainda vale (não venceu, não saiu, não trocou a senha
	 * depois). Para a equipe, a senha é a do painel: trocá-la lá, ou desativar a pessoa, também vale.
	 */
	@Transactional
	public Optional<Pessoa> pessoa(String token) {
		Instant agora = clock.instant();
		return valendo(token, agora).map(v -> {
			boolean renovado = v.acesso().usar(agora, v.acesso().isPeloApp() ? LEMBRAR_NO_APP : LEMBRAR, RENOVAR_A_CADA);
			if (renovado) {
				v.conta().acessou(agora);
			}
			return pessoaDe(v.conta(), v.equipe(), renovado);
		});
	}

	/**
	 * A conta deste acesso, se ele ainda vale, sem contar como uso: a linha do tempo real aberta numa aba esquecida não estende o acesso
	 * nem diz que a pessoa esteve aqui.
	 */
	@Transactional(readOnly = true)
	public Optional<Long> contaDoAcesso(String token) {
		return valendo(token, clock.instant()).map(v -> v.conta().getId());
	}

	/** Um acesso que ainda vale, a conta dele e se ela é da equipe do painel. */
	private record Valendo(AcessoPortal acesso, ContaPortal conta, boolean equipe) {
	}

	private Optional<Valendo> valendo(String token, Instant agora) {
		if (token == null || token.isBlank()) {
			return Optional.empty();
		}
		AcessoPortal acesso = acessos.findByTokenHash(hash(token)).filter(a -> a.valido(agora)).orElse(null);
		if (acesso == null) {
			return Optional.empty();
		}
		ContaPortal conta = contas.findById(acesso.getContaId()).filter(ContaPortal::isAtiva).orElse(null);
		if (conta == null || conta.getCredenciaisEm().isAfter(acesso.getCriadoEm())) {
			return Optional.empty();
		}
		Usuario doPainel = usuarios.findByEmailIgnoreCase(conta.getEmail()).orElse(null);
		if (doPainel != null && doPainel.getCredenciaisEm().isAfter(acesso.getCriadoEm())) {
			return Optional.empty();
		}
		boolean equipe = doPainel != null && doPainel.isAtivo();
		if (conta.isCadastroDeMentor() && semPapel(conta, pessoaDe(conta, equipe, false))) {
			return Optional.empty();
		}
		return Optional.of(new Valendo(acesso, conta, equipe));
	}

	/** O acesso deste aparelho no app (o push vale enquanto ele valer); vazio se o token não é de um acesso do app. */
	@Transactional(readOnly = true)
	Optional<Long> acessoDoApp(String token) {
		if (token == null || token.isBlank()) {
			return Optional.empty();
		}
		return acessos.findByTokenHash(hash(token)).filter(AcessoPortal::isPeloApp).map(AcessoPortal::getId);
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

	/**
	 * O e-mail e o nome do diagnóstico individual concluído (o id é a chave do resultado), e se já tem conta (a
	 * equipe do painel já tem: entra com a senha de lá). O diagnóstico pela empresa não convida para o portal.
	 */
	@Transactional(readOnly = true)
	public Convite convite(UUID diagnosticoId) {
		Diagnostico d = diagnosticos.findById(diagnosticoId)
			.filter(x -> x.getStatus() == StatusDiagnostico.CONCLUIDO && x.getEmpresa() == null)
			.orElseThrow(() -> new NaoEncontradoException("Diagnóstico não encontrado."));
		String email = normalizar(d.getRespondente().getEmail());
		boolean temConta = contas.existsByEmail(email) || daEquipe(email).isPresent();
		return new Convite(email, d.getRespondente().getNome(), temConta);
	}

	// ------------------------------------------------------------------ apoio

	/**
	 * Quem cria a conta com o código: o diagnóstico individual concluído ou o mentor com acesso (V56). A equipe do painel não cria: entra com a senha
	 * de lá. Estar na lista de gestores de uma empresa não abre conta desde 21/12/2026 (o Portal do Gestor saiu).
	 */
	private boolean temAcesso(String email) {
		return diagnosticos.concluiuIndividualComEmail(email) || mentores.doEmail(email).isPresent();
	}

	/** O e-mail é o da conta dos revisores das lojas (mesmo enquanto ela não volta de uma exclusão). */
	private boolean dosRevisores(String email) {
		return revisores.doEmail(email).isPresent();
	}

	/** Quem está ativo no painel (o e-mail já vem normalizado, como o do painel). */
	private Optional<Usuario> daEquipe(String email) {
		return usuarios.findByEmailIgnoreCase(email).filter(Usuario::isAtivo);
	}

	/** O nome da conta que nasce no primeiro acesso da equipe: o do painel. */
	private static String nomeDaConta(Usuario usuario) {
		String nome = usuario.getNome() == null ? "" : usuario.getNome().strip().replaceAll("\\s+", " ");
		return nome.isEmpty() ? "Equipe do painel" : nome;
	}

	private Pessoa pessoaDe(ContaPortal conta, boolean renovado) {
		return pessoaDe(conta, daEquipe(conta.getEmail()).isPresent(), renovado);
	}

	/** A pessoa de uma conta, para o que roda sem ninguém conectado (o resumo semanal por e-mail). */
	@Transactional(readOnly = true)
	public Pessoa pessoaDaConta(ContaPortal conta) {
		return pessoaDe(conta, false);
	}

	/** A pessoa de uma conta, para o painel (vazio: a conta não existe mais). */
	@Transactional(readOnly = true)
	public Optional<Pessoa> pessoaDaConta(long conta) {
		return contas.findById(conta).map(this::pessoaDaConta);
	}

	/**
	 * Os papéis e o que vem do diagnóstico individual mais recente (o que não foi trocado por outra resposta). O da
	 * empresa só faz da pessoa um líder (as contas de antes de 20/12/2026 continuam entrando): a faixa, a dimensão e a
	 * empresa dele não entram no portal. Com o individual desligado, o resultado dele também não.
	 */
	private Pessoa pessoaDe(ContaPortal conta, boolean equipe, boolean renovado) {
		String email = conta.getEmail();
		List<Diagnostico> feitos = diagnosticos.concluidosDoEmail(email);
		List<Diagnostico> individuais = individual.ligado() ? feitos.stream().filter(d -> d.getEmpresa() == null).toList() : List.of();
		Diagnostico ultimo = individuais.stream()
			.filter(d -> d.getSubstituidoPor() == null)
			.findFirst()
			.orElse(individuais.isEmpty() ? null : individuais.getFirst());
		String faixa = null;
		String faixaTitulo = null;
		String dimensaoFraca = null;
		String dimensaoFracaCodigo = null;
		if (ultimo != null && ultimo.getFaixa() != null) {
			faixa = ultimo.getFaixa().getCodigo();
			faixaTitulo = ultimo.getFaixa().getTitulo();
			DiagnosticoDimensao fraca = ultimo.dimensoesOrdenadas()
				.stream()
				.min(Comparator.comparingInt(DiagnosticoDimensao::getPontuacao))
				.orElse(null);
			if (fraca != null) {
				dimensaoFraca = fraca.getDimensao().getNome();
				dimensaoFracaCodigo = fraca.getDimensao().getCodigo();
			}
		}
		// Líder: criou a conta direto, no app ou no site, ou fez um diagnóstico com este e-mail (as contas de quando ele abria o portal).
		return new Pessoa(conta.getId(), email, conta.getNome(), !feitos.isEmpty() || conta.isCadastroDireto(), equipe, faixa,
				faixaTitulo, dimensaoFraca, dimensaoFracaCodigo, renovado, conta.getFoto(), mentores.doEmail(email).orElse(null),
				conta.isTeste(), !equipe && !TermosDeUso.vale(conta.getTermosVersao()));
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

	private void enviar(String email, String assunto, String modeloHtml, Record modelo) {
		var contexto = new Context(PT_BR);
		contexto.setVariable("a", modelo);
		String html = templates.process(modeloHtml, contexto);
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

	static String tokenAleatorio() {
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
