package br.com.diagnosticolider.portal;

import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Os assuntos que tocam o celular, os que a pessoa liga e desliga em Avisos no celular. No Android, cada um é um
 * canal de notificação com o mesmo nome em minúsculas ({@link #canal}), criado pelo app em
 * {@code app/src/dominio/push.ts}: mude os dois juntos (um canal que não existe no aparelho não mostra nada).
 * <p>
 * O resto do sino (novidades, resumo da semana, revisões, hora de medir de novo) fica só no sino: push demais faz a
 * pessoa desligar todos. A exceção é o que ela mesma pediu para lembrar depois.
 */
enum AssuntoDoPush {

	/** As respostas, as conversas novas nos conteúdos seguidos, o mentor e as decisões da equipe. */
	COMUNIDADE,

	/** O pedido que mudou de situação e o item do "Avise-me" que abriu. */
	LOJA,

	/** O certificado pronto, a estreia com lembrete e o aviso que a pessoa adiou. */
	ESTUDOS,

	/** Só para os mentores: a pergunta nova numa aula dele e o lembrete das que esperam. */
	MENTOR,

	/** As conversas entre líderes ({@link PushDasConversas}, sem passar pelo sino) e o "Como foi?" de um combinado. */
	MENSAGENS,

	/** As respostas da equipe no Suporte e a vez na fila: também sem passar pelo sino. */
	SUPORTE;

	/** Os tipos de aviso que tocam o celular sem a pessoa ter adiado. */
	static final Set<TipoDeAviso> TIPOS = Set.of(TipoDeAviso.COMUNIDADE, TipoDeAviso.LOJA, TipoDeAviso.CERTIFICADO,
			TipoDeAviso.ESTREIA, TipoDeAviso.MENTOR, TipoDeAviso.COMBINADO);

	/** O pedido recém-feito: a pessoa acabou de tocar em "Confirmar pedido", o celular não precisa contar. */
	private static final String PEDIDO_CRIADO = ":criado";

	/** O agradecimento a uma resposta: é bom de ver, mas não precisa interromper ninguém. */
	private static final String RESOLVEU = "mentor:resolveu:";

	/** O assunto de um aviso; nulo: fica só no sino. */
	static AssuntoDoPush de(TipoDeAviso tipo, String chave, boolean adiado) {
		return switch (tipo) {
			case COMUNIDADE -> COMUNIDADE;
			case LOJA -> chave.endsWith(PEDIDO_CRIADO) ? null : LOJA;
			case CERTIFICADO, ESTREIA -> ESTUDOS;
			case MENTOR -> chave.startsWith(RESOLVEU) ? null : MENTOR;
			case COMBINADO -> MENSAGENS;
			default -> adiado ? ESTUDOS : null;
		};
	}

	/** O assunto com este nome; nulo: não existe (uma versão nova do app falando com um servidor antigo, ou o contrário). */
	static AssuntoDoPush doNome(String nome) {
		for (AssuntoDoPush a : values()) {
			if (a.name().equals(nome)) {
				return a;
			}
		}
		return null;
	}

	static List<String> nomes(Set<AssuntoDoPush> assuntos) {
		return assuntos.stream().sorted().map(Enum::name).toList();
	}

	/** O canal do Android e o grupo do iOS. */
	String canal() {
		return name().toLowerCase(Locale.ROOT);
	}

}
