package br.com.diagnosticolider.loja;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** O endereço que o líder pediu para guardar para as próximas trocas (só dele). */
@Entity
@Table(name = "loja_endereco")
class EnderecoGuardado {

	@Id
	@Column(name = "conta_id")
	private Long contaId;

	@Column(nullable = false, length = 120)
	private String nome;

	@Column(nullable = false, length = 9)
	private String cep;

	@Column(nullable = false, length = 160)
	private String rua;

	@Column(nullable = false, length = 20)
	private String numero;

	@Column(length = 80)
	private String complemento;

	@Column(nullable = false, length = 80)
	private String bairro;

	@Column(nullable = false, length = 80)
	private String cidade;

	@Column(nullable = false, length = 2)
	private String uf;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected EnderecoGuardado() {
	}

	EnderecoGuardado(Long contaId) {
		this.contaId = contaId;
	}

	void guardar(Endereco e, Instant agora) {
		this.nome = e.nome();
		this.cep = e.cep();
		this.rua = e.rua();
		this.numero = e.numero();
		this.complemento = e.complemento();
		this.bairro = e.bairro();
		this.cidade = e.cidade();
		this.uf = e.uf();
		this.atualizadoEm = agora;
	}

	Endereco endereco() {
		return new Endereco(nome, cep, rua, numero, complemento, bairro, cidade, uf);
	}

}
