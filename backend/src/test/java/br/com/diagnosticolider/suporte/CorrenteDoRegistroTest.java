package br.com.diagnosticolider.suporte;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.CorrenteDoRegistro.Linha;

class CorrenteDoRegistroTest {

	private static final Instant QUANDO = Instant.parse("2026-12-23T13:00:00.123456Z");

	private static Linha linha(int seq, String tipo, String detalhe, byte[] anterior) {
		return new Linha(9, seq, QUANDO.plusSeconds(seq), tipo, Quem.EQUIPE, 4L, null, null, detalhe, anterior,
				CorrenteDoRegistro.marcaDaLinha(9, seq, QUANDO.plusSeconds(seq), tipo, Quem.EQUIPE, 4L, null, null, detalhe, anterior));
	}

	private static List<Linha> corrente(int quantas) {
		List<Linha> linhas = new ArrayList<>();
		byte[] anterior = null;
		for (int i = 1; i <= quantas; i++) {
			Linha l = linha(i, "MENSAGEM", "passo " + i, anterior);
			linhas.add(l);
			anterior = l.esta();
		}
		return linhas;
	}

	@Test
	void umaCorrenteQueNinguemMexeuEstaInteira() {
		List<Linha> c = corrente(5);
		assertThat(CorrenteDoRegistro.conferir(c, 5, c.getLast().esta()).inteira()).isTrue();
		assertThat(CorrenteDoRegistro.conferir(List.of(), 0, null).inteira()).isTrue();
	}

	@Test
	void mudarUmaLinhaAparece() {
		List<Linha> c = corrente(5);
		Linha l = c.get(2);
		c.set(2, new Linha(l.corrente(), l.seq(), l.quando(), l.tipo(), l.quem(), 5L, null, null, l.detalhe(), l.anterior(), l.esta()));
		assertThat(CorrenteDoRegistro.conferir(c, 5, c.getLast().esta()).quebrouEm()).isEqualTo(3);
	}

	@Test
	void refazerSoALinhaMudadaQuebraASeguinte() {
		List<Linha> c = corrente(5);
		c.set(2, linha(3, "MENSAGEM", "outra coisa", c.get(1).esta()));
		assertThat(CorrenteDoRegistro.conferir(c, 5, c.getLast().esta()).quebrouEm()).isEqualTo(4);
	}

	@Test
	void tirarUmaLinhaDoMeioOuDoFimAparece() {
		List<Linha> semUma = corrente(5);
		byte[] ultima = semUma.getLast().esta();
		semUma.remove(1);
		assertThat(CorrenteDoRegistro.conferir(semUma, 5, ultima).quebrouEm()).isEqualTo(2);
		List<Linha> semOFim = corrente(5);
		semOFim.removeLast();
		assertThat(CorrenteDoRegistro.conferir(semOFim, 5, ultima).quebrouEm()).isEqualTo(5);
	}

	@Test
	void aMarcaDaMensagemPrendeOTextoAoLugarEAQuemEscreveu() {
		byte[] sal = new byte[32];
		byte[] texto = "Não consigo entrar".getBytes(StandardCharsets.UTF_8);
		byte[] marca = CorrenteDoRegistro.marcaDaMensagem(sal, 1, Quem.LIDER, texto);
		assertThat(CorrenteDoRegistro.marcaDaMensagem(sal, 1, Quem.LIDER, texto)).isEqualTo(marca);
		assertThat(CorrenteDoRegistro.marcaDaMensagem(sal, 2, Quem.LIDER, texto)).isNotEqualTo(marca);
		assertThat(CorrenteDoRegistro.marcaDaMensagem(sal, 1, Quem.EQUIPE, texto)).isNotEqualTo(marca);
		byte[] outroSal = new byte[32];
		outroSal[0] = 1;
		assertThat(CorrenteDoRegistro.marcaDaMensagem(outroSal, 1, Quem.LIDER, texto)).isNotEqualTo(marca);
	}

}
