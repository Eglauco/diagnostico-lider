package br.com.diagnosticolider.loja;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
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
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;

/**
 * Os pedidos da fila em Excel, para a livraria e o fornecedor: uma linha por pedido, com quem recebe e o
 * endereço completo (os físicos), a escolha (a dedicatória, a turma) e o rastreio. Os mesmos filtros da tela.
 */
@Component
class PlanilhaDaLoja {

	private static final String[] COLUNAS = { "Pedido", "Feito em", "Item", "Créditos", "Situação", "Etapa", "Líder", "E-mail",
			"Empresa", "Escolha", "Quem recebe", "CEP", "Rua", "Número", "Complemento", "Bairro", "Cidade", "UF", "Rastreio" };

	private static final int[] LARGURAS = { 9, 17, 34, 10, 14, 16, 28, 30, 24, 40, 26, 11, 30, 9, 18, 18, 20, 5, 16 };

	private final LojaDoPainel painel;

	private final PedidoDaLojaRepository pedidos;

	private final Clock clock;

	PlanilhaDaLoja(LojaDoPainel painel, PedidoDaLojaRepository pedidos, Clock clock) {
		this.painel = painel;
		this.pedidos = pedidos;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public byte[] gerar(String situacao, String busca, Long item, Long empresa) {
		List<LojaDtos.PedidoNaFila> fila = painel.fila(situacao, busca, item, empresa);
		Map<Long, PedidoDaLoja> porId = pedidos.findAllById(fila.stream().map(f -> Long.valueOf(f.numero())).toList())
			.stream()
			.collect(Collectors.toMap(PedidoDaLoja::getId, Function.identity()));
		try (XSSFWorkbook livro = new XSSFWorkbook(); ByteArrayOutputStream saida = new ByteArrayOutputStream()) {
			Sheet aba = livro.createSheet("Pedidos");
			Font negrito = livro.createFont();
			negrito.setBold(true);
			CellStyle cabecalho = livro.createCellStyle();
			cabecalho.setFont(negrito);
			cabecalho.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
			cabecalho.setFillPattern(FillPatternType.SOLID_FOREGROUND);
			cabecalho.setBorderBottom(BorderStyle.THIN);
			CellStyle data = livro.createCellStyle();
			data.setDataFormat(livro.createDataFormat().getFormat("dd/mm/yyyy hh:mm"));
			CellStyle milhar = livro.createCellStyle();
			milhar.setDataFormat(livro.createDataFormat().getFormat("#,##0"));

			Row titulo = aba.createRow(0);
			titulo.createCell(0).setCellValue("Pedidos da Store · exportado em "
					+ FormatosDaLoja.diaComHora(clock.instant()) + " · " + fila.size() + (fila.size() == 1 ? " pedido" : " pedidos"));
			Row topo = aba.createRow(2);
			for (int c = 0; c < COLUNAS.length; c++) {
				Cell cel = topo.createCell(c);
				cel.setCellValue(COLUNAS[c]);
				cel.setCellStyle(cabecalho);
				aba.setColumnWidth(c, LARGURAS[c] * 256);
			}
			int linha = 3;
			for (LojaDtos.PedidoNaFila f : fila) {
				PedidoDaLoja p = porId.get(Long.valueOf(f.numero()));
				Endereco e = p == null ? null : p.getEndereco();
				Row r = aba.createRow(linha++);
				r.createCell(0).setCellValue(Long.parseLong(f.numero()));
				Cell quando = r.createCell(1);
				quando.setCellValue(LocalDateTime.ofInstant(f.feitoEm(), Datas.FUSO));
				quando.setCellStyle(data);
				r.createCell(2).setCellValue(f.item());
				Cell preco = r.createCell(3);
				preco.setCellValue(f.preco());
				preco.setCellStyle(milhar);
				r.createCell(4).setCellValue(situacao(f));
				r.createCell(5).setCellValue(f.etapas().get(Math.min(f.etapa(), f.etapas().size() - 1)));
				r.createCell(6).setCellValue(f.lider());
				r.createCell(7).setCellValue(texto(f.email()));
				r.createCell(8).setCellValue(f.empresa() == null ? "Sem empresa" : f.empresa());
				r.createCell(9).setCellValue(texto(f.escolha()));
				r.createCell(10).setCellValue(e == null ? "" : texto(e.nome()));
				r.createCell(11).setCellValue(e == null ? "" : texto(e.cep()));
				r.createCell(12).setCellValue(e == null ? "" : texto(e.rua()));
				r.createCell(13).setCellValue(e == null ? "" : texto(e.numero()));
				r.createCell(14).setCellValue(e == null ? "" : texto(e.complemento()));
				r.createCell(15).setCellValue(e == null ? "" : texto(e.bairro()));
				r.createCell(16).setCellValue(e == null ? texto(p == null ? null : p.getEnderecoCidade()) : texto(e.cidade()));
				r.createCell(17).setCellValue(e == null ? texto(p == null ? null : p.getEnderecoUf()) : texto(e.uf()));
				r.createCell(18).setCellValue(texto(f.rastreio()));
			}
			if (!fila.isEmpty()) {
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

	private static String situacao(LojaDtos.PedidoNaFila f) {
		return switch (f.situacao()) {
			case "aberto" -> f.aguardaAprovacao() ? "Aguardando aprovação" : "Em andamento";
			case "concluido" -> "Concluído";
			case "cancelado" -> "Cancelado";
			case "recusado" -> "Recusado";
			default -> f.situacao();
		};
	}

	private static String texto(String s) {
		return s == null ? "" : s;
	}

}
