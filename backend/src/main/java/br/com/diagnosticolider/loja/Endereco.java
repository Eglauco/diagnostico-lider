package br.com.diagnosticolider.loja;

/** O endereço de entrega de um item físico (já conferido: CEP com 8 dígitos, UF com 2 letras). */
record Endereco(String nome, String cep, String rua, String numero, String complemento, String bairro, String cidade,
		String uf) {

	/** "Rua das Palmeiras, 120, Apto. 401 · Belo Horizonte, MG". */
	String linha() {
		return rua + ", " + numero + (complemento == null || complemento.isBlank() ? "" : ", " + complemento) + " · " + cidade
				+ ", " + uf;
	}

}
