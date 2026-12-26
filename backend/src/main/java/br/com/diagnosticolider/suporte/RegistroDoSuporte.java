package br.com.diagnosticolider.suporte;

import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.mensagens.CifraDasMensagens;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.CorrenteDoRegistro.Conferencia;
import br.com.diagnosticolider.suporte.CorrenteDoRegistro.Linha;

/**
 * O registro para auditoria (suporte_registro): quem fez o quê e quando, em cada atendimento e no Suporte inteiro. Só acrescenta: o
 * banco recusa mudar ou apagar uma linha. O detalhe nunca leva o texto de uma mensagem nem o nome, o e-mail ou o IP de um líder. Os nomes
 * de quem atende aparecem. O de um atendimento sai com ele, no fim do prazo de guarda; o do Suporte inteiro fica.
 */
@Component
class RegistroDoSuporte {

	/** A corrente do que não é de um atendimento: a presença da equipe, os horários, os ajustes, as exportações. */
	static final long GERAL = 0;

	/** Duas linhas da corrente geral ao mesmo tempo esperam uma pela outra (o número é só o nome da trava). */
	private static final long TRAVA = 60_231_226L;

	/** Um atendimento inteiro, lido de uma vez só: com a conversa andando, cada consulta sozinha veria um instante diferente. */
	record Lido(Atendimento atendimento, List<Linha> linhas, List<MensagemDoSuporte> mensagens) {
	}

	/** O que a conferência de um atendimento achou: a corrente, os textos e as imagens. */
	record Achado(int linhas, Integer quebrouEm, int mensagens, List<Long> mudadas, boolean semTextos) {

		boolean integro() {
			return quebrouEm == null && mudadas.isEmpty();
		}

	}

	private final JdbcClient banco;

	private final CifraDasMensagens cifra;

	private final Clock clock;

