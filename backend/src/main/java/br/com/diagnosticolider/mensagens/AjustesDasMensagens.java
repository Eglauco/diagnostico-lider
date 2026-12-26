package br.com.diagnosticolider.mensagens;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.FilaDeDenuncias;
import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.mensagens.EntradaNasMensagens.Contexto;
import br.com.diagnosticolider.mensagens.MensagensDtos.Ajustar;
import br.com.diagnosticolider.mensagens.MensagensDtos.Ajustes;
import br.com.diagnosticolider.portal.PortalService;

/** As escolhas da pessoa nas Mensagens: ligar ou desligar, mostrar quando leu, o texto no aviso do celular e o e-mail. */
@Service
class AjustesDasMensagens {

	private static final String ACEITE_AS_REGRAS = "Para ativar as mensagens, aceite as regras da comunidade.";

	private final BancoDasConversas conversas;

	private final LideresDaComunidade lideres;

	private final FilaDeDenuncias denuncias;

	private final EventosDasMensagens eventos;

	private final RitmoDasMensagens ritmo;

	private final EntradaNasMensagens entrada;

	AjustesDasMensagens(BancoDasConversas conversas, LideresDaComunidade lideres, FilaDeDenuncias denuncias, EventosDasMensagens eventos,
			RitmoDasMensagens ritmo, EntradaNasMensagens entrada) {
		this.conversas = conversas;
		this.lideres = lideres;
		this.denuncias = denuncias;
		this.eventos = eventos;
		this.ritmo = ritmo;
		this.entrada = entrada;
	}

	@Transactional(readOnly = true)
	Ajustes ler(Contexto de) {
		Ajuste a = de.ajuste();
		boolean suspensa = a.suspensa(de.agora());
		return new Ajustes(a.ligadas(), a.mostrarLeitura(), a.textoNoAviso(), a.porEmail(), de.eu().aceitouRegras(), suspensa ? a.suspensaAte() : null,
				suspensa ? denuncias.ultimaPausa(de.conta()).map(String::valueOf).orElse(null) : null);
	}

	/** Muda só o que veio. Ligar vale também como o aceite das regras da comunidade, quando a tela avisou. */
	@Transactional
	Ajustes mudar(PortalService.Pessoa pessoa, Contexto de, Ajustar novo) {
		ritmo.mexer(de.conta());
		LideresDaComunidade.Eu eu = de.eu();
		if (Boolean.TRUE.equals(novo.ligadas()) && !eu.aceitouRegras()) {
			if (!Boolean.TRUE.equals(novo.aceitoAsRegras())) {
				throw ErrosDasMensagens.proibido(ACEITE_AS_REGRAS);
			}
			eu = lideres.aceitarRegras(pessoa);
		}
		conversas.salvarAjuste(de.conta(), novo.ligadas(), novo.mostrarLeitura(), novo.textoNoAviso(), novo.porEmail(), entrada.agora());
		eventos.lista(de.conta());
		return ler(de.com(eu, conversas.ajuste(de.conta())));
	}

}
