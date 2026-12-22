package br.com.diagnosticolider.comunidade;

import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.portal.AoExcluirConta;

/**
 * Quando uma conta sai, as respostas, as reações e os "Eu também" dela saem em cascata, mas os posts, as respostas e as
 * perguntas dos colegas guardam esses números (respostas, "Ajudou", "Apoio", "Eu também"). Aqui eles são recontados, só
 * onde a pessoa tinha participado. Os avisos no sino dos colegas que citam as conversas dela também saem.
 */
@Component
class ComunidadeAoExcluirConta implements AoExcluirConta {

	private final ConsultasDaComunidade comunidade;

	private final ConsultasDasPerguntas perguntas;

	ComunidadeAoExcluirConta(ConsultasDaComunidade comunidade, ConsultasDasPerguntas perguntas) {
		this.comunidade = comunidade;
		this.perguntas = perguntas;
	}

	@Override
	public Runnable preparar(long contaId) {
		ConsultasDaComunidade.Participacao participacao = comunidade.participacaoDe(contaId);
		Set<Long> marcadas = perguntas.marcadasPor(contaId);
		comunidade.apagarAvisosDasConversasDe(contaId);
		return () -> {
			comunidade.recontar(participacao);
			perguntas.recontarVarias(marcadas);
		};
	}

}
