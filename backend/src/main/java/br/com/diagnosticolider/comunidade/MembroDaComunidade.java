package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.Objects;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Um líder na comunidade de todos: nasce no primeiro acesso (pela conta do portal) e guarda a empresa de onde veio (a
 * do diagnóstico mais recente que vale, atualizada a cada acesso). temas e trajetoria ficam em JSON (ver
 * {@link JsonDoPerfil}). busca: o nome, a linha e os temas normalizados, para a busca de líderes.
 */
@Entity
@Table(name = "comunidade_membro")
@DynamicUpdate
class MembroDaComunidade {

	@Id
	@Column(name = "conta_id")
	private Long contaId;

	@Column(nullable = false, length = 60, unique = true)
	private String codigo;

	@Column(nullable = false, length = 24)
	private String comunidade;

	/** A empresa de onde o líder veio (nula: sem empresa). */
	@Column(name = "empresa_id")
	private Long empresaId;

	@Column(name = "aceitou_regras_em")
	private Instant aceitouRegrasEm;

	@Column(nullable = false, length = 120)
	private String linha;

	@Column(nullable = false, length = 1000)
	private String sobre;

	@Column(nullable = false)
	private String temas;

	@Column(nullable = false)
	private String trajetoria;

	@Column(length = 12)
	private String momento;

	@Column(name = "mostrar_certificados", nullable = false)
	private boolean mostrarCertificados;

	@Column(nullable = false)
	private String busca;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	@Column(name = "oculto_em")
	private Instant ocultoEm;

	@Column(name = "oculto_por", length = 20)
	private String ocultoPor;

	protected MembroDaComunidade() {
	}

	/** Um membro novo, sem perfil (o banco cria pela {@link ConsultasDaComunidade#inserirMembro}; aqui, para os testes). */
	MembroDaComunidade(Long contaId, String codigo, String comunidade, String busca, Instant agora) {
		this.contaId = contaId;
		this.codigo = codigo;
		this.comunidade = comunidade;
		this.linha = "";
		this.sobre = "";
		this.temas = "[]";
		this.trajetoria = "[]";
		this.busca = busca;
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	/**
	 * A empresa de onde o líder veio hoje (pode ter mudado; nula: sem empresa) e a busca com o nome de hoje, na
	 * comunidade de todos. Verdadeiro: mudou.
	 */
	boolean acompanhar(Long empresaDeHoje, String buscaDeHoje, Instant agora) {
		if (Objects.equals(comunidade, RegrasDaComunidade.ABERTA) && Objects.equals(empresaId, empresaDeHoje)
				&& Objects.equals(busca, buscaDeHoje)) {
			return false;
		}
		comunidade = RegrasDaComunidade.ABERTA;
		empresaId = empresaDeHoje;
		busca = buscaDeHoje;
		atualizadoEm = agora;
		return true;
	}

	void aceitarRegras(Instant agora) {
		if (aceitouRegrasEm == null) {
			aceitouRegrasEm = agora;
			atualizadoEm = agora;
		}
	}

	void salvarPerfil(String linha, String sobre, String temas, String trajetoria, String momento, boolean mostrarCertificados,
			String busca, Instant agora) {
		this.linha = linha;
		this.sobre = sobre;
		this.temas = temas;
		this.trajetoria = trajetoria;
		this.momento = momento;
		this.mostrarCertificados = mostrarCertificados;
		this.busca = busca;
		this.atualizadoEm = agora;
	}

	/**
	 * O perfil sai de vista de todos (da busca, dos rostos, dos sugeridos e da página do perfil): por: SISTEMA (uma
	 * denúncia grave, até a decisão) ou MODERACAO (removido pela equipe). As conversas e respostas dele continuam.
	 */
	void ocultar(String por, Instant agora) {
		if (ocultoEm == null) {
			ocultoEm = agora;
		}
		ocultoPor = por;
	}

	/** O perfil volta (a equipe manteve ou desfez a remoção). */
	void mostrar() {
		ocultoEm = null;
		ocultoPor = null;
	}

	/** Os colegas veem o perfil: não está escondido de todos. */
	boolean visivel() {
		return ocultoEm == null;
	}

	boolean aceitouRegras() {
		return aceitouRegrasEm != null;
	}

	/** Quando entrou na comunidade: quando aceitou os combinados (antes disso, o primeiro acesso). */
	Instant desde() {
		return aceitouRegrasEm != null ? aceitouRegrasEm : criadoEm;
	}

	Long getContaId() {
		return contaId;
	}

	String getCodigo() {
		return codigo;
	}

	String getComunidade() {
		return comunidade;
	}

	Long getEmpresaId() {
		return empresaId;
	}

	Instant getAceitouRegrasEm() {
		return aceitouRegrasEm;
	}

	String getLinha() {
		return linha;
	}

	String getSobre() {
		return sobre;
	}

	String getTemas() {
		return temas;
	}

	String getTrajetoria() {
		return trajetoria;
	}

	String getMomento() {
		return momento;
	}

	boolean isMostrarCertificados() {
		return mostrarCertificados;
	}

	String getBusca() {
		return busca;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	Instant getOcultoEm() {
		return ocultoEm;
	}

	String getOcultoPor() {
		return ocultoPor;
	}

}
