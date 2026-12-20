package br.com.diagnosticolider.comunidade;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.portal.PortalService;

/** O que os testes da comunidade montam: as pessoas, os membros, os posts e as respostas. */
final class DadosDeTeste {

	/** Terça, 15 de dezembro de 2026, 12h em Brasília. */
	static final Instant AGORA = Instant.parse("2026-12-15T15:00:00Z");

	/** A comunidade de todos (desde 19/12/2026 uma só). */
	static final String COMUNIDADE = RegrasDaComunidade.ABERTA;

	private DadosDeTeste() {
	}

	static PortalService.Pessoa lider(long conta, String nome) {
		return new PortalService.Pessoa(conta, "conta" + conta + "@exemplo.test", nome, true, false, false, "PLATO", "Platô",
				"Visibilidade", "VISIBILIDADE", List.of(), "Vale Norte", false, null, null);
	}

	static PortalService.Pessoa equipe(long conta) {
		return new PortalService.Pessoa(conta, "equipe@exemplo.test", "Equipe do Painel", false, false, true, null, null, null, null,
				List.of(), null, false, null, null);
	}

	/** A equipe do painel vendo a empresa que escolheu no portal (empresa nula: os líderes sem empresa). */
	static PortalService.Pessoa equipeVendo(long conta, Long empresa, String nome) {
		return new PortalService.Pessoa(conta, "equipe@exemplo.test", "Equipe do Painel", false, false, true, null, null, null, null,
				List.of(), null, false, null, new PortalService.Visao(empresa, nome));
	}

	/** Um gestor que não fez o diagnóstico. */
	static PortalService.Pessoa gestor(long conta) {
		return new PortalService.Pessoa(conta, "gestor@exemplo.test", "Gestor da Vale", false, true, false, null, null, null, null,
				List.of(), null, false, null, null);
	}

	static MembroDaComunidade membro(long conta, String codigo, String comunidade, boolean aceitou) {
		MembroDaComunidade m = new MembroDaComunidade(conta, codigo, comunidade, "", AGORA.minusSeconds(86_400 * 40));
		if (aceitou) {
			m.aceitarRegras(AGORA.minusSeconds(86_400 * 30));
		}
		return m;
	}

	/** Uma conversa de um autor, criada horas antes de AGORA. */
	static PostDaComunidade conversa(long id, Long autor, double horasAtras) {
		PostDaComunidade p = PostDaComunidade.conversa(COMUNIDADE, autor, "Conversa " + id, null, "conversa " + id,
				AGORA.minusSeconds((long) (horasAtras * 3600)));
		ReflectionTestUtils.setField(p, "id", id);
		return p;
	}

	/** Uma conversa com respostas e "Ajudou" (para as em alta). */
	static PostDaComunidade quente(long id, Long autor, double horasAtras, int respostas, int ajudou) {
		PostDaComunidade p = conversa(id, autor, horasAtras);
		ReflectionTestUtils.setField(p, "respostas", respostas);
		ReflectionTestUtils.setField(p, "ajudou", ajudou);
		return p;
	}

	/** O ritual da semana, da própria comunidade, fixado no alto. */
	static PostDaComunidade ritualFixado(long id, double horasAtras) {
		PostDaComunidade p = conversa(id, null, horasAtras);
		ReflectionTestUtils.setField(p, "tipo", PostDaComunidade.Tipo.RITUAL);
		ReflectionTestUtils.setField(p, "fixado", true);
		return p;
	}

	static RespostaDaComunidade resposta(long id, long post, Long pai, long autor) {
		RespostaDaComunidade r = new RespostaDaComunidade(post, pai, autor, "Resposta " + id, "resposta " + id, AGORA.minusSeconds(600));
		ReflectionTestUtils.setField(r, "id", id);
		return r;
	}

	/** Uma pergunta ao mentor na aula a12 de "feedback-que-move", feita horas antes de AGORA. */
	static PerguntaDaAula pergunta(long id, long conta, double horasAtras, int euTambem, Long resposta) {
		return pergunta(id, conta, "a12", horasAtras, euTambem, resposta);
	}

	static PerguntaDaAula pergunta(long id, long conta, String aula, double horasAtras, int euTambem, Long resposta) {
		PerguntaDaAula p = new PerguntaDaAula(conta, COMUNIDADE, "feedback-que-move", aula, "Pergunta " + id, null, "pergunta " + id,
				AGORA.minusSeconds((long) (horasAtras * 3600)));
		ReflectionTestUtils.setField(p, "id", id);
		ReflectionTestUtils.setField(p, "euTambem", euTambem);
		ReflectionTestUtils.setField(p, "respostaId", resposta);
		return p;
	}

	/** Uma resposta do mentor na aula a12 de "feedback-que-move". */
	static RespostaDoMentor respostaDoMentor(long id, String aula, double horasAtras) {
		RespostaDoMentor r = new RespostaDoMentor("feedback-que-move", aula, "Resposta do mentor " + id,
				AGORA.minusSeconds((long) (horasAtras * 3600)), 5L, "Ana da Equipe");
		ReflectionTestUtils.setField(r, "id", id);
		return r;
	}

	/** Uma denúncia aberta, recebida horas antes de AGORA, com uma pessoa. */
	static DenunciaDaComunidade denuncia(long id, DenunciaDaComunidade.Alvo alvo, long alvoId, long autor, MotivoDaDenuncia motivo,
			double horasAtras) {
		DenunciaDaComunidade d = new DenunciaDaComunidade(id, alvo, alvoId, COMUNIDADE, autor, motivo, "Trecho denunciado",
				AGORA.minusSeconds((long) (horasAtras * 3600)));
		ReflectionTestUtils.setField(d, "pessoas", 1);
		return d;
	}

	/** Confere o status e o texto do erro, em "detail" e em "mensagem". */
	static void erro(Throwable e, int status, String mensagem) {
		assertThat(e).isInstanceOf(ErrorResponseException.class);
		ErrorResponseException erro = (ErrorResponseException) e;
		assertThat(erro.getStatusCode().value()).isEqualTo(status);
		assertThat(erro.getBody().getDetail()).isEqualTo(mensagem);
		assertThat(erro.getBody().getProperties()).containsEntry("mensagem", mensagem);
	}

}
