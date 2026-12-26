package br.com.diagnosticolider.mensagens;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;

/**
 * Uma conversa do jeito que uma pessoa a vê agora: ela (de), a conversa e o lado dela (nulos: as duas nunca se escreveram), a outra
 * pessoa (nula: excluiu a conta) e o que a outra escolheu.
 */
record Vista(EntradaNasMensagens.Contexto de, String codigo, Conversa conversa, Lado lado, LideresDaComunidade.Outra outra, Ajuste dela) {

	long eu() {
		return de.conta();
	}

	Long contaDela() {
		return outra == null ? null : outra.conta().contaId();
	}

	QuemPodeEscrever.Situacao situacao() {
		return QuemPodeEscrever.situacao(conversa, eu());
	}

	String nome() {
		return outra == null ? RegrasDasMensagens.CONTA_EXCLUIDA : outra.cartao().nome();
	}

	Vista com(Conversa outraVersao) {
		return new Vista(de, codigo, outraVersao, lado, outra, dela);
	}

}
