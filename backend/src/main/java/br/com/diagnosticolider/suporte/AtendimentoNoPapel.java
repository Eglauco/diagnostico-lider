package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.relatorio.RelatorioPdfService;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;
import br.com.diagnosticolider.suporte.SuporteDtos.Nota;
import br.com.diagnosticolider.suporte.SuporteDtos.Registro;

/**
 * Um atendimento em PDF. O do líder tem só a conversa que ele viu; o da equipe leva também as notas, o registro e a conferência, para uma
 * auditoria ou um pedido oficial.
 */
@Component
class AtendimentoNoPapel {

	/** Mais do que isto e o arquivo fica pesado demais para abrir: as outras aparecem só pelo nome. */
	private static final int IMAGENS = 40;

	record Campo(String nome, String valor) {
	}

	/** de: "lider", "equipe" ou "sistema". imagem: um data URI que só existe enquanto o PDF é montado. */
	record Fala(String de, String nome, String hora, String texto, String imagem) {
	}

	record Dia(String dia, List<Fala> falas) {
	}

	record Anotado(String quem, String quando, String texto) {
	}

	record Passo(int numero, String quando, String quem, String oQue, String detalhe, String marca) {
	}

	/** O que o template relatorio/atendimento.html usa em "r". passos vazio: a cópia do líder. */
	record NoPapel(String protocolo, String titulo, List<Campo> campos, List<Dia> dias, List<Anotado> notas, List<Passo> passos, String conferencia,
			String rodape) {
	}

	private final BancoDoSuporte banco;

	private final CartoesDoSuporte cartoes;

	private final EquipeDoSuporte equipe;

	private final ImagensDoSuporte imagens;

	private final RelatorioPdfService pdf;

	private final Clock clock;

	AtendimentoNoPapel(BancoDoSuporte banco, CartoesDoSuporte cartoes, EquipeDoSuporte equipe, ImagensDoSuporte imagens, RelatorioPdfService pdf,
			Clock clock) {
		this.banco = banco;
		this.cartoes = cartoes;
		this.equipe = equipe;
		this.imagens = imagens;
		this.pdf = pdf;
		this.clock = clock;
	}

	byte[] doLider(Atendimento a) {
		return pdf.gerar("relatorio/atendimento", new NoPapel(a.protocolo(), titulo(a), campos(a, null, false), falas(a, false), List.of(), List.of(), null,
				rodape(a)));
	}

	byte[] daEquipe(Atendimento a, String email, List<Nota> notas, Registro registro) {
		return pdf.gerar("relatorio/atendimento", new NoPapel(a.protocolo(), titulo(a), campos(a, email, true), falas(a, true),
				notas.stream().map(n -> new Anotado(n.nome(), RegistroNaTela.quando(n.em()), n.texto() == null ? "Texto apagado." : n.texto())).toList(),
				registro.linhas()
					.stream()
					.map(l -> new Passo(l.seq(), RegistroNaTela.quando(l.quando()), l.quem(), l.oQue(), l.detalhe(), l.marca()))
					.toList(),
				registro.conferencia(), rodape(a)));
	}

	private static String titulo(Atendimento a) {
		return a.assunto == null ? "Atendimento do Suporte" : a.assunto;
	}

	private String rodape(Atendimento a) {
		return "Atendimento " + a.protocolo() + ", gerado em " + RegistroNaTela.quando(clock.instant()) + ". Horários de Brasília.";
	}

