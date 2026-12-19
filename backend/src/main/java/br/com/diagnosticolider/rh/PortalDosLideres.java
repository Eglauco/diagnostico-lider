package br.com.diagnosticolider.rh;

import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.convite.ParticipacaoService;
import br.com.diagnosticolider.convite.ParticipacaoService.Respondeu;
import br.com.diagnosticolider.portal.AtividadeNoPortal;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.UsoNoPortal;
import br.com.diagnosticolider.portal.UsoNoPortal.UsoDaConta;

/**
 * O Portal do Líder de cada líder, para a aba Líderes do painel: quando criou o acesso, o último acesso,
 * o tempo de estudo, os conteúdos concluídos, os certificados, os créditos e os pedidos na Loja. É um
 * resumo leve (sem as horas e as visitas da aba Desenvolvimento). Só entra quem concluiu o diagnóstico e
 * já criou o acesso ao portal (o portal abre depois do diagnóstico), pelo e-mail de quem respondeu.
 */
@Service
class PortalDosLideres {

	private final ParticipacaoService participacao;

	private final UsoNoPortal uso;

	private final CertificadosDoPortal certificados;

	private final LojaDosLideres loja;

	private final Clock clock;

	PortalDosLideres(ParticipacaoService participacao, UsoNoPortal uso, CertificadosDoPortal certificados, LojaDosLideres loja,
			Clock clock) {
		this.participacao = participacao;
		this.uso = uso;
		this.certificados = certificados;
		this.loja = loja;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	List<DesenvolvimentoDtos.PortalDoLider> daEmpresa(Long empresaId) {
		List<Respondeu> lideres = participacao.responderam(empresaId).stream().filter(l -> l.email() != null).toList();
		if (lideres.isEmpty()) {
			return List.of();
		}
		List<String> emails = lideres.stream().map(Respondeu::email).toList();
		// Desde agora: aqui só contam a conta e onde parou em cada conteúdo, não as horas nem as visitas.
		Map<String, UsoDaConta> usos = uso.dosEmails(emails, clock.instant());
		Map<String, Set<String>> ganhos = certificados.ganhosDosEmails(emails);
		Map<Long, LojaDosLideres.Creditos> creditos = loja.creditosDosLideres(empresaId);

		List<DesenvolvimentoDtos.PortalDoLider> lista = new ArrayList<>();
		for (Respondeu l : lideres) {
			String chave = AtividadeNoPortal.chave(l.email());
			UsoDaConta u = usos.get(chave);
			if (u == null) {
				continue;
			}
			int concluidos = (int) u.estado().progresso().values().stream()
				.filter(Objects::nonNull)
				.filter(p -> Boolean.TRUE.equals(p.concluido()))
				.count();
			LojaDosLideres.Creditos c = creditos.getOrDefault(l.id(), new LojaDosLideres.Creditos(0, 0));
			lista.add(new DesenvolvimentoDtos.PortalDoLider(l.id(), u.contaDesde(), u.ultimoAcesso(), u.segundosNoTotal(), concluidos,
					ganhos.getOrDefault(chave, Set.of()).size(), c.saldo(), c.pedidos()));
		}
		return lista;
	}

}
