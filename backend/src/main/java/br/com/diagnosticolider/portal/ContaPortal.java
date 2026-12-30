package br.com.diagnosticolider.portal;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A conta do Portal do Líder: uma por e-mail, com a senha em BCrypt. Os papéis (líder, gestor,
 * equipe) não ficam aqui: saem do diagnóstico, da lista de gestores e do painel a cada chamada.
 */
@Entity
@Table(name = "portal_conta")
class ContaPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true)
	private String email;

	@Column(nullable = false, length = 120)
	private String nome;

	@Column(name = "senha_hash", nullable = false, length = 100)
	private String senhaHash;

	@Column(name = "criada_em", nullable = false)
	private Instant criadaEm;

	/** A última troca de senha: os aparelhos conectados antes dela deixam de valer. */
	@Column(name = "credenciais_em", nullable = false)
	private Instant credenciaisEm;

	@Column(name = "ultimo_acesso")
	private Instant ultimoAcesso;

	/** Falsa só na conta que a equipe suspendeu (V64, ContasSuspensas): ela não entra mais, e o que publicou some para todos. */
	@Column(nullable = false)
	private boolean ativa = true;

	/** O nome que a pessoa escolheu para os certificados (nulo: o da conta). */
	@Column(name = "nome_no_certificado", length = 120)
	private String nomeNoCertificado;

	/**
	 * O WhatsApp do Meu perfil, só os dígitos com DDD. Nulo: a pessoa ainda não salvou o perfil (a página
	 * sugere o número do diagnóstico); vazio: ela tirou o número.
	 */
	@Column(length = 11)
	private String whatsapp;

	/** A chave da foto de perfil (nula: sem foto). Cada foto nova tem outra chave, e com ela outro endereço. */
	@Column(length = 16)
	private String foto;

	/**
	 * O nome no ranking: começa ligado para todos desde 20/12/2026 (V49). Desligado, o líder aparece só com as iniciais
	 * ("J. R.").
	 */
	@Column(name = "nome_no_ranking", nullable = false)
	private boolean nomeNoRanking = true;

	/** A última vez que o servidor conferiu os pontos do ranking desta conta (nula: nunca). */
	@Column(name = "pontos_conferidos_em")
	private Instant pontosConferidosEm;

	/**
	 * A conta nasceu do cadastro direto, sem o diagnóstico: vale como líder mesmo assim. Até 30/12/2026 só o app fazia isso (V52), e a coluna
	 * guarda o nome daquela época.
	 */
	@Column(name = "cadastro_pelo_app", nullable = false)
	private boolean cadastroDireto;

	/** A conta nasceu do acesso de mentor (V56): sem o papel de mentor, e sem outro, ela não entra mais. */
	@Column(name = "cadastro_de_mentor", nullable = false)
	private boolean cadastroDeMentor;

	/**
	 * Conta de teste (V64): a dos revisores das lojas e as dos líderes da demonstração. O que ela faz é gravado em separado dos líderes de
	 * verdade, e só outra conta de teste vê.
	 */
	@Column(nullable = false)
	private boolean teste;

	/** A versão dos Termos de uso que a pessoa aceitou (nula: a conta é de antes deles). */
	@Column(name = "termos_versao", length = 10)
	private String termosVersao;

	@Column(name = "termos_em")
	private Instant termosEm;

	protected ContaPortal() {
	}

	ContaPortal(String email, String nome, String senhaHash, Instant agora) {
		this.email = email;
		this.nome = nome;
		this.senhaHash = senhaHash;
		this.criadaEm = agora;
		this.credenciaisEm = agora;
		this.ultimoAcesso = agora;
	}

	/** Uma conta de demonstração (a dos revisores das lojas e as dos colegas inventados). acesso: a última vez que entrou (nula: ainda não entrou). */
	void deDemonstracao(Instant acesso) {
		this.teste = true;
		this.ultimoAcesso = acesso;
	}

	/** O cadastro direto, no app ou no site, sem o diagnóstico individual. */
	void nasceuDireto() {
		this.cadastroDireto = true;
	}

	/** A conta do mentor, criada sem o diagnóstico. */
	void nasceuComoMentor() {
		this.cadastroDeMentor = true;
	}

	/** A conta que a equipe criou no cadastro do mentor: ele ainda não entrou. */
	void nasceuNoCadastroDoMentor() {
		nasceuComoMentor();
		this.ultimoAcesso = null;
	}

	void aceitarOsTermos(String versao, Instant agora) {
		this.termosVersao = versao;
		this.termosEm = agora;
	}

	/** O e-mail do mentor mudou no cadastro: a conta e a senha são as mesmas, e quem estava conectado entra de novo. */
	void mudarEmail(String novo, Instant agora) {
		this.email = novo;
		this.credenciaisEm = agora;
	}

	void trocarSenha(String hash, Instant agora) {
		this.senhaHash = hash;
		this.credenciaisEm = agora;
	}

	void acessou(Instant agora) {
		this.ultimoAcesso = agora;
	}

	void escolherNomeNoCertificado(String nome) {
		this.nomeNoCertificado = nome;
	}

	/** O nome já vem conferido e sem espaços sobrando. */
	void mudarNome(String nome) {
		this.nome = nome;
	}

	/** Só os dígitos, já conferidos (Telefones); vazio quando a pessoa tirou o número. */
	void definirWhatsapp(String digitos) {
		this.whatsapp = digitos == null ? "" : digitos;
	}

	/** A chave da foto nova (null tira a foto). */
	void trocarFoto(String chave) {
		this.foto = chave;
	}

	void mostrarNomeNoRanking(boolean mostrar) {
		this.nomeNoRanking = mostrar;
	}

	void pontosConferidos(Instant agora) {
		this.pontosConferidosEm = agora;
	}

	Long getId() {
		return id;
	}

	String getEmail() {
		return email;
	}

	String getNome() {
		return nome;
	}

	String getSenhaHash() {
		return senhaHash;
	}

	Instant getCredenciaisEm() {
		return credenciaisEm;
	}

	Instant getCriadaEm() {
		return criadaEm;
	}

	Instant getUltimoAcesso() {
		return ultimoAcesso;
	}

	boolean isAtiva() {
		return ativa;
	}

	String getNomeNoCertificado() {
		return nomeNoCertificado;
	}

	String getWhatsapp() {
		return whatsapp;
	}

	String getFoto() {
		return foto;
	}

	boolean isNomeNoRanking() {
		return nomeNoRanking;
	}

	boolean isCadastroDireto() {
		return cadastroDireto;
	}

	boolean isCadastroDeMentor() {
		return cadastroDeMentor;
	}

	boolean isTeste() {
		return teste;
	}

	String getTermosVersao() {
		return termosVersao;
	}

	Instant getTermosEm() {
		return termosEm;
	}

}
