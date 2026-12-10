package br.com.diagnosticolider.conteudos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

class FileirasPersonalizadasTest {

	@Test
	void numeradaVaiAteDezConteudosComoOTop10() {
		FileiraPersonalizada f = new FileiraPersonalizada(Instant.EPOCH);
		f.dados("Os 10 essenciais", "", true, conteudos(10), Instant.EPOCH);
		assertThat(f.getConteudos()).hasSize(10);

		assertThatThrownBy(() -> f.dados("Os 11 essenciais", "", true, conteudos(11), Instant.EPOCH))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("até 10 conteúdos")
			.hasMessageContaining("Os 11 essenciais");
		assertThat(f.getNome()).isEqualTo("Os 10 essenciais");
	}

	@Test
	void comCartoesVaiAteTrintaConteudos() {
		FileiraPersonalizada f = new FileiraPersonalizada(Instant.EPOCH);
		f.dados("Para começar bem", "Escolhidos para o seu primeiro mês", false, conteudos(30), Instant.EPOCH);
		assertThat(f.getConteudos()).hasSize(30);
		assertThat(f.getFrase()).isEqualTo("Escolhidos para o seu primeiro mês");

		assertThatThrownBy(() -> f.dados("Para começar bem", "", false, conteudos(31), Instant.EPOCH)).isInstanceOf(RegraNegocioException.class);
	}

	@Test
	void noPortalEntramSoOsVisiveisNaOrdemDoPainel() {
		FileiraPersonalizada f = new FileiraPersonalizada(Instant.EPOCH);
		f.dados("{nome}, comece por aqui", "", false, conteudos(4), Instant.EPOCH);
		// Um buraco na lista (um conteúdo que saiu só pelo cascade do banco) chega como nulo: fica de fora.
		f.getConteudos().add(1, null);

		assertThat(CatalogoService.itensDaFileira(f, Set.of("conteudo-4", "conteudo-1", "conteudo-3"))).containsExactly("conteudo-1", "conteudo-3", "conteudo-4");
	}

	@Test
	void numeradaNoPortalParaNoDecimo() {
		FileiraPersonalizada f = new FileiraPersonalizada(Instant.EPOCH);
		f.dados("Os essenciais", "", true, conteudos(10), Instant.EPOCH);
		// O painel não deixa passar de 10, mas o portal se garante.
		f.getConteudos().addAll(conteudos(12).subList(10, 12));
		Set<String> todos = conteudos(12).stream().map(Conteudo::getSlug).collect(Collectors.toSet());

		assertThat(CatalogoService.itensDaFileira(f, todos)).hasSize(10).startsWith("conteudo-1").endsWith("conteudo-10");
	}

	@Test
	void codigoDaFileiraNaLista() {
		assertThat(VitrineAdminService.idDaFileira("FILEIRA:12")).isEqualTo(12L);
		assertThat(VitrineAdminService.idDaFileira("FILEIRA:nova-1")).isNull();
		assertThat(VitrineAdminService.idDaFileira("FILEIRA:")).isNull();
		assertThat(VitrineAdminService.idDaFileira("TOP10")).isNull();
		assertThat(VitrineAdminService.idDaFileira("COLECAO:rota-da-ascensao")).isNull();
		assertThat(VitrineAdminService.idDaFileira(null)).isNull();
	}

	private static List<Conteudo> conteudos(int quantos) {
		return IntStream.rangeClosed(1, quantos)
			.mapToObj(n -> new Conteudo(new Categoria("trilhas", 1, Instant.EPOCH), "Conteúdo " + n, "conteudo-" + n, 2026, Instant.EPOCH, "Teste"))
			.toList();
	}

}
