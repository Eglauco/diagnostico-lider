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

}
