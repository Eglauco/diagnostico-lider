package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.Collection;
import java.util.Set;

/**
 * O que a decisão da equipe sobre uma denúncia de mensagens muda nas Mensagens. Fica com quem cuida delas (o pacote mensagens): a
 * moderação da comunidade só decide. conta: a denunciada, que pode já ter sido excluída (então só as mensagens saem).
 */
public interface ModeracaoDasMensagens {

	/** Pausa as mensagens da pessoa até a data e apaga, para os dois lados, as que foram denunciadas. */
	void remover(long denuncia, long conta, Instant ate);

	/** Nada de errado: a pessoa volta a começar conversas, se estava contida por esta denúncia. */
	void manter(long conta);

	/**
	 * Uma decisão deixou de valer (a revisão deu razão à pessoa, ou a equipe a liberou antes do prazo). ate: até quando vale a
	 * pausa que sobrou, se houve outra decisão (nulo: a pessoa volta a conversar agora).
	 */
	void liberar(long conta, Instant ate);

	/** Destas contas, as que não podem começar conversas novas até a equipe rever a denúncia. */
	Set<Long> contidas(Collection<Long> contas);

}
