package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.portal.PortalService.Pessoa;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.SuporteDtos.Nota;
import br.com.diagnosticolider.suporte.SuporteDtos.Registro;

/**
 * O atendimento em PDF: a cópia que o líder pede por e-mail e o arquivo da equipe, com as notas e o registro. Os dois pedidos ficam anotados
 * antes de o arquivo sair. Montar o PDF demora: nada disso segura uma conexão do banco.
 */
@Component
class CopiaDoAtendimento {

	record Arquivo(String nome, byte[] pdf) {
	}

	private final BancoDoSuporte banco;

	private final RegistroDoSuporte registro;

	private final RegistroNaTela naTela;

	private final RetratoDaMesa retrato;

	private final AtendimentoNoPapel papel;

	private final EmailsDoSuporte emails;

	private final RitmoDoSuporte ritmo;

	private final TransactionTemplate transacao;

	private final Clock clock;

	CopiaDoAtendimento(BancoDoSuporte banco, RegistroDoSuporte registro, RegistroNaTela naTela, RetratoDaMesa retrato, AtendimentoNoPapel papel,
			EmailsDoSuporte emails, RitmoDoSuporte ritmo, PlatformTransactionManager transacoes, Clock clock) {
		this.banco = banco;
		this.registro = registro;
		this.naTela = naTela;
		this.retrato = retrato;
		this.papel = papel;
		this.emails = emails;
		this.ritmo = ritmo;
		this.transacao = new TransactionTemplate(transacoes);
		this.clock = clock;
	}

	/** Vai para o e-mail da conta, nunca para outro endereço. A que não saiu não conta no limite. */
	void paraOLider(Pessoa p, long id) {
		banco.daConta(p.contaId(), id).orElseThrow(ErrosDoSuporte::naoEncontrado);
		ritmo.copia(p.contaId());
		try {
			Atendimento a = anotar(id, "COPIA", Quem.LIDER, null, null);
			if (!emails.copia(a, p.email(), papel.doLider(a))) {
				throw RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE, "Não conseguimos mandar a cópia agora. Tente de novo em alguns minutos.");
			}
		}
		catch (RuntimeException e) {
			ritmo.devolverCopia(p.contaId());
			throw e;
		}
	}

	Arquivo paraAEquipe(long eu, long id) {
		Atendimento a = anotar(id, "EXPORTOU", Quem.EQUIPE, eu, "o atendimento em PDF");
		Registro r = naTela.doAtendimento(id);
		List<Nota> notas = retrato.notas(eu, id);
		String email = a.contaId == null ? null : banco.email(a.contaId).orElse(null);
		return new Arquivo("atendimento-" + a.protocolo() + ".pdf", papel.daEquipe(a, email, notas, r));
	}

	private Atendimento anotar(long id, String tipo, Quem quem, Long usuario, String detalhe) {
		return transacao.execute(s -> {
			Atendimento a = banco.travar(id).orElseThrow(MesaDoSuporte::naoExiste);
			registro.anotar(a, tipo, quem, usuario, detalhe, RegrasDoSuporte.agora(clock));
			banco.salvar(a);
			return a;
		});
	}

}
