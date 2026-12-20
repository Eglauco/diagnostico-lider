package br.com.diagnosticolider.portal;

import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.compartilhado.Telefones;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;

/**
 * Meu perfil (/portal-lider/meu-perfil): o nome, o WhatsApp e a foto da conta (a senha fica no
 * PortalService, com o resto do acesso). A foto chega do navegador já quadrada e em JPEG, em duas
 * larguras: a pequena para o topo do portal, a grande para a página. Só a dona da conta vê a foto:
 * ela sai por um endereço que pede o cookie do portal, nunca pelo endereço público do catálogo.
 */
@Service
public class PerfilDoPortal {

	private static final Logger log = LoggerFactory.getLogger(PerfilDoPortal.class);

	/** O avatar do topo (34 px, em telas de até 3×) e o da página (até 160 px em 3×). */
	static final List<Integer> LARGURAS_DA_FOTO = List.of(128, 480);

	/** Uma foto de 480 px em JPEG fica perto de 60 KB; o teto só barra o que não é uma foto de perfil. */
	static final int MAXIMO_FOTO = 1_500_000;

	static final int NOME_MAXIMO = 120;

	private static final Pattern CHAVE = Pattern.compile("[0-9a-f]{16}");

	private static final SecureRandom ACASO = new SecureRandom();

	/**
	 * O perfil na página. whatsapp: formatado, "(11) 98765-4321", ou vazio. whatsappSugerido: o número
	 * veio do diagnóstico e ainda não foi salvo aqui. foto: nula sem foto. empresa: a empresa de onde o líder
	 * veio (nula: sem empresa); empresaVisivel: ele a mostra na comunidade e no ranking.
	 */
	public record Perfil(String nome, String email, String whatsapp, boolean whatsappSugerido, Foto foto, String empresa,
			boolean empresaVisivel) {
	}

	/** Os endereços da foto: a pequena (o topo do portal) e a grande (a página do perfil). */
	public record Foto(String pequena, String grande) {
	}

	/** O perfil depois de salvar, com a pessoa como o topo do portal passa a mostrar. */
	public record Salvo(Perfil perfil, PortalService.Pessoa pessoa) {
	}

	private final ContaPortalRepository contas;

	private final DiagnosticoRepository diagnosticos;

	private final Armazenamento armazenamento;

	private final ApplicationEventPublisher eventos;

	PerfilDoPortal(ContaPortalRepository contas, DiagnosticoRepository diagnosticos, Armazenamento armazenamento,
			ApplicationEventPublisher eventos) {
		this.contas = contas;
		this.diagnosticos = diagnosticos;
		this.armazenamento = armazenamento;
		this.eventos = eventos;
	}

	@Transactional(readOnly = true)
	public Perfil perfil(PortalService.Pessoa pessoa) {
		return perfilDa(conta(pessoa), pessoa);
	}

	/** Mostrar (ou esconder) a empresa de onde veio, na comunidade e no ranking. */
	@Transactional
	public Salvo mostrarEmpresa(PortalService.Pessoa pessoa, boolean mostrar) {
		ContaPortal conta = conta(pessoa);
		conta.mostrarEmpresa(mostrar);
		return salvo(pessoa, conta);
	}

	/**
	 * O nome e o WhatsApp (que pode ficar vazio). Um número novo vale também nos cadastros da pessoa nas
	 * empresas (WhatsappDoLiderTrocado), na mesma transação.
	 */
	@Transactional
	public Salvo salvarDados(PortalService.Pessoa pessoa, String nomeBruto, String whatsappBruto) {
		String nome = nomeBruto == null ? "" : nomeBruto.strip().replaceAll("\\s+", " ");
		if (nome.length() < 2) {
			throw new RegraNegocioException("Digite o seu nome.").noCampo("nome");
		}
		if (nome.length() > NOME_MAXIMO) {
			throw new RegraNegocioException("O nome pode ter até %d letras.".formatted(NOME_MAXIMO)).noCampo("nome");
		}
		String whatsapp = whatsappBruto == null ? "" : whatsappBruto.strip();
		Telefones.problema(whatsapp).ifPresent(problema -> {
			throw new RegraNegocioException(problema).noCampo("whatsapp");
		});
		String digitos = Telefones.digitos(whatsapp);
		ContaPortal conta = conta(pessoa);
		String antes = conta.getWhatsapp();
		conta.mudarNome(nome);
		conta.definirWhatsapp(digitos);
		if (!digitos.isEmpty() && !digitos.equals(antes)) {
			eventos.publishEvent(new WhatsappDoLiderTrocado(conta.getEmail(), digitos));
		}
		return salvo(pessoa, conta);
	}

	/** Grava a foto nova (as duas larguras, em JPEG) com outra chave; a de antes sai depois do commit. */
	@Transactional
	public Salvo trocarFoto(PortalService.Pessoa pessoa, Map<Integer, byte[]> tamanhos) {
		for (int largura : LARGURAS_DA_FOTO) {
			byte[] jpeg = tamanhos.get(largura);
			if (jpeg == null || jpeg.length == 0) {
				throw new RegraNegocioException("Envie a foto de novo: faltou um dos tamanhos.");
			}
			if (jpeg.length > MAXIMO_FOTO) {
				throw RegraNegocioException.comStatus(HttpStatus.CONTENT_TOO_LARGE, "A foto ficou grande demais. Escolha outra.");
			}
			if (jpeg.length < 3 || (jpeg[0] & 0xFF) != 0xFF || (jpeg[1] & 0xFF) != 0xD8 || (jpeg[2] & 0xFF) != 0xFF) {
				throw new RegraNegocioException("Envie a foto em JPG.");
			}
		}
		ContaPortal conta = conta(pessoa);
		String antiga = conta.getFoto();
		String chave = novaChave();
		for (int largura : LARGURAS_DA_FOTO) {
			armazenamento.gravar(caminho(conta.getId(), chave, largura), tamanhos.get(largura), "image/jpeg");
		}
		conta.trocarFoto(chave);
		apagarDepoisDoCommit(conta.getId(), antiga);
		return salvo(pessoa, conta);
	}

