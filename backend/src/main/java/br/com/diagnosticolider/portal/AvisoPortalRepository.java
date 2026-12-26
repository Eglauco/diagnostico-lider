package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface AvisoPortalRepository extends JpaRepository<AvisoPortal, Long> {

	List<AvisoPortal> findByContaId(Long contaId);

	Optional<AvisoPortal> findByIdAndContaId(Long id, Long contaId);

	Optional<AvisoPortal> findByContaIdAndChave(Long contaId, String chave);

	/**
	 * Cria o aviso se o assunto ainda não existe na conta (nem removido). Duas leituras ao mesmo tempo (duas
	 * abas) não criam dois: a segunda não faz nada.
	 */
	@Modifying
	@Query(value = """
			insert into portal_aviso (conta_id, tipo, chave, titulo, texto, link, conteudo, quando, criado_em, expira_em)
			values (:conta, :tipo, :chave, :titulo, :texto, :link, :conteudo, :quando, :agora, :expira)
			on conflict (conta_id, chave) do nothing
			""", nativeQuery = true)
	int criar(@Param("conta") Long contaId, @Param("tipo") String tipo, @Param("chave") String chave,
			@Param("titulo") String titulo, @Param("texto") String texto, @Param("link") String link,
			@Param("conteudo") String conteudo, @Param("quando") Instant quando, @Param("agora") Instant agora,
			@Param("expira") Instant expiraEm);

	/**
	 * Tira do sino de todos o aviso de um assunto que se resolveu (a pergunta que já tem resposta), com as variações da
	 * chave ("chave:algo").
	 */
	@Modifying
	@Query("update AvisoPortal a set a.ocultoEm = :agora where a.tipo = :tipo and (a.chave = :chave or a.chave like concat(:chave, ':%')) and a.ocultoEm is null")
	int ocultarDeTodos(@Param("tipo") TipoDeAviso tipo, @Param("chave") String chave, @Param("agora") Instant agora);

	/**
	 * A faxina: o que saiu do sino (ou venceu) há mais de 6 meses. Os avisos sem data própria (o módulo novo
	 * e o em breve) ficam: apagados, voltariam como novos enquanto o assunto continua valendo.
	 */
	@Modifying
	@Query("""
			delete from AvisoPortal a
			where a.tipo not in (br.com.diagnosticolider.portal.TipoDeAviso.NOVO_MODULO, br.com.diagnosticolider.portal.TipoDeAviso.EM_BREVE)
			  and coalesce(a.ocultoEm, a.expiraEm) < :antes
			""")
	int apagarAntesDe(@Param("antes") Instant antes);

}