	RegistroDoSuporte(JdbcClient banco, CifraDasMensagens cifra, Clock clock) {
		this.banco = banco;
		this.cifra = cifra;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ anotar

	/** Um passo do atendimento, que precisa estar travado e ser gravado depois (a última linha fica nele). */
	void anotar(Atendimento a, String tipo, Quem quem, Long usuario, String detalhe, Instant agora) {
		anotar(a, tipo, quem, usuario, null, null, detalhe, agora);
	}

	/**
	 * Uma mensagem: a marca prova o texto sem guardar o texto. Numa imagem, texto é o nome do arquivo, que é a impressão digital do que
	 * há dentro dele ({@link ImagensDoSuporte}): trocar o arquivo também aparece.
	 */
	void anotarMensagem(Atendimento a, MensagemDoSuporte m, String texto) {
		byte[] marca = a.sal == null ? null : CorrenteDoRegistro.marcaDaMensagem(a.sal, m.seq(), m.autor(), texto.getBytes(StandardCharsets.UTF_8));
		String detalhe = m.imagem() == null ? null : m.imagem().largura() + " x " + m.imagem().altura();
		anotar(a, m.tipo().name(), m.autor(), m.usuarioId(), m.seq(), marca, detalhe, m.criadaEm());
	}

	private void anotar(Atendimento a, String tipo, Quem quem, Long usuario, Long mensagem, byte[] marca, String detalhe, Instant agora) {
		int seq = a.registroSeq + 1;
		byte[] esta = CorrenteDoRegistro.marcaDaLinha(a.id, seq, agora, tipo, quem, usuario, mensagem, marca, detalhe, a.registroMarca);
		inserir(new Linha(a.id, seq, agora, tipo, quem, usuario, mensagem, marca, detalhe, a.registroMarca, esta));
		a.registroSeq = seq;
		a.registroMarca = esta;
	}

	/** O que é do Suporte inteiro. Dentro de uma transação: a corrente espera a vez. */
	void anotarNoGeral(String tipo, Quem quem, Long usuario, String detalhe) {
		Instant agora = RegrasDoSuporte.agora(clock);
		banco.sql("select pg_advisory_xact_lock(:trava)").param("trava", TRAVA).query((rs, n) -> 1).list();
		Linha ultima = banco.sql("select * from suporte_registro where corrente = 0 order by seq desc limit 1").query((rs, n) -> linha(rs)).optional().orElse(null);
		int seq = ultima == null ? 1 : ultima.seq() + 1;
		byte[] anterior = ultima == null ? null : ultima.esta();
		byte[] esta = CorrenteDoRegistro.marcaDaLinha(GERAL, seq, agora, tipo, quem, usuario, null, null, detalhe, anterior);
		inserir(new Linha(GERAL, seq, agora, tipo, quem, usuario, null, null, detalhe, anterior, esta));
	}

	private void inserir(Linha l) {
		banco.sql("""
				insert into suporte_registro (corrente, seq, quando, tipo, quem, usuario_id, mensagem_seq, marca, detalhe, anterior, esta)
				values (:corrente, :seq, :quando, :tipo, :quem, :usuario, :mensagem, :marca, :detalhe, :anterior, :esta)
				""")
			.param("corrente", l.corrente())
			.param("seq", l.seq())
			.param("quando", BancoDoSuporte.data(l.quando()))
			.param("tipo", l.tipo())
			.param("quem", l.quem().name())
			.param("usuario", l.usuarioId())
			.param("mensagem", l.mensagemSeq())
			.param("marca", l.marca(), Types.BINARY)
			.param("detalhe", l.detalhe())
			.param("anterior", l.anterior(), Types.BINARY)
			.param("esta", l.esta(), Types.BINARY)
			.update();
	}

	// ------------------------------------------------------------------ ler e conferir

	List<Linha> linhas(long corrente) {
		return banco.sql("select * from suporte_registro where corrente = :corrente order by seq")
			.param("corrente", corrente)
			.query((rs, n) -> linha(rs))
			.list();
	}

	/** As últimas linhas do que é do Suporte inteiro, da mais nova para a mais antiga. */
	List<Linha> ultimasDoGeral(Integer antes, int limite) {
		return banco.sql("""
				select * from suporte_registro where corrente = 0 and (cast(:antes as int) is null or seq < :antes) order by seq desc limit :limite
				""").param("antes", antes).param("limite", limite).query((rs, n) -> linha(rs)).list();
	}

	/**
	 * Refaz as contas: a corrente deste atendimento e a marca de cada mensagem com o texto que está guardado. trocadas: as mensagens com uma
	 * imagem que não é mais a que foi mandada ({@link ImagensDoSuporte#trocadas}).
	 */
	Achado conferir(Lido l, Set<Long> trocadas) {
		Atendimento a = l.atendimento();
		Conferencia corrente = CorrenteDoRegistro.conferir(l.linhas(), a.registroSeq, a.registroMarca);
		if (a.sal == null || a.textosApagadosEm != null) {
			return new Achado(corrente.linhas(), corrente.quebrouEm(), 0, List.of(), true);
		}
		Map<Long, byte[]> marcas = new HashMap<>();
		l.linhas().stream().filter(x -> x.mensagemSeq() != null && x.marca() != null).forEach(x -> marcas.put(x.mensagemSeq(), x.marca()));
		List<MensagemDoSuporte> mensagens = new ArrayList<>();
		for (MensagemDoSuporte m : l.mensagens()) {
			if (m.imagem() != null && m.imagem().chave() == null && a.imagensApagadasEm != null) {
				// O prazo de guarda da imagem acabou: a marca fica, mas não há mais o que conferir.
				marcas.remove(m.seq());
			}
			else if (m.tipo() != MensagemDoSuporte.Tipo.AVISO) {
				mensagens.add(m);
			}
		}
		List<Long> mudadas = mensagens.stream().filter(m -> !confere(a, m, marcas.remove(m.seq()))).map(MensagemDoSuporte::seq).toList();
		// Uma marca que sobrou é de uma mensagem que sumiu do banco.
		List<Long> todas = Stream.of(mudadas, marcas.keySet(), trocadas).flatMap(Collection::stream).distinct().sorted().toList();
		return new Achado(corrente.linhas(), corrente.quebrouEm(), mensagens.size(), todas, false);
	}

	private boolean confere(Atendimento a, MensagemDoSuporte m, byte[] marca) {
		if (marca == null) {
			return false;
		}
		try {
			String texto = m.imagem() != null ? m.imagem().chave() : cifra.abrir(m.texto(), MensagemDoSuporte.contexto(m.atendimentoId(), m.seq()));
			return texto != null
					&& Arrays.equals(marca, CorrenteDoRegistro.marcaDaMensagem(a.sal, m.seq(), m.autor(), texto.getBytes(StandardCharsets.UTF_8)));
		}
		catch (IllegalStateException e) {
			// Um texto trocado no banco nem abre: a conferência aponta a mensagem.
			return false;
		}
	}

	private static Linha linha(ResultSet rs) throws SQLException {
		return new Linha(rs.getLong("corrente"), rs.getInt("seq"), BancoDoSuporte.instante(rs, "quando"), rs.getString("tipo"),
				Quem.valueOf(rs.getString("quem")), BancoDoSuporte.longo(rs, "usuario_id"), BancoDoSuporte.longo(rs, "mensagem_seq"), rs.getBytes("marca"),
				rs.getString("detalhe"), rs.getBytes("anterior"), rs.getBytes("esta"));
	}

}