	@Transactional
	public Salvo tirarFoto(PortalService.Pessoa pessoa) {
		ContaPortal conta = conta(pessoa);
		String antiga = conta.getFoto();
		conta.trocarFoto(null);
		apagarDepoisDoCommit(conta.getId(), antiga);
		return salvo(pessoa, conta);
	}

	/** A foto atual da pessoa conectada (a chave do endereço tem de ser a dela, e a largura, uma das duas). */
	public Optional<byte[]> foto(PortalService.Pessoa pessoa, String chave, int largura) {
		if (chave == null || !CHAVE.matcher(chave).matches() || !chave.equals(pessoa.foto())
				|| !LARGURAS_DA_FOTO.contains(largura)) {
			return Optional.empty();
		}
		return armazenamento.ler(caminho(pessoa.contaId(), chave, largura));
	}

	/**
	 * A foto atual de uma conta ativa, para a comunidade, que decide antes quem pode ver (os colegas da mesma comunidade
	 * e a equipe). A chave tem de ser a atual e a largura, uma das duas.
	 */
	public Optional<byte[]> fotoDaConta(long contaId, String chave, int largura) {
		if (chave == null || !CHAVE.matcher(chave).matches() || !LARGURAS_DA_FOTO.contains(largura)) {
			return Optional.empty();
		}
		boolean atual = contas.findById(contaId).filter(ContaPortal::isAtiva).map(c -> chave.equals(c.getFoto())).orElse(false);
		return atual ? armazenamento.ler(caminho(contaId, chave, largura)) : Optional.empty();
	}

	/** As larguras da foto (128 e 480 px): a comunidade monta os endereços com elas. */
	public static List<Integer> largurasDaFoto() {
		return LARGURAS_DA_FOTO;
	}

	/** O endereço da foto numa das larguras: só responde para a dona da conta. */
	static String endereco(String chave, int largura) {
		return "/api/portal/perfil/foto/" + chave + "/" + largura + ".jpg";
	}

	static String caminho(long contaId, String chave, int largura) {
		return "portal/contas/" + contaId + "/foto-" + chave + "-" + largura + ".jpg";
	}

	// ------------------------------------------------------------------ apoio

	private ContaPortal conta(PortalService.Pessoa pessoa) {
		return contas.findById(pessoa.contaId())
			.filter(ContaPortal::isAtiva)
			.orElseThrow(() -> RegraNegocioException.comStatus(HttpStatus.UNAUTHORIZED,
					"Entre com o seu e-mail e a sua senha para continuar."));
	}

	private Salvo salvo(PortalService.Pessoa pessoa, ContaPortal conta) {
		return new Salvo(perfilDa(conta, pessoa), pessoa.comPerfil(conta.getNome(), conta.getFoto()));
	}

	private Perfil perfilDa(ContaPortal conta, PortalService.Pessoa pessoa) {
		String salvo = conta.getWhatsapp();
		String whatsapp = salvo != null ? salvo : sugestao(conta.getEmail());
		Foto foto = conta.getFoto() == null ? null
				: new Foto(endereco(conta.getFoto(), LARGURAS_DA_FOTO.getFirst()), endereco(conta.getFoto(), LARGURAS_DA_FOTO.getLast()));
		String empresa = pessoa.empresaDoLider() == null || pessoa.empresaDoLider().isBlank() ? null : pessoa.empresaDoLider();
		return new Perfil(conta.getNome(), conta.getEmail(), Telefones.formatar(whatsapp), salvo == null && !whatsapp.isEmpty(),
				foto, empresa, conta.isEmpresaVisivel());
	}

	/** Enquanto a pessoa não salva o perfil: o WhatsApp do diagnóstico mais recente (o que ela digitou). */
	private String sugestao(String email) {
		return diagnosticos.concluidosDoEmail(email)
			.stream()
			.findFirst()
			.map(d -> Telefones.digitos(d.getRespondente().getWhatsapp()))
			.filter(d -> !d.isEmpty() && Telefones.problema(d).isEmpty())
			.orElse("");
	}

	private static String novaChave() {
		byte[] bytes = new byte[8];
		ACASO.nextBytes(bytes);
		return HexFormat.of().formatHex(bytes);
	}

	/** A foto de antes só sai depois que o banco confirmar a troca (se a troca falhar, ela continua valendo). */
	private void apagarDepoisDoCommit(long contaId, String chave) {
		if (chave == null) {
			return;
		}
		Runnable apagar = () -> {
			for (int largura : LARGURAS_DA_FOTO) {
				try {
					armazenamento.apagar(caminho(contaId, chave, largura));
				}
				catch (RuntimeException e) {
					log.warn("Não foi possível apagar a foto de perfil antiga da conta {}: {}", contaId, e.getMessage());
				}
			}
		};
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					apagar.run();
				}
			});
		}
		else {
			apagar.run();
		}
	}

}
