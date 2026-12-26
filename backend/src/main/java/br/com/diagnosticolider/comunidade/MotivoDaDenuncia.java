package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

/**
 * Os motivos de uma denúncia, do mais grave ao menos grave, com o prazo da revisão. Os cinco primeiros agem na hora e avisam
 * o plantão por e-mail: no mural, escondem o alvo de todos; nas mensagens, a pessoa denunciada não começa conversas novas até a
 * revisão. Os outros só escondem de quem denunciou. "falso" é só para perfis. A mesma lista (ids, nomes, prazos e o que oculta)
 * fica em MOTIVOS de frontend/src/app/portal/comunidade/motivos-da-denuncia.ts e de app/src/dominio/comunidade.ts: mude juntas.
 */
enum MotivoDaDenuncia {

	MENOR("menor", "Envolve criança ou adolescente", Duration.ofHours(2), true, false),
	INTIMO("intimo", "Conteúdo íntimo ou sexual", Duration.ofHours(2), true, false),
	VIDA("vida", "Alguém pode estar correndo risco de vida", Duration.ofHours(2), true, false),
	MULHER("mulher", "Violência ou ódio contra mulheres", Duration.ofHours(6), true, false),
	CRIME("crime", "Crime ou conteúdo ilegal", Duration.ofHours(6), true, false),
	INVESTIDA("investida", "Cantada ou investida", Duration.ofHours(24), false, false),
	ASSEDIO("assedio", "Assédio ou ofensa a alguém", Duration.ofHours(24), false, false),
	DISCRIMINACAO("discriminacao", "Discriminação ou preconceito", Duration.ofHours(24), false, false),
	FALSO("falso", "Perfil falso ou se passando por outra pessoa", Duration.ofHours(24), false, true),
	VENDA("venda", "Venda, spam ou golpe", Duration.ofHours(24), false, false),
	APOSTAS("apostas", "Divulgação de apostas", Duration.ofHours(24), false, false),
	CONFIDENCIAL("confidencial", "Informação confidencial da empresa", Duration.ofHours(24), false, false),
	AUTORAL("autoral", "Usa uma obra ou imagem minha sem permissão", Duration.ofHours(24), false, false),
	OUTRO("outro", "Outro motivo", Duration.ofHours(24), false, false);

	private final String id;

	private final String nome;

	private final Duration prazo;

	private final boolean ocultaNaHora;

	private final boolean soPerfil;

	MotivoDaDenuncia(String id, String nome, Duration prazo, boolean ocultaNaHora, boolean soPerfil) {
		this.id = id;
		this.nome = nome;
		this.prazo = prazo;
		this.ocultaNaHora = ocultaNaHora;
		this.soPerfil = soPerfil;
	}

	/** O motivo pelo id da API ("intimo", "venda"...). */
	static Optional<MotivoDaDenuncia> doId(String id) {
		String t = id == null ? "" : id.strip();
		return Arrays.stream(values()).filter(m -> m.id.equals(t)).findFirst();
	}

	/** O mais grave dos dois (o que vem antes na lista). */
	static MotivoDaDenuncia maisGrave(MotivoDaDenuncia a, MotivoDaDenuncia b) {
		return a.ordinal() <= b.ordinal() ? a : b;
	}

	/** O id que a API e o banco usam. */
	String id() {
		return id;
	}

	String nome() {
		return nome;
	}

	Duration prazo() {
		return prazo;
	}

	/** Age na hora: esconde o alvo de todos (ou contém quem mandou as mensagens) e avisa o plantão. */
	boolean ocultaNaHora() {
		return ocultaNaHora;
	}

	boolean soPerfil() {
		return soPerfil;
	}

}
