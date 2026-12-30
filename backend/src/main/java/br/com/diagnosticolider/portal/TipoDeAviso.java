package br.com.diagnosticolider.portal;

import java.time.Duration;

/**
 * Os tipos de aviso do sino do Portal do Líder: a categoria (o que a pessoa liga e desliga nas
 * preferências), o que acontece quando o assunto se resolve sozinho e por quanto tempo o aviso fica no
 * sino.
 */
enum TipoDeAviso {

	/** O certificado ficou pronto e a pessoa ainda não abriu. Abriu: fica lido. */
	CERTIFICADO(Categoria.ESSENCIAIS, AoResolver.MARCAR_LIDO, Duration.ofDays(120)),

	/** A empresa indicou um conteúdo. Começou o conteúdo: fica lido. */
	INDICACAO(Categoria.ESSENCIAIS, AoResolver.MARCAR_LIDO, Duration.ofDays(90)),

	/** Estreou o que a pessoa pediu para lembrar ("Lembrar-me"). Começou: fica lido. */
	ESTREIA(Categoria.ESSENCIAIS, AoResolver.MARCAR_LIDO, Duration.ofDays(60)),

	/**
	 * Hora de rever um módulo em que a avaliação teve erros. Enquanto a revisão espaçada não existe, é
	 * uma revisão só, dois dias depois da tentativa; uma tentativa nova tira o aviso do sino.
	 */
	REVISAO(Categoria.REVISOES, AoResolver.OCULTAR, Duration.ofDays(30)),

	/** Reservado para os check-ins do PDI ("Fiz", "Adiar", "Mudar"), quando o plano chegar. */
	CHECK_IN(Categoria.RITMO, AoResolver.OCULTAR, Duration.ofDays(30)),

	/** Faz 3 meses do diagnóstico: quando o convite chegar, vale medir a curva de novo. */
	MEDIR(Categoria.RITMO, AoResolver.OCULTAR, Duration.ofDays(90)),

	/**
	 * Um marco de semanas no ritmo (4, 12, 26, 52, 104). Saiu com a meta da semana em 15/12/2026: fica para ler
	 * os avisos que já estavam no sino, que se resolvem sozinhos (o produtor não deseja mais nenhum).
	 */
	MARCO(Categoria.RITMO, AoResolver.OCULTAR, Duration.ofDays(30)),

	/** O resumo da semana que acabou (o mesmo do e-mail "Sua semana"); o da semana seguinte toma o lugar. */
	SEMANA(Categoria.RITMO, AoResolver.OCULTAR, Duration.ofDays(7)),

	/**
	 * Um conteúdo novo no portal (nos últimos 30 dias, só os 5 mais recentes). Começou, ou saiu dos 5: sai do sino
	 * (o conteúdo continua na página inicial e em "Continuar assistindo").
	 */
	NOVIDADE(Categoria.NOVIDADES, AoResolver.OCULTAR, Duration.ofDays(30)),

	/** Um módulo novo num conteúdo que a pessoa começou ou guardou. O selo saiu: sai do sino. */
	NOVO_MODULO(Categoria.NOVIDADES, AoResolver.OCULTAR, Duration.ofDays(30)),

	/** Um conteúdo que estreia em breve. Estreou: sai do sino (a novidade e a estreia tomam o lugar). */
	EM_BREVE(Categoria.NOVIDADES, AoResolver.OCULTAR, null),

	/**
	 * A Store: um pedido mudou (confirmado, a caminho, entregue, recusado) ou um item do "Avise-me" abriu. Nasce
	 * de um fato, não do retrato do líder: nenhum produtor o resolve, ele só vence.
	 */
	LOJA(Categoria.ESSENCIAIS, AoResolver.NADA, Duration.ofDays(60)),

	/**
	 * A Comunidade: uma resposta numa conversa da pessoa ou numa que ela segue, ou uma conversa nova num conteúdo
	 * que ela segue. Nasce de um fato (no máximo um por conversa e por dia): nenhum produtor o resolve, ele só vence.
	 */
	COMUNIDADE(Categoria.COMUNIDADE, AoResolver.NADA, Duration.ofDays(30)),

	/**
	 * Só para os mentores: uma pergunta nova numa aula dele, o lembrete das que esperam e o "Resolveu minha dúvida".
	 * Nasce de um fato; a pergunta respondida (por qualquer um), passada para a equipe ou excluída sai do sino.
	 */
	MENTOR(Categoria.ESSENCIAIS, AoResolver.NADA, Duration.ofDays(60)),

	/**
	 * O "Como foi?" de um combinado que a pessoa fez com um colega: no dia, e um lembrete. Nasce de um fato; quem conta como foi
	 * (ou apaga o combinado) tira do sino. Nunca leva o que foi combinado: o sino não é cifrado.
	 */
	COMBINADO(Categoria.ESSENCIAIS, AoResolver.NADA, Duration.ofDays(14)),

	/** O plano da pessoa: começou, o pagamento não passou, terminou, a equipe deu uma cortesia. Nasce de um fato e só vence. */
	PLANO(Categoria.ESSENCIAIS, AoResolver.NADA, Duration.ofDays(60));

	/** O que a pessoa liga e desliga no sino. As essenciais aparecem sempre. */
	enum Categoria {

		ESSENCIAIS(false), REVISOES(true), RITMO(true), NOVIDADES(true), COMUNIDADE(true);

		private final boolean opcional;

		Categoria(boolean opcional) {
			this.opcional = opcional;
		}

		boolean opcional() {
			return opcional;
		}

	}

	/** Quando o assunto se resolve (o aviso deixa de ser produzido): o que fazer com ele. */
	enum AoResolver {
		MARCAR_LIDO, OCULTAR, NADA
	}

	private final Categoria categoria;

	private final AoResolver aoResolver;

	/** Quanto tempo depois do "quando" o aviso sai do sino (nulo: só quando o assunto se resolve). */
	private final Duration validade;

	TipoDeAviso(Categoria categoria, AoResolver aoResolver, Duration validade) {
		this.categoria = categoria;
		this.aoResolver = aoResolver;
		this.validade = validade;
	}

	Categoria categoria() {
		return categoria;
	}

	AoResolver aoResolver() {
		return aoResolver;
	}

	Duration validade() {
		return validade;
	}

	/** Os de "Para você" (o que é da pessoa); os outros são as novidades do portal, iguais para todos. */
	boolean paraVoce() {
		return categoria != Categoria.NOVIDADES;
	}

}
