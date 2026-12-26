package br.com.diagnosticolider.portal;

import java.util.Set;

/**
 * Os Termos de uso, com as regras da comunidade (a página /termos do site). A App Store e o Google Play pedem o aceite antes de alguém
 * publicar ou conversar (V64). A versão é o dia em que o texto passou a valer.
 */
public final class TermosDeUso {

	/** A mesma de {@code frontend/src/app/compartilhado/termos.ts} e de {@code app/src/dominio/termos.ts}: as três mudam juntas. */
	public static final String VERSAO = "2026-12-27";

	/**
	 * Quem aceitou uma destas não precisa aceitar de novo. O app instalado mostra a versão que ele conhece: quando o texto mudar, a de antes
	 * fica aqui até a maioria atualizar, senão a pessoa aceita e a tela volta.
	 */
	private static final Set<String> VALEM = Set.of(VERSAO);

	/** A resposta (403) de tudo o que publica ou conversa, enquanto a pessoa não aceita. */
	public static final String FALTA_ACEITAR = "Para continuar, aceite os Termos de uso. Se esta tela não apareceu, atualize o aplicativo.";

	private TermosDeUso() {
	}

	static boolean vale(String versao) {
		return versao != null && VALEM.contains(versao);
	}

}
