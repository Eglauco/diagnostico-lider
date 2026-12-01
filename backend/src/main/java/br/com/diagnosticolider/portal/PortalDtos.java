package br.com.diagnosticolider.portal;

import java.util.ArrayList;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** O que trafega na API do Portal do Líder (/api/portal). */
final class PortalDtos {

	private PortalDtos() {
	}

	/** pessoa: null quando ninguém está conectado neste aparelho. */
	record Sessao(PessoaDto pessoa) {
	}

	/**
	 * papeis: LIDER (concluiu o diagnóstico), GESTOR (acompanha alguma empresa), EQUIPE (painel).
	 * faixa e dimensaoFraca: do diagnóstico mais recente (null para quem não fez).
	 */
	record PessoaDto(String nome, String email, String inicial, List<String> papeis, String faixa, String faixaTitulo,
			String dimensaoFraca, List<PortalService.EmpresaAcompanhada> empresas) {

		static PessoaDto de(PortalService.Pessoa p) {
			List<String> papeis = new ArrayList<>();
			if (p.lider()) {
				papeis.add("LIDER");
			}
			if (p.gestor()) {
				papeis.add("GESTOR");
			}
			if (p.equipe()) {
				papeis.add("EQUIPE");
			}
			String inicial = p.nome().isBlank() ? "?" : p.nome().substring(0, 1).toUpperCase(java.util.Locale.ROOT);
			return new PessoaDto(p.nome(), p.email(), inicial, papeis, p.faixa(), p.faixaTitulo(), p.dimensaoFraca(),
					p.empresas());
		}

	}

	record PedirCodigo(@NotBlank String email, @NotNull FinalidadeCodigo finalidade) {
	}

	record Cadastro(@NotBlank String email, @NotBlank String codigo, @NotBlank String senha, @NotBlank String nome) {
	}

	record Entrar(@NotBlank String email, @NotBlank String senha) {
	}

	record NovaSenha(@NotBlank String email, @NotBlank String codigo, @NotBlank String senha) {
	}

	/** dados: o JSON do front (Minha lista, avaliações, onde parou); null antes do primeiro uso. */
	record Estado(String dados) {
	}

}
