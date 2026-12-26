package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.util.Map;

/**
 * O acesso do mentor ao portal e ao app, guardado junto com o cadastro dele no painel (decisão do dono de 22/12/2026: uma
 * pessoa, um cadastro). Quem cuida das contas é o pacote portal; o cadastro só pede.
 */
public interface AcessoNoCadastro {

	/**
	 * O acesso como o painel mostra. situacao: SEM_ACESSO, ATIVO, DESATIVADO ou SEM_CONTA (a pessoa excluiu a conta: falta
	 * uma senha nova). conta: de quem é a senha do e-mail: MENTOR (a do cadastro), LIDER (a pessoa já tinha conta) ou EQUIPE
	 * (a do painel); nula sem conta. ultimoAcesso: nulo se ainda não entrou. esperando: as perguntas sem resposta das aulas.
	 */
	record Acesso(String situacao, String email, String conta, Instant ultimoAcesso, int esperando) {
	}

	/** O que o painel manda: o e-mail (vazio: o mentor não entra) e a senha (nula ou vazia: fica como está). */
	record Pedido(String email, String senha) {
	}

	/** O acesso de cada mentor que tem um, pelo id, e quantas perguntas esperam os outros. */
	Map<Long, Acesso> todos();

	Acesso de(long mentorId);

	/** Dá o acesso, troca o e-mail ou define a senha, na transação de quem salva o mentor: se algo não vale, nada é salvo. */
	void guardar(long mentorId, String nome, Pedido pedido);

	/** Desativar tira o papel de mentor na hora; as respostas dele ficam. */
	void mudarSituacao(long mentorId, boolean ativo);

}
