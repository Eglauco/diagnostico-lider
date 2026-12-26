package br.com.diagnosticolider.suporte;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;

/** O histórico em Excel, com os mesmos filtros da tela: uma linha por atendimento, sem as conversas. */
@Component
class PlanilhaDoSuporte {

	private static final int LINHAS = 20_000;

	private static final String[] COLUNAS = { "Protocolo", "Aberto em", "Encerrado em", "Líder", "Assunto", "Por onde", "Situação", "Como terminou",
			"Quem atendeu", "Espera (min)", "Primeira resposta (min)", "Conversa (min)", "Vezes que voltou", "Nota", "Resolveu?", "Comentário", "Recado",
			"Teste da equipe" };

	private static final int[] LARGURAS = { 14, 17, 17, 30, 24, 11, 16, 22, 26, 13, 22, 15, 16, 7, 11, 60, 9, 15 };

	private final HistoricoDoSuporte historico;

	private final BancoDoSuporte banco;

	private final CartoesDoSuporte cartoes;

	private final EquipeDoSuporte equipe;

	private final RegistroDoSuporte registro;

	private final TransactionTemplate transacao;

	private final Clock clock;

	PlanilhaDoSuporte(HistoricoDoSuporte historico, BancoDoSuporte banco, CartoesDoSuporte cartoes, EquipeDoSuporte equipe, RegistroDoSuporte registro,
			PlatformTransactionManager transacoes, Clock clock) {
		this.historico = historico;
		this.banco = banco;
		this.cartoes = cartoes;
		this.equipe = equipe;
		this.registro = registro;
		this.transacao = new TransactionTemplate(transacoes);
		this.clock = clock;
	}

	/** Quem baixa fica no registro, antes de o arquivo sair. Montar a planilha demora: nada disso segura uma conexão do banco. */
	byte[] gerar(long eu, HistoricoDoSuporte.Filtro filtro) {
		List<Atendimento> achados = historico.todos(filtro, LINHAS + 1);
		boolean cortou = achados.size() > LINHAS;
		List<Atendimento> lista = cortou ? achados.subList(0, LINHAS) : achados;
		String quantos = (cortou ? "os " : "") + (lista.size() == 1 ? "1 atendimento" : Numeros.milhar(lista.size()) + " atendimentos") + (cortou ? " mais novos" : "");
		transacao.executeWithoutResult(s -> registro.anotarNoGeral("EXPORTOU", Quem.EQUIPE, eu, "o histórico em Excel, com " + quantos));
		Map<Long, Atendente> usuarios = CartoesDoSuporte.porId(equipe.usuarios());
		Map<Long, BancoDoSuporte.Avaliacao> notas = banco.avaliacoes(lista.stream().map(a -> a.id).toList())
			.stream()
			.collect(Collectors.toMap(BancoDoSuporte.Avaliacao::atendimentoId, Function.identity()));
		try (XSSFWorkbook livro = new XSSFWorkbook(); ByteArrayOutputStream saida = new ByteArrayOutputStream()) {
			Sheet aba = livro.createSheet("Atendimentos");
			Font negrito = livro.createFont();
			negrito.setBold(true);
			CellStyle cabecalho = livro.createCellStyle();
			cabecalho.setFont(negrito);
			cabecalho.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
			cabecalho.setFillPattern(FillPatternType.SOLID_FOREGROUND);
			cabecalho.setBorderBottom(BorderStyle.THIN);
			CellStyle data = livro.createCellStyle();
			data.setDataFormat(livro.createDataFormat().getFormat("dd/mm/yyyy hh:mm"));
			CellStyle minutos = livro.createCellStyle();
			minutos.setDataFormat(livro.createDataFormat().getFormat("#,##0.0"));
			CellStyle quebra = livro.createCellStyle();
			quebra.setWrapText(true);

			aba.createRow(0).createCell(0)
				.setCellValue("Atendimentos do Suporte, baixado em " + RegistroNaTela.quando(clock.instant()) + ": "
						+ (cortou ? "só " + quantos + ". Para ver os outros, escolha um período menor" : quantos));
			Row topo = aba.createRow(2);
			for (int c = 0; c < COLUNAS.length; c++) {
				Cell cel = topo.createCell(c);
				cel.setCellValue(COLUNAS[c]);
				cel.setCellStyle(cabecalho);
				aba.setColumnWidth(c, LARGURAS[c] * 256);
			}
			int linha = 3;
			for (Atendimento a : lista) {
				BancoDoSuporte.Avaliacao v = notas.get(a.id);
				Atendente quem = a.quemAtendeu() == null ? null : usuarios.get(a.quemAtendeu());
				Row r = aba.createRow(linha++);
				r.createCell(0).setCellValue(a.protocolo());
				quando(r, 1, a.abertoEm, data);
				quando(r, 2, a.encerradoEm, data);
				r.createCell(3).setCellValue(RetratoDaMesa.nome(a));
				texto(r, 4, a.assunto);
				r.createCell(5).setCellValue(a.contexto.origem() == Atendimento.Origem.APP ? "Aplicativo" : "Site");
				r.createCell(6).setCellValue(switch (a.situacao) {
					case NA_FILA -> "Na fila";
					case EM_ATENDIMENTO -> "Em atendimento";
					case ENCERRADO -> "Encerrado";
				});
				texto(r, 7, a.fim == null ? null : FrasesDoSuporte.fimParaAEquipe(a.fim));
				texto(r, 8, quem == null ? null : quem.nomeNoPainel());
				minutos(r, 9, a.espera, minutos);
				minutos(r, 10, a.resposta, minutos);
				minutos(r, 11, a.conversa == 0 ? null : a.conversa, minutos);
				r.createCell(12).setCellValue(a.reaberturas);
				if (v != null && v.nota() != null) {
					r.createCell(13).setCellValue(v.nota());
				}
				texto(r, 14, v == null || v.resolveu() == null ? null : "SIM".equals(v.resolveu()) ? "Sim" : "NAO".equals(v.resolveu()) ? "Não" : "Em parte");
				String comentario = v == null ? null : cartoes.comentario(v);
				texto(r, 15, comentario);
				if (comentario != null) {
					r.getCell(15).setCellStyle(quebra);
				}
				texto(r, 16, a.recado ? "Sim" : null);
				texto(r, 17, a.teste ? "Sim" : null);
			}
			if (!lista.isEmpty()) {
				aba.setAutoFilter(new CellRangeAddress(2, linha - 1, 0, COLUNAS.length - 1));
			}
			aba.createFreezePane(1, 3);
			livro.write(saida);
			return saida.toByteArray();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static void quando(Row r, int coluna, Instant instante, CellStyle estilo) {
		if (instante != null) {
			Cell c = r.createCell(coluna);
			c.setCellValue(LocalDateTime.ofInstant(instante, Datas.FUSO));
			c.setCellStyle(estilo);
		}
	}

	private static void minutos(Row r, int coluna, Integer segundos, CellStyle estilo) {
		if (segundos != null) {
			Cell c = r.createCell(coluna);
			c.setCellValue(segundos / 60.0);
			c.setCellStyle(estilo);
		}
	}

	private static void texto(Row r, int coluna, String texto) {
		if (texto != null) {
			r.createCell(coluna).setCellValue(texto);
		}
	}

}
