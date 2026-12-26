package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Optional;

/**
 * Por quanto tempo a equipe pausa as mensagens de alguém ao decidir uma denúncia. Sem prazo: até a equipe liberar (uma data tão
 * longe que as telas mostram "até a equipe liberar").
 */
enum PausaDasMensagens {

	SETE_DIAS("7", Duration.ofDays(7)), TRINTA_DIAS("30", Duration.ofDays(30)), SEM_PRAZO("sem-prazo", null);

	private static final Instant SEM_FIM = Instant.parse("9999-12-31T00:00:00Z");

	private final String id;

	private final Duration tempo;

	PausaDasMensagens(String id, Duration tempo) {
		this.id = id;
		this.tempo = tempo;
	}

	static Optional<PausaDasMensagens> doId(String id) {
		String t = id == null ? "" : id.strip();
		return Arrays.stream(values()).filter(p -> p.id.equals(t)).findFirst();
	}

	/** O id que a API e o banco usam. */
	String id() {
		return id;
	}

	Instant ate(Instant decidida) {
		return tempo == null ? SEM_FIM : decidida.plus(tempo);
	}

	/** A pausa que acaba nesta data é a sem prazo. */
	static boolean semPrazo(Instant fim) {
		return SEM_FIM.equals(fim);
	}

}
