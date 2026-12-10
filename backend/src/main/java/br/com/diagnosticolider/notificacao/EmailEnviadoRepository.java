package br.com.diagnosticolider.notificacao;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface EmailEnviadoRepository extends JpaRepository<EmailEnviado, Long> {

	Optional<EmailEnviado> findByProvedorId(String provedorId);

	/** O último e-mail para um endereço (o resumo semanal não sai para quem devolveu ou marcou spam). */
	Optional<EmailEnviado> findFirstByParaIgnoreCaseOrderByEnviadoEmDescIdDesc(String para);

	List<EmailEnviado> findByConviteIdInAndTipoInOrderByEnviadoEmAscIdAsc(Collection<Long> conviteIds,
			Collection<EmailEnviado.Tipo> tipos);

}
