package br.com.diagnosticolider.arquivos;

import java.util.Optional;

/**
 * Onde ficam todos os arquivos da plataforma: o bucket S3 (regra do projeto: nenhum arquivo no banco nem no disco
 * do servidor; o banco guarda só a chave ou a versão). Os caminhos são relativos à pasta do ambiente:
 * "empresas/12/logo-v3.png" vira "producao/empresas/12/logo-v3.png" no bucket. Os arquivos são gravados uma vez,
 * com nome versionado: nunca mudam depois de gravados.
 */
public interface Armazenamento {

	void gravar(String caminho, byte[] conteudo, String tipo);

	Optional<byte[]> ler(String caminho);

	void apagar(String caminho);

	/** Endereço assinado para o navegador baixar o arquivo direto do bucket, sem passar pelo backend. */
	String urlDireta(String caminho);

	/** Deixa o bucket pronto na subida (a pasta do ambiente e o CORS). */
	void preparar();

	/** Para os logs: onde os arquivos estão indo. */
	String descricao();

}
