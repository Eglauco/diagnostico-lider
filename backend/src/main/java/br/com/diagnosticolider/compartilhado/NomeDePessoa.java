package br.com.diagnosticolider.compartilhado;

import java.util.List;
import java.util.regex.Pattern;

/** O nome que a pessoa escolhe para si e que os outros líderes veem na comunidade e nas Mensagens. */
public final class NomeDePessoa {

	/**
	 * Quem recebe uma mensagem de "Suporte" ou da "Equipe Liderança" pode acreditar e entregar a senha. Estes nomes são só do atendimento de
	 * verdade, que fala com o líder dentro do Suporte.
	 */
	private static final List<String> DA_EQUIPE = List.of("suporte", "atendimento", "equipe", "admin", "administrador", "administradora", "administracao",
			"moderador", "moderadora", "moderacao", "sac", "central de ajuda", "lideranca adulta");

	private static final Pattern PARECE = Pattern.compile("(?<= )(?:" + String.join("|", DA_EQUIPE) + ")(?= )");

	private NomeDePessoa() {
	}

	/** Sem ligar para acento nem para o disfarce ("Sup0rte", "S.U.P.O.R.T.E"). Só palavras inteiras: "Suporto" pode ser um sobrenome. */
	public static boolean pareceDaEquipe(String nome) {
		return PARECE.matcher(PalavrasOfensivas.limpo(nome)).find();
	}

	/** O que dizer a quem tentou. */
	public static final String USE_O_SEU = "Use o seu nome: este parece o da nossa equipe.";

	/** O nome passa pelo mesmo filtro do que se publica ({@link PalavrasOfensivas}): os outros líderes leem os dois. */
	public static final String SEM_OFENSA = "Use o seu nome: este tem uma palavra que não cabe aqui.";

}
