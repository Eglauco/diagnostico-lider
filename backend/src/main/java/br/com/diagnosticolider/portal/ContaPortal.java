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

	/** O líder escolheu mostrar o nome no Top 10 do ranking (desligado: aparece como "Líder", sem empresa). */
	@Column(name = "nome_no_ranking", nullable = false)
	private boolean nomeNoRanking;

	/**
	 * O líder mostra a empresa de onde veio no perfil da comunidade, nos posts e no Top 10 (quando o nome aparece).
	 * Começa ligada; ele desliga em Meu perfil.
	 */
	@Column(name = "empresa_visivel", nullable = false)
	private boolean empresaVisivel = true;

	/** A última vez que o servidor conferiu os pontos do ranking desta conta (nula: nunca). */
	@Column(name = "pontos_conferidos_em")
	private Instant pontosConferidosEm;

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

	void mostrarEmpresa(boolean mostrar) {
		this.empresaVisivel = mostrar;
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

	public boolean isEmpresaVisivel() {
		return empresaVisivel;
	}

}
