package br.com.diagnosticolider.mensagens;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.portal.AvisosDoPortal;

/**
 * O sino do combinado: no dia, "Como foi?"; dois dias depois, sem resposta, um lembrete só. O que foi combinado não vai no aviso (o
 * sino não é cifrado): ele abre a conversa, no lugar de responder.
 */
@Component
class AvisosDosCombinados {

	private static final int POR_RODADA = 200;

	private final BancoDosCombinados combinados;

	private final BancoDasConversas conversas;

	private final LideresDaComunidade lideres;

	private final AvisosDoPortal avisos;

	private final EntradaNasMensagens entrada;

	AvisosDosCombinados(BancoDosCombinados combinados, BancoDasConversas conversas, LideresDaComunidade lideres, AvisosDoPortal avisos,
			EntradaNasMensagens entrada) {
		this.combinados = combinados;
		this.conversas = conversas;
		this.lideres = lideres;
		this.avisos = avisos;
		this.entrada = entrada;
	}

	/** Pergunta dos combinados que chegaram na hora. Devolve quantos. */
	@Transactional
	int perguntar() {
		Instant agora = entrada.agora();
		List<Combinado> naHora = combinados.paraPerguntar(agora, agora.minus(RegrasDasMensagens.LEMBRAR_DEPOIS_DE),
				agora.minus(RegrasDasMensagens.PERGUNTA_VALE), POR_RODADA);
		int quantos = 0;
		for (Combinado k : naHora) {
			boolean lembrete = k.perguntadoEm() != null;
			if (combinados.perguntou(k.id(), lembrete, agora)) {
				perguntar(k, lembrete);
				quantos++;
			}
		}
		return quantos;
	}

	private void perguntar(Combinado k, boolean lembrete) {
		Long outra = conversas.daId(k.conversaId()).outra(k.autorId());
		LideresDaComunidade.Lider colega = outra == null ? null : lideres.cartoes(List.of(outra)).get(outra);
		String com = colega == null ? " em uma conversa" : " com " + colega.nome();
		avisos.doCombinado(k.autorId(), chave(k.id()) + ":" + k.remarcado() + (lembrete ? ":lembrete" : ""),
				lembrete ? "Conseguiu fazer o combinado?" : "Como foi o combinado?",
				lembrete ? "Conte como foi o que você combinou" + com + ". Se ainda não deu, dá para remarcar."
						: "Chegou o dia do que você combinou" + com + ". Conte como foi.",
				RegrasDasMensagens.link(conversas.lado(k.conversaId(), k.autorId()).outroCodigo()) + "?combinado=" + k.id());
	}

	/** A pessoa contou como foi, remarcou ou apagou o combinado: a pergunta sai do sino. */
	void resolvido(long combinado) {
		avisos.resolvidoOCombinado(chave(combinado));
	}

	private static String chave(long combinado) {
		return "combinado:" + combinado;
	}

}
