package br.com.diagnosticolider.comunidade;

/**
 * A escolha de quem pergunta: o nome não aparece para ninguém (o padrão), só para o mentor ou para todos na aula. A mesma
 * escolha está em frontend/src/app/portal/comunidade/perguntas-do-portal.ts e em app/src/dominio/perguntas.ts.
 */
enum QuemVeONome {
	NINGUEM, MENTOR, TODOS
}
