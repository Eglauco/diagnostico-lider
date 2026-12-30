package br.com.diagnosticolider.portal;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** O que trafega na API do Portal do Líder (/api/portal). */
final class PortalDtos {

	private PortalDtos() {
	}

	/** pessoa: null quando ninguém está conectado neste aparelho. */
	record Sessao(PessoaDto pessoa) {
	}

	/**
	 * papeis: LIDER (concluiu o diagnóstico), EQUIPE (painel) e MENTOR (responde as perguntas das aulas dele).
	 * mentor: o cadastro público do mentor (nulo para os outros).
	 * faixa e dimensaoFraca (o nome e o código, que liga aos temas): do diagnóstico individual mais recente (null
	 * para quem não fez; o da empresa não entra no portal). indicados: os conteúdos indicados à pessoa (slugs, o mais recente primeiro).
	 * foto: o endereço da foto de perfil pequena (null sem foto). conta: a marca que o site devolve em cada chamada
	 * ({@link MarcaDaConta}). aceitarTermos: falta aceitar os Termos de uso de hoje. demonstracao: uma conta de demonstração, como a dos
	 * revisores das lojas (a tela diz isso a quem usa). plano: o dela, enquanto há conteúdos exclusivos (nulo: nenhuma tela fala de plano).
	 */
	record PessoaDto(String nome, String email, String inicial, List<String> papeis, String faixa, String faixaTitulo,
			String dimensaoFraca, String dimensaoFracaCodigo, List<String> indicados, String foto, MentorDto mentor, String conta,
			boolean aceitarTermos, boolean demonstracao, AcessoAosExclusivos.NaSessao plano) {

		static PessoaDto de(PortalService.Pessoa p, List<String> indicados, AcessoAosExclusivos.NaSessao plano) {
			List<String> papeis = new ArrayList<>();
			if (p.lider()) {
				papeis.add("LIDER");
			}
			if (p.equipe()) {
				papeis.add("EQUIPE");
			}
			if (p.mentor()) {
				papeis.add("MENTOR");
			}
			String inicial = p.nome().isBlank() ? "?" : p.nome().substring(0, 1).toUpperCase(java.util.Locale.ROOT);
			String foto = p.foto() == null ? null : PerfilDoPortal.endereco(p.foto(), PerfilDoPortal.LARGURAS_DA_FOTO.getFirst());
			return new PessoaDto(p.nome(), p.email(), inicial, papeis, p.faixa(), p.faixaTitulo(), p.dimensaoFraca(),
					p.dimensaoFracaCodigo(), List.copyOf(indicados), foto,
					p.mentor() ? new MentorDto(String.valueOf(p.comoMentor().id()), p.comoMentor().nome()) : null,
					MarcaDaConta.de(p.contaId()), p.aceitarTermos(), p.teste(), plano);
		}

	}

	/** id: o da página do mentor no portal. */
	record MentorDto(String id, String nome) {
	}

	/** Meu perfil: o nome e o WhatsApp (vazio tira o número). */
	record DadosDoPerfil(@Size(max = 300, message = "O nome pode ter até 120 letras.") String nome,
			@Size(max = 40, message = "Tem números a mais: deixe só o DDD e o número, como (11) 98765-4321.") String whatsapp) {
	}

	/** Meu perfil: a senha de agora e a nova. */
	record TrocarSenha(@NotBlank(message = "Digite a sua senha atual.") String senhaAtual,
			@NotBlank(message = "Crie a senha nova.") String novaSenha) {
	}

	/** O perfil depois de salvar e a pessoa como o topo do portal passa a mostrar (o nome, a inicial, a foto). */
	record PerfilSalvo(PerfilDoPortal.Perfil perfil, PessoaDto pessoa) {
	}

	/**
	 * Um aviso do portal: com conteúdo, os segundos assistidos desde o último aviso, na aula que tocava
	 * ("a" + id; o portal de antes não mandava); sem conteúdo (e zero), só que a pessoa está no portal.
	 * aparelho: CELULAR ou COMPUTADOR (sem ele, computador).
	 */
	record Uso(@Size(max = 120) @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*") String conteudo,
			@Size(max = 60) @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*") String aula, @Min(0) @Max(600) int segundos,
			UsoNoPortal.Aparelho aparelho) {
	}

	/**
	 * Uma avaliação de módulo terminada: a chave que o portal gerou para ela (reenviar não duplica), o
	 * conteúdo e o número do módulo, o tempo do começo ao fim (segundos), o aparelho e as respostas.
	 */
	record TentativaEnviada(@NotNull UUID chave, @NotBlank @Size(max = 120) @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*") String conteudo,
			@Min(1) @Max(999) int modulo, @Min(0) @Max(86_400) int duracao, UsoNoPortal.Aparelho aparelho,
			@NotEmpty @Size(max = 60) List<@Valid @NotNull RespostaEnviada> respostas) {
	}

	/** Uma resposta: a pergunta ("p" + id), a alternativa marcada ("q" + id) e os segundos até confirmar. */
	record RespostaEnviada(@NotBlank @Size(max = 24) String pergunta, @Size(max = 24) String alternativa,
			@Min(0) @Max(86_400) int segundos) {
	}

	record PedirCodigo(@NotBlank String email, @NotNull FinalidadeCodigo finalidade) {
	}

	/** termos: a versão dos Termos de uso que a tela mostrou e a pessoa aceitou (nula: um app de antes deles). */
	record Cadastro(@NotBlank String email, @NotBlank String codigo, @NotBlank String senha, @NotBlank String nome,
			@Pattern(regexp = "\\d{4}-\\d{2}-\\d{2}") String termos) {
	}

	/** Quem já tem conta aceita os Termos de uso: a versão que a tela mostrou. */
	record AceitarTermos(@NotBlank String versao) {
	}

	record Entrar(@NotBlank String email, @NotBlank String senha) {
	}

	record NovaSenha(@NotBlank String email, @NotBlank String codigo, @NotBlank String senha) {
	}

	/** Excluir a conta: o e-mail e o código que foi para ele (finalidade EXCLUSAO). */
	record ExcluirConta(@NotBlank String email, @NotBlank String codigo) {
	}

	/** dados: o JSON do front (Minha lista, avaliações, onde parou); null antes do primeiro uso. */
	record Estado(String dados) {
	}

	/** Só o que a pessoa mudou, por campo do estado ("lista", "progresso"…). */
	record MudarEstado(Map<String, MudancasDoEstado.Mudanca> mudancas) {
	}

}