	private List<Campo> campos(Atendimento a, String email, boolean daEquipe) {
		List<Campo> campos = new ArrayList<>();
		campos.add(new Campo("Quem pediu ajuda", RetratoDaMesa.nome(a)));
		if (email != null) {
			campos.add(new Campo("E-mail", email));
		}
		campos.add(new Campo("Aberto em", RegistroNaTela.quando(a.abertoEm)));
		if (a.quemAtendeu() != null) {
			campos.add(new Campo("Quem atendeu", equipe.daId(a.quemAtendeu()).map(u -> daEquipe ? u.nomeNoPainel() : u.nome()).orElse("Equipe")));
		}
		if (a.encerradoEm != null) {
			campos.add(new Campo("Encerrado em", RegistroNaTela.quando(a.encerradoEm)));
			boolean faltou = !daEquipe && banco.avaliacaoDoFim(a.id, a.reaberturas).filter(BancoDoSuporte.Avaliacao::faltouResolver).isPresent();
			campos.add(new Campo("Como terminou", daEquipe ? FrasesDoSuporte.fimParaAEquipe(a.fim) : FrasesDoSuporte.fim(a.fim, faltou)));
		}
		if (daEquipe) {
			if (a.espera != null) {
				campos.add(new Campo("Espera", ContaDaEspera.tempo(a.espera)));
			}
			if (a.resposta != null) {
				campos.add(new Campo("Primeira resposta", ContaDaEspera.tempo(a.resposta)));
			}
			campos.add(new Campo("Por onde", a.contexto.origem() == Atendimento.Origem.APP ? "Aplicativo" : "Site"));
			if (a.contexto.aparelho() != null) {
				campos.add(new Campo("Aparelho", a.contexto.aparelho() + (a.contexto.versao() == null ? "" : ", versão " + a.contexto.versao())));
			}
			banco.avaliacao(a.id).ifPresent(v -> campos.add(new Campo("Avaliação", dita(v))));
		}
		if (a.contexto.onde() != null) {
			campos.add(new Campo("Onde estava", a.contexto.onde()));
		}
		return campos;
	}

	private String dita(BancoDoSuporte.Avaliacao v) {
		List<String> partes = new ArrayList<>();
		if (v.nota() != null) {
			partes.add("nota " + v.nota());
		}
		if (v.resolveu() != null) {
			partes.add(switch (v.resolveu()) {
				case "SIM" -> "resolveu";
				case "EM_PARTE" -> "resolveu em parte";
				default -> "não resolveu";
			});
		}
		String comentario = cartoes.comentario(v);
		if (comentario != null) {
			partes.add("“" + comentario + "”");
		}
		String tudo = String.join(", ", partes);
		return tudo.substring(0, 1).toUpperCase() + tudo.substring(1);
	}

	private List<Dia> falas(Atendimento a, boolean daEquipe) {
		List<Dia> dias = new ArrayList<>();
		LocalDate ultimo = null;
		int comImagem = 0;
		for (MensagemDoSuporte m : banco.mensagens(a.id, 0)) {
			ZonedDateTime quando = m.criadaEm().atZone(Datas.FUSO);
			if (!quando.toLocalDate().equals(ultimo)) {
				ultimo = quando.toLocalDate();
				dias.add(new Dia(Datas.diaPorExtenso(m.criadaEm()) + " de " + quando.getYear(), new ArrayList<>()));
			}
			String imagem = null;
			String texto;
			if (m.tipo() == Tipo.AVISO) {
				texto = daEquipe ? m.aviso().paraAEquipe(m.autorNome()) : m.aviso().paraOLider(m.autorNome());
			}
			else if (m.tipo() == Tipo.IMAGEM) {
				byte[] bytes = m.imagem().chave() == null || comImagem >= IMAGENS ? null : imagens.paraOPapel(a.id, m.imagem().chave()).orElse(null);
				comImagem += bytes == null ? 0 : 1;
				imagem = bytes == null ? null : "data:image/jpeg;base64," + Base64.getEncoder().encodeToString(bytes);
				texto = bytes != null ? null : m.imagem().chave() == null ? "Imagem apagada: o prazo de guarda acabou." : "Imagem " + m.imagem().chave();
			}
			else {
				String aberto = cartoes.abrir(m);
				texto = aberto == null ? "Texto apagado." : aberto;
			}
			boolean aviso = m.tipo() == Tipo.AVISO;
			String nome = aviso ? null : m.autor() == Quem.LIDER ? RetratoDaMesa.nome(a) : m.autorNome();
			dias.getLast().falas().add(new Fala(aviso ? "sistema" : m.autor() == Quem.LIDER ? "lider" : "equipe", nome, hora(m.criadaEm()), texto, imagem));
		}
		return dias;
	}

	private static String hora(Instant instante) {
		ZonedDateTime q = instante.atZone(Datas.FUSO);
		return "%02d:%02d".formatted(q.getHour(), q.getMinute());
	}

}
