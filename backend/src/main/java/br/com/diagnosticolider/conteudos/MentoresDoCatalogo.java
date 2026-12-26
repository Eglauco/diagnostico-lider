package br.com.diagnosticolider.conteudos;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Os mentores para o resto do sistema: o cadastro público de cada um (o nome e a foto que assinam as respostas e as
 * conversas) e quem ensina em qual conteúdo.
 */
@Component
@Transactional(readOnly = true)
public class MentoresDoCatalogo {

	/** O mentor como o portal o mostra. foto: a de 240 px (nula sem foto); foco: onde está o rosto ("50% 30%"). */
	public record MentorPublico(long id, String nome, String especialidade, String foto, String foco) {
	}

	private final MentorRepository mentores;

	private final ArquivosDoCatalogo arquivos;

	private final JdbcClient banco;

	MentoresDoCatalogo(MentorRepository mentores, ArquivosDoCatalogo arquivos, JdbcClient banco) {
		this.mentores = mentores;
		this.arquivos = arquivos;
		this.banco = banco;
	}

	public Map<Long, MentorPublico> porIds(Collection<Long> ids) {
		Map<Long, MentorPublico> mapa = new LinkedHashMap<>();
		if (!ids.isEmpty()) {
			mentores.findAllById(Set.copyOf(ids)).forEach(m -> mapa.put(m.getId(), publico(m)));
		}
		return mapa;
	}

	public Optional<MentorPublico> porId(long id) {
		return mentores.findById(id).map(this::publico);
	}

	/** Todos, na ordem da página Mentores. */
	public List<MentorPublico> todos() {
		return mentores.findAllByOrderByPosicaoAscNomeAsc().stream().map(this::publico).toList();
	}

	/**
	 * Os endereços (slugs) dos conteúdos em que o mentor ensina, até os que saíram do ar. O mentor de demonstração não ensina em nenhum, mas
	 * responde as contas de teste em todos os que estão no ar.
	 */
	public Set<String> conteudosDe(long mentorId) {
		return new LinkedHashSet<>(banco.sql("""
				select c.slug from conteudo c
				 where exists (select 1 from conteudo_do_mentor cm where cm.conteudo_id = c.id and cm.mentor_id = :mentor)
				    or (c.estado = 'PUBLICADO' and exists (select 1 from conteudo_mentor m where m.id = :mentor and m.teste))
				 order by c.nome
				""").param("mentor", mentorId).query(String.class).list());
	}

	/** Quem ensina em cada conteúdo: o endereço e os ids dos mentores, na ordem do cadastro. */
	public Map<String, List<Long>> porConteudo() {
		Map<String, List<Long>> mapa = new LinkedHashMap<>();
		banco.sql("""
				select c.slug, cm.mentor_id from conteudo_do_mentor cm join conteudo c on c.id = cm.conteudo_id
				 order by c.slug, cm.ordem
				""").query((org.springframework.jdbc.core.RowCallbackHandler) rs -> mapa
			.computeIfAbsent(rs.getString("slug"), s -> new java.util.ArrayList<>())
			.add(rs.getLong("mentor_id")));
		return mapa;
	}

	private MentorPublico publico(Mentor m) {
		ConteudoDtos.Imagem foto = arquivos.foto(m);
		return new MentorPublico(m.getId(), m.getNome(), m.getEspecialidade(),
				foto == null ? null : foto.urls().get(ArquivosDoCatalogo.LARGURAS_DA_FOTO.getFirst()),
				foto == null ? null : foto.focoX() + "% " + foto.focoY() + "%");
	}

}
