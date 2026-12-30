package br.com.diagnosticolider.suporte;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.admin.FichaDoLider.ConteudoFeito;
import br.com.diagnosticolider.admin.FichasDosLideres;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.loja.ResumoDaLoja;
import br.com.diagnosticolider.planos.ResumoDoPlano;
import br.com.diagnosticolider.portal.AtividadeNoPortal;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.suporte.SuporteDtos.Aprendendo;
import br.com.diagnosticolider.suporte.SuporteDtos.Lider;
import br.com.diagnosticolider.suporte.SuporteDtos.PedidoDaLoja;

/**
 * Quem está pedindo ajuda, ao lado da conversa: a conta, o plano, onde parou de assistir, os certificados, a Loja e os atendimentos de antes.
 * Só o que ajuda a resolver: o resultado do diagnóstico, por exemplo, não vem para cá.
 */
@Component
class LiderNaMesa {

	private static final int CONTEUDOS = 3;

	private static final int PEDIDOS = 3;

	private static final int ANTERIORES = 5;

	private record Conta(long id, String email, String nome, String foto, String whatsapp, Instant desde, Instant ultimoAcesso, boolean mentor,
			boolean equipe, boolean mensagens) {
	}

	private final JdbcClient consultas;

	private final BancoDoSuporte banco;

	private final HistoricoDoSuporte historico;

	private final AtividadeNoPortal atividade;

	private final CatalogoService catalogo;

	private final CertificadosDoPortal certificados;

	private final ResumoDaLoja loja;

	private final ResumoDoPlano planos;

	LiderNaMesa(JdbcClient consultas, BancoDoSuporte banco, HistoricoDoSuporte historico, AtividadeNoPortal atividade, CatalogoService catalogo,
			CertificadosDoPortal certificados, ResumoDaLoja loja, ResumoDoPlano planos) {
		this.consultas = consultas;
		this.banco = banco;
		this.historico = historico;
		this.atividade = atividade;
		this.catalogo = catalogo;
		this.certificados = certificados;
		this.loja = loja;
		this.planos = planos;
	}

	@Transactional(readOnly = true)
	public Lider doAtendimento(long id) {
		Atendimento a = banco.daId(id).orElseThrow(MesaDoSuporte::naoExiste);
		Conta c = a.contaId == null ? null : conta(a.contaId);
		if (c == null) {
			return new Lider(null, RetratoDaMesa.nome(a), null, null, null, false, false, null, null, List.of(), 0, 0, List.of(), false, List.of(), 1,
					null);
		}
		ResumoDaLoja.DaConta naLoja = loja.daConta(c.id(), PEDIDOS);
		return new Lider(c.id(), c.nome(), c.foto() == null ? null : "/api/admin/suporte/lideres/" + c.id() + "/foto/" + c.foto() + ".jpg", c.email(),
				c.whatsapp(), c.mentor(), c.equipe(), c.desde(), c.ultimoAcesso(), aprendendo(c.email()), certificados.emitidosDaConta(c.id()).size(),
				naLoja.creditos(), naLoja.pedidos().stream().map(p -> new PedidoDaLoja(p.numero(), p.item(), p.situacao(), p.feitoEm())).toList(),
				c.mensagens(), historico.daConta(c.id(), id, ANTERIORES), banco.quantos(c.id()), planos.daConta(c.id()).orElse(null));
	}

	private Conta conta(long id) {
		return consultas.sql("""
				select c.*, exists (select 1 from mentor_acesso m where m.email = c.email and m.ativo) as mentor,
				       exists (select 1 from usuario u where lower(u.email) = c.email and u.ativo) as equipe,
				       coalesce((select j.ligadas from mensagem_ajuste j where j.conta_id = c.id), false) as mensagens
				  from portal_conta c where c.id = :id
				""")
			.param("id", id)
			.query((rs, n) -> new Conta(rs.getLong("id"), rs.getString("email"), rs.getString("nome"), rs.getString("foto"), rs.getString("whatsapp"),
					BancoDoSuporte.instante(rs, "criada_em"), BancoDoSuporte.instante(rs, "ultimo_acesso"), rs.getBoolean("mentor"), rs.getBoolean("equipe"),
					rs.getBoolean("mensagens")))
			.optional()
			.orElse(null);
	}

	/** Os conteúdos em que a pessoa mexeu por último. */
	private List<Aprendendo> aprendendo(String email) {
		AtividadeNoPortal.Atividade feito = atividade.dosEmails(List.of(email)).get(AtividadeNoPortal.chave(email));
		if (feito == null || feito.estado().progresso().isEmpty()) {
			return List.of();
		}
		Map<String, CatalogoService.ConteudoNoMapa> mapa = catalogo.mapa();
		return feito.estado()
			.progresso()
			.entrySet()
			.stream()
			.filter(e -> mapa.containsKey(e.getKey()))
			.map(e -> FichasDosLideres.conteudoFeito(mapa.get(e.getKey()), e.getValue()))
			.sorted(Comparator.comparing(ConteudoFeito::quando, Comparator.nullsLast(Comparator.reverseOrder())))
			.limit(CONTEUDOS)
			.map(f -> new Aprendendo(f.nome(), f.aula(), f.aulaNumero(), f.aulas(), f.parte(), f.concluido(), f.quando()))
			.toList();
	}

}
