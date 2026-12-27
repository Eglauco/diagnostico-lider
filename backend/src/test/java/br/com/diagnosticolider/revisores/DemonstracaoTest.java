package br.com.diagnosticolider.revisores;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.LinksDeApostas;
import br.com.diagnosticolider.compartilhado.PalavrasOfensivas;
import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade;
import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade.Perfil;
import br.com.diagnosticolider.mensagens.DemonstracaoDasMensagens;

/** Os textos da demonstração: o que o arquivo diz precisa caber nas regras das telas, porque ninguém o confere ao gravar. */
class DemonstracaoTest {

	private static final Demonstracao TEXTOS = Demonstracao.ler();

	private static final Set<String> CHAVES = Stream
		.concat(TEXTOS.colegas().stream().map(Demonstracao.Colega::chave), Stream.of(Demonstracao.REVISOR))
		.collect(Collectors.toSet());

	/** Os colegas que respondem as perguntas das aulas. */
	private static final Set<String> MENTORES = TEXTOS.colegas()
		.stream()
		.filter(Demonstracao.Colega::mentor)
		.map(Demonstracao.Colega::chave)
		.collect(Collectors.toSet());

	private static List<Perfil> perfis() {
		return Stream.concat(Stream.of(TEXTOS.conta().perfil()), TEXTOS.colegas().stream().map(Demonstracao.Colega::perfil)).toList();
	}

	private static List<String> tudoOQueAparece() {
		List<String> textos = new ArrayList<>();
		textos.add(TEXTOS.conta().nome());
		TEXTOS.colegas().forEach(c -> textos.add(c.nome()));
		perfis().forEach(p -> {
			textos.add(p.linha());
			textos.add(p.sobre());
			textos.addAll(p.temas());
		});
		TEXTOS.conversas().forEach(c -> {
			textos.add(c.texto());
			c.respostas().forEach(r -> textos.add(r.texto()));
		});
		TEXTOS.perguntas().forEach(p -> {
			textos.add(p.texto());
			if (p.resposta() != null) {
				textos.add(p.resposta().texto());
			}
		});
		TEXTOS.mensagens().forEach(m -> m.falas().forEach(f -> textos.add(f.texto())));
		return textos;
	}

	@Test
	@DisplayName("A conta dos revisores no domínio da marca, e os colegas no domínio reservado")
	void contas() {
		assertThat(TEXTOS.conta().email()).isEqualTo("revisor@liderancaadulta.com.br");
		assertThat(TEXTOS.colegas()).extracting(Demonstracao.Colega::email)
			.allMatch(e -> e.endsWith(Demonstracao.DOS_COLEGAS) && e.equals(e.toLowerCase()))
			.doesNotHaveDuplicates();
		assertThat(CHAVES).hasSize(TEXTOS.colegas().size() + 1);
		assertThat(MENTORES).hasSize(1);
		// Quem é só mentor não estuda; os outros todos têm um estudo.
		assertThat(TEXTOS.colegas()).allSatisfy(c -> assertThat(c.estudo() == null).as(c.nome()).isEqualTo(c.mentor()));
	}

	@Test
	@DisplayName("Uma conta só mostra tudo: ela estuda, erra uma avaliação, conversa, pergunta e tem o que responder")
	void aContaECompleta() {
		var estudo = TEXTOS.conta().estudo();
		assertThat(estudo.concluidos() + estudo.recentes()).isPositive();
		assertThat(estudo.recentes()).as("pontos no ranking do mês").isPositive();
		assertThat(estudo.andamento()).as("Continuar assistindo").isNotEmpty();
		assertThat(estudo.lista()).as("Minha lista").isPositive();
		assertThat(estudo.horario()).as("horário de estudo").isNotNull();
		assertThat(estudo.errou()).as("uma avaliação para rever").isTrue();
		assertThat(TEXTOS.conversas()).filteredOn(c -> c.de().equals(Demonstracao.REVISOR)).as("a conversa dela no mural").isNotEmpty();
		assertThat(TEXTOS.mensagens()).anyMatch(DemonstracaoDasMensagens.Conversa::pedido).anyMatch(m -> m.naoLidas() > 0);

		var dela = TEXTOS.perguntas().stream().filter(p -> p.de().equals(Demonstracao.REVISOR)).toList();
		assertThat(dela).as("as Minhas perguntas, com a resposta da equipe e a de um mentor")
			.extracting(p -> p.resposta() == null ? null : p.resposta().de())
			.contains("EQUIPE")
			.containsAnyElementsOf(MENTORES);
		// Como mentor, ela tem perguntas de outros para responder, e não marca que também quer saber.
		var esperando = TEXTOS.perguntas().stream().filter(p -> p.resposta() == null).toList();
		assertThat(esperando).as("o que responder").hasSizeGreaterThan(1).noneMatch(p -> p.de().equals(Demonstracao.REVISOR));
		assertThat(esperando).allSatisfy(p -> assertThat(p.euTambem()).doesNotContain(Demonstracao.REVISOR));
	}

