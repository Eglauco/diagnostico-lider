package br.com.diagnosticolider.acompanhamento;

import java.util.List;

import br.com.diagnosticolider.convite.ConviteEmail;
import br.com.diagnosticolider.convite.ParticipacaoService.Devolvido;
import br.com.diagnosticolider.convite.ParticipacaoService.Pendente;
import br.com.diagnosticolider.empresa.PaletaMarca;

/**
 * O que o template email/gestor.html usa, no relatório diário e no aviso de encerramento (fim: a participação final,
 * sem o resultado do grupo, que a equipe envia depois, desde 20/12/2026). Desde 21/12/2026 o e-mail não leva a nenhuma
 * página: o Portal do Gestor saiu. Público porque o Thymeleaf lê os campos por reflexão.
 *
 * @param rotulo     linha pequena acima do título ("Acompanhamento da participação · 25 de novembro")
 * @param novidade   o que mudou desde o último relatório ("+3 desde o último relatório")
 * @param placar     as partes da barra (só as que têm alguém)
 * @param pendentes  os primeiros de quem falta; outrosPendentes: quantos ficaram só no PDF
 * @param anexos     nomes legíveis do que vai anexado
 */
public record GestorEmail(String empresa, String sigla, ConviteEmail.Logo logo, PaletaMarca.Tema tema, boolean fim,
		String rotulo, String titulo, String subtitulo, String novidade, String prazo, List<Parte> placar,
		List<Pendente> pendentes, int outrosPendentes, List<Devolvido> devolvidos, List<String> anexos, String rodape) {

	public record Parte(String rotulo, int quantidade, int percentual, String cor) {
	}

}
