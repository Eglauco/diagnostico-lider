package br.com.diagnosticolider.comunidade;

import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.portal.AoExcluirConta;

/**
 * Quando uma conta sai, as respostas, as reações, os "Eu também" e os "Resolveu minha dúvida" dela saem em cascata, mas os posts, as respostas e as
 * perguntas dos colegas guardam esses números (respostas, "Ajudou", "Apoio", "Eu também"). Aqui eles são recontados, só
 * onde a pessoa tinha participado. Os avisos no sino dos colegas que citam as conversas dela também saem, e as respostas
 * que só respondiam às perguntas dela. As denúncias do que ela escreveu no mural saem com ela; as das mensagens ficam, sem o
 * nome (MensagensAoExcluirConta).
 */
@Component
class ComunidadeAoExcluirConta implements AoExcluirConta {

	private final ConsultasDaComunidade comunidade;

	private final ConsultasDasPerguntas perguntas;

	private final ConsultasDaModeracao moderacao;

	ComunidadeAoExcluirConta(ConsultasDaComunidade comunidade, ConsultasDasPerguntas perguntas, ConsultasDaModeracao moderacao) {
		this.comunidade = comunidade;
		this.perguntas = perguntas;
		this.moderacao = moderacao;
	}

	@Override
	public Runnable preparar(long contaId) {
		ConsultasDaComunidade.Participacao participacao = comunidade.participacaoDe(contaId);
		Set<Long> marcadas = perguntas.marcadasPor(contaId);
		Set<Long> resolvidas = perguntas.resolvidasPor(contaId);
		Set<Long> respostas = perguntas.respostasDasPerguntasDe(contaId);
		comunidade.apagarAvisosDasConversasDe(contaId);
		moderacao.apagarDaConta(contaId);
		return () -> {
			comunidade.recontar(participacao);
			perguntas.recontarVarias(marcadas);
			perguntas.recontarResolvidas(resolvidas);
			perguntas.apagarSemPergunta(respostas);
		};
	}

}