	@Test
	@DisplayName("Quem escreve, responde ou reage existe, e ninguém reage ao que é seu")
	void quemParticipa() {
		for (DemonstracaoDaComunidade.Conversa c : TEXTOS.conversas()) {
			assertThat(CHAVES).contains(c.de()).containsAll(c.ajudou());
			assertThat(c.ajudou()).doesNotContain(c.de()).doesNotHaveDuplicates();
			LocalTime.parse(c.hora());
			int antes = 0;
			for (int i = 0; i < c.respostas().size(); i++) {
				var r = c.respostas().get(i);
				assertThat(CHAVES).contains(r.de());
				assertThat(r.depois()).as(r.texto()).isGreaterThan(antes);
				antes = r.depois();
				if (r.ajudou() != null) {
					assertThat(CHAVES).containsAll(r.ajudou());
					assertThat(r.ajudou()).doesNotContain(r.de());
				}
				if (r.pai() != null) {
					// Só dois níveis: responde a uma de cima, que não responde a ninguém.
					assertThat(r.pai()).isLessThan(i);
					assertThat(c.respostas().get(r.pai()).pai()).isNull();
				}
			}
		}
		for (DemonstracaoDaComunidade.Pergunta p : TEXTOS.perguntas()) {
			assertThat(CHAVES).contains(p.de()).containsAll(p.euTambem());
			assertThat(p.euTambem()).doesNotContain(p.de());
			assertThat(p.nome()).isIn("NINGUEM", "MENTOR", "TODOS");
			assertThat(p.aula()).isPositive();
			if (p.resposta() != null) {
				assertThat(p.resposta().de()).matches(quem -> quem.equals("EQUIPE") || MENTORES.contains(quem), "a equipe ou um mentor");
				// Ninguém responde nem marca que resolveu o que é seu.
				assertThat(p.resposta().de()).isNotEqualTo(p.de());
				assertThat(CHAVES).containsAll(p.resposta().resolveu() == null ? List.of() : p.resposta().resolveu());
			}
		}
	}

	@Test
	@DisplayName("As mensagens: os dois falam, o pedido só tem um lado e o combinado cai num dia da semana")
	void mensagens() {
		for (DemonstracaoDasMensagens.Conversa m : TEXTOS.mensagens()) {
			assertThat(CHAVES).contains(m.com());
			assertThat(m.iniciou()).isIn("eu", "ela");
			Set<String> quem = new HashSet<>(m.falas().stream().map(DemonstracaoDasMensagens.Fala::de).toList());
			assertThat(quem).isEqualTo(m.pedido() ? Set.of(m.iniciou()) : Set.of("eu", "ela"));
			assertThat(m.falas().getFirst().de()).isEqualTo(m.iniciou());
			m.falas().forEach(f -> {
				LocalTime.parse(f.hora());
				if (f.combinado() != null) {
					DayOfWeek.valueOf(f.combinado());
				}
				if (f.conteudo() != null) {
					assertThat(f.aula()).isPositive();
				}
			});
		}
		assertThat(TEXTOS.mensagens()).extracting(DemonstracaoDasMensagens.Conversa::com).doesNotHaveDuplicates();
	}

	@Test
	@DisplayName("Os textos cabem nos campos")
	void limites() {
		perfis().forEach(p -> {
			assertThat(p.linha()).hasSizeBetween(1, 120);
			assertThat(p.sobre()).hasSizeBetween(1, 1000);
			assertThat(p.temas()).hasSizeBetween(1, 5);
		});
		TEXTOS.conversas().forEach(c -> assertThat(c.texto()).hasSizeBetween(1, 3000));
		TEXTOS.perguntas().forEach(p -> assertThat(p.texto()).hasSizeBetween(1, 600));
	}

	@Test
	@DisplayName("Nada que as regras da comunidade recusam: ofensa, link, telefone, preço ou uma aposta")
	void dentroDasRegras() {
		Pattern fora = Pattern.compile("https?://|www\\.|@|R\\$|\\d{4,}|[—–]", Pattern.CASE_INSENSITIVE);
		assertThat(tudoOQueAparece()).allSatisfy(t -> {
			assertThat(PalavrasOfensivas.palavrao(t)).as(t).isFalse();
			assertThat(LinksDeApostas.tem(t)).as(t).isFalse();
			assertThat(fora.matcher(t).find()).as(t).isFalse();
		});
	}

}
