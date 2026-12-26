package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.arquivos.ArquivosAApagar;
import br.com.diagnosticolider.portal.AoExcluirConta;
import br.com.diagnosticolider.suporte.Atendimento.Fim;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EscritaDoSuporte.Autor;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;

/**
 * Quem exclui a conta leva o que escreveu no Suporte: os textos, as imagens, o nome e o aparelho saem na hora. Ficam só os números (as horas,
 * o assunto e a nota), que não dizem quem era.
 */
@Component
class SuporteAoExcluirConta implements AoExcluirConta {

	private final BancoDoSuporte banco;

	private final EscritaDoSuporte escrita;

	private final RegistroDoSuporte registro;

	private final EventosDoSuporte eventos;

	private final ArquivosAApagar arquivos;

	private final Clock clock;

	SuporteAoExcluirConta(BancoDoSuporte banco, EscritaDoSuporte escrita, RegistroDoSuporte registro, EventosDoSuporte eventos, ArquivosAApagar arquivos,
			Clock clock) {
		this.banco = banco;
		this.escrita = escrita;
		this.registro = registro;
		this.eventos = eventos;
		this.arquivos = arquivos;
		this.clock = clock;
	}

	@Override
	public Runnable preparar(long contaId) {
		List<Long> ids = banco.daConta(contaId);
		return () -> ids.forEach(this::esvaziar);
	}

	/** Aqui a conta já saiu do banco: o atendimento está sem dono. */
	private void esvaziar(long id) {
		Atendimento a = banco.travar(id).orElse(null);
		if (a == null) {
			return;
		}
		Instant agora = RegrasDoSuporte.agora(clock);
		if (!a.encerrado()) {
			Fim como = a.assumidoEm == null ? Fim.DESISTENCIA : Fim.NAO_RESOLVIDO;
			escrita.aviso(a, Aviso.valueOf(como.name()), Autor.SISTEMA, null, agora);
			a.encerrar(como, Quem.SISTEMA, null, agora);
			registro.anotar(a, "ENCERROU", Quem.SISTEMA, null, "a conta foi excluída", agora);
		}
		registro.anotar(a, "CONTA_EXCLUIDA", Quem.LIDER, null, null, agora);
		a.versao++;
		banco.salvar(a);
		// Lidas com o atendimento travado: uma imagem que chegou neste instante também sai.
		arquivos.anotar(banco.imagens(id).stream().map(chave -> ImagensDoSuporte.caminho(id, chave)).toList(), "A pessoa excluiu a conta (Suporte)");
		banco.semAPessoa(id, agora);
		eventos.mudouNaMesa(a);
	}

}
