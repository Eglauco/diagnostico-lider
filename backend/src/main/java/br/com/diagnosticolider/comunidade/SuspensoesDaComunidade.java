package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.ConsultasDaComunidade.Cartao;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.ContaSuspensa;
import br.com.diagnosticolider.comunidade.ModeracaoDtos.Suspender;
import br.com.diagnosticolider.portal.AoSuspenderConta;
import br.com.diagnosticolider.portal.ContasSuspensas;
import br.com.diagnosticolider.portal.ContasSuspensas.Suspensa;
import br.com.diagnosticolider.temporeal.TempoReal;

/**
 * Suspender a conta de quem descumpre as regras (V64), no painel: ela sai de todos os aparelhos, não entra mais, e o que publicou sai do ar.
 * A pessoa recebe um e-mail com a regra, o que ela fez e como pedir a revisão. Desfazer devolve a entrada e o que saiu com a suspensão.
 */
@Service
class SuspensoesDaComunidade {

	private final MembroDaComunidadeRepository membros;

	private final ConsultasDaComunidade consultas;

	private final PublicacoesDaComunidade publicacoes;

	private final ContasSuspensas contas;

	private final EmailsDaSuspensao emails;

	private final TempoReal tempoReal;

	private final QuemDaEquipe equipe;

	private final EntradaNaComunidade entrada;

	private final List<AoSuspenderConta> quemAcerta;

	SuspensoesDaComunidade(MembroDaComunidadeRepository membros, ConsultasDaComunidade consultas, PublicacoesDaComunidade publicacoes,
			ContasSuspensas contas, EmailsDaSuspensao emails, TempoReal tempoReal, QuemDaEquipe equipe, EntradaNaComunidade entrada,
			List<AoSuspenderConta> quemAcerta) {
		this.membros = membros;
		this.consultas = consultas;
		this.publicacoes = publicacoes;
		this.contas = contas;
		this.emails = emails;
		this.tempoReal = tempoReal;
		this.equipe = equipe;
		this.entrada = entrada;
		this.quemAcerta = quemAcerta;
	}

	/** codigo: o do perfil na comunidade. */
	@Transactional
	public void suspender(String codigo, Suspender pedido) {
		MotivoDaDenuncia motivo = MotivoDaDenuncia.doId(pedido.motivo())
			.orElseThrow(() -> ErrosDaComunidade.invalido("Escolha a regra que a pessoa descumpriu.", "motivo"));
		String explicacao = pedido.explicacao() == null ? "" : pedido.explicacao().strip();
		if (explicacao.isEmpty()) {
			throw ErrosDaComunidade.invalido("Conte o que a pessoa fez: isso vai no e-mail que ela recebe.", "explicacao");
		}
		if (explicacao.length() > RegrasDaComunidade.EXPLICACAO_DA_SUSPENSAO) {
			throw ErrosDaComunidade.invalido("A explicação pode ter até 500 caracteres.", "explicacao");
		}
		Long conta = membros.findByCodigo(codigo)
			.map(MembroDaComunidade::getContaId)
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado("Este perfil não existe mais."));
		QuemDaEquipe.Autor autor = equipe.agora();
		Instant agora = entrada.agora();
		Suspensa s = contas.suspender(conta, motivo.id(), explicacao, autor.id(), autor.nome(), agora);
		publicacoes.tirarAsDe(conta, agora);
		tempoReal.fechar(conta);
		emails.suspensa(s, motivo, tudo(quemAcerta.stream().map(q -> q.aoSuspender(conta, agora))));
	}

	@Transactional
	public void desfazer(String id) {
		Instant agora = entrada.agora();
		Suspensa s = contas.desfazer(PerguntasAoMentor.numero(id, "Não achamos esta suspensão."), equipe.agora().nome(), agora);
		publicacoes.devolverAsDe(s.contaId());
		emails.desfeita(s, tudo(quemAcerta.stream().map(q -> q.aoVoltar(s.contaId(), agora))));
	}

	/** O que cada um tem a contar, num parágrafo só (nulo: ninguém tem nada). */
	private static String tudo(Stream<String> frases) {
		String texto = frases.filter(Objects::nonNull).collect(Collectors.joining(" "));
		return texto.isEmpty() ? null : texto;
	}

	/** As contas suspensas hoje, a mais recente primeiro. codigo: nulo se a pessoa nunca abriu a comunidade. */
	@Transactional(readOnly = true)
	public List<ContaSuspensa> lista() {
		List<Suspensa> valendo = contas.valendo();
		Map<Long, Cartao> cartoes = consultas.cartoes(valendo.stream().map(Suspensa::contaId).toList());
		return valendo.stream().map(s -> {
			Cartao c = cartoes.get(s.contaId());
			return new ContaSuspensa(String.valueOf(s.id()), c == null ? null : c.codigo(), s.nome(), s.email(),
					MotivoDaDenuncia.doId(s.motivo()).map(MotivoDaDenuncia::nome).orElse(s.motivo()), s.explicacao(), s.em(), s.por(), s.teste());
		}).toList();
	}

}
