package br.com.diagnosticolider.conteudos;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.planos.AcessoAosExclusivos;
import br.com.diagnosticolider.portal.PortalService;

/**
 * O que deixa a página do player do app ({@code frontend/public/player-do-app.html}) tocar uma aula exclusiva. A página é pública e fica no
 * nosso endereço, um dos poucos em que a Panda Video toca as aulas: se ela aceitasse qualquer vídeo, um link copiado abriria a aula para todo
 * mundo.
 * Quem pode assistir recebe um bilhete, que a página troca pelo vídeo. Ele vale por minutos: um link passado adiante não serve.
 * <p>
 * Ficam na memória, porque o servidor é um só. Se ele reiniciar no meio, o app pede outro.
 */
@Component
class BilhetesDoPlayer {

	/** O tempo de abrir a página, com folga para uma internet ruim e para a página que o celular fechou e abriu de novo. */
	static final Duration VALE_POR = Duration.ofMinutes(10);

	/** O vídeo, com os nomes que a página usa no endereço dela: onde ele está, o código e a chave. */
	record Video(String em, String v, String h) {
	}

	private record Bilhete(Video video, Instant ate) {
	}

	private final Map<String, Bilhete> bilhetes = new ConcurrentHashMap<>();

	private final SecureRandom sorteio = new SecureRandom();

	private final AcessoAosExclusivos acesso;

	private final JdbcClient banco;

	private final Clock clock;

	BilhetesDoPlayer(AcessoAosExclusivos acesso, JdbcClient banco, Clock clock) {
		this.acesso = acesso;
		this.banco = banco;
		this.clock = clock;
	}

	/** Um bilhete para esta aula, se a pessoa pode assistir (403 se não pode). */
	String emitir(PortalService.Pessoa pessoa, String conteudo, String aula) {
		acesso.exigir(pessoa, conteudo);
		Video video = banco.sql("""
				select lower(a.video_provedor) as em, a.video_ref, a.video_chave
				  from conteudo c join conteudo_modulo m on m.conteudo_id = c.id join conteudo_aula a on a.modulo_id = m.id
				 where c.slug = :conteudo and c.estado = 'PUBLICADO' and 'a' || a.id = :aula and a.video_ref is not null
				""")
			.param("conteudo", conteudo)
			.param("aula", aula)
			.query((rs, n) -> new Video(rs.getString("em"), rs.getString("video_ref"), rs.getString("video_chave")))
			.optional()
			.orElseThrow(() -> new NaoEncontradoException("Esta aula não está mais no portal."));
		Instant agora = clock.instant();
		bilhetes.values().removeIf(b -> !b.ate().isAfter(agora));
		byte[] bytes = new byte[24];
		sorteio.nextBytes(bytes);
		String codigo = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		bilhetes.put(codigo, new Bilhete(video, agora.plus(VALE_POR)));
		return codigo;
	}

	/** O vídeo deste bilhete (vazio: não existe ou já venceu). */
	Optional<Video> trocar(String codigo) {
		return Optional.ofNullable(bilhetes.get(codigo)).filter(b -> b.ate().isAfter(clock.instant())).map(Bilhete::video);
	}

	/**
	 * Este vídeo toca só pelo código dele: não é de um conteúdo exclusivo. O mesmo vídeo pode estar numa aula exclusiva e num lugar aberto (um
	 * trailer, um clipe, um conteúdo gratuito): aí ele é aberto.
	 */
	boolean livre(String video) {
		return banco.sql("""
				select not exists (select 1 from plano_configuracao g join conteudo c on c.exclusivo
				                     join conteudo_modulo m on m.conteudo_id = c.id join conteudo_aula a on a.modulo_id = m.id
				                    where g.id = 1 and g.exclusivos_valem and a.video_ref = :video)
				    or exists (select 1 from conteudo c where c.trailer_ref = :video and c.estado in ('PUBLICADO', 'EM_BREVE'))
				    or exists (select 1 from conteudo_clipe k where k.video_ref = :video)
				    or exists (select 1 from conteudo c join conteudo_modulo m on m.conteudo_id = c.id join conteudo_aula a on a.modulo_id = m.id
				                where a.video_ref = :video and c.estado = 'PUBLICADO' and not c.exclusivo)
				""").param("video", video).query(Boolean.class).single();
	}

}
