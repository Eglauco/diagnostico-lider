package br.com.diagnosticolider.comunidade;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.LinksDeApostas;
import br.com.diagnosticolider.compartilhado.PalavrasOfensivas;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Bloqueado;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Cargo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Certificado;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Comunidade;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Inicio;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Membro;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.MeuPerfil;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilDoLider;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PerfilPedido;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.PostResumo;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.Resposta;
import br.com.diagnosticolider.comunidade.ComunidadeDtos.RespostaNoPerfil;
import br.com.diagnosticolider.comunidade.EntradaNaComunidade.Contexto;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.portal.CertificadosDoPortal;
import br.com.diagnosticolider.portal.PerfilDoPortal;
import br.com.diagnosticolider.portal.PortalService;

/**
 * A entrada da comunidade (os combinados, os números, o que você segue), o perfil de cada líder (o que ele escreve,
 * as conversas e respostas dele e os certificados que ele escolheu mostrar), os líderes sugeridos e a foto. O perfil
 * nunca mostra a faixa do diagnóstico, o ranking, o e-mail, o WhatsApp nem a empresa.
 */
@Service
class PerfisDaComunidade {

	private final EntradaNaComunidade entrada;

	private final CartoesDaComunidade cartoes;

	private final ConsultasDaComunidade consultas;

	private final MembroDaComunidadeRepository membros;

	private final PostDaComunidadeRepository posts;

	private final CertificadosDoPortal certificados;

	private final PerfilDoPortal perfis;

	private final CatalogoService catalogo;

	PerfisDaComunidade(EntradaNaComunidade entrada, CartoesDaComunidade cartoes, ConsultasDaComunidade consultas,
			MembroDaComunidadeRepository membros, PostDaComunidadeRepository posts,
			CertificadosDoPortal certificados, PerfilDoPortal perfis, CatalogoService catalogo) {
		this.entrada = entrada;
		this.cartoes = cartoes;
		this.consultas = consultas;
		this.membros = membros;
		this.posts = posts;
		this.certificados = certificados;
		this.perfis = perfis;
		this.catalogo = catalogo;
	}

	// ------------------------------------------------------------------ a entrada

	@Transactional
	public Inicio inicio(PortalService.Pessoa pessoa, String comunidade) {
		return inicio(entrada.paraLer(pessoa, comunidade));
	}

	/** "Aceitar e entrar": grava quando o líder aceitou os combinados (antes disso, ele só lê). */
	@Transactional
	public Inicio aceitarRegras(PortalService.Pessoa pessoa) {
		Contexto c = entrada.paraAceitarRegras(pessoa);
		c.membro().aceitarRegras(entrada.agora());
		// As contagens do início são SQL: o aceite já precisa estar no banco.
		membros.flush();
		return inicio(c);
	}

	// ------------------------------------------------------------------ o seu perfil

	/** Salva o seu perfil (a linha, o "Sobre", os temas, a trajetória, o momento e se mostra os certificados). */
	@Transactional
	public Inicio salvarPerfil(PortalService.Pessoa pessoa, PerfilPedido pedido) {
		Contexto c = entrada.paraEscrever(pessoa);
		MembroDaComunidade m = c.membro();
		String linha = umaLinha(pedido.linha());
		if (linha.length() > RegrasDaComunidade.LINHA) {
			throw ErrosDaComunidade.invalido("A linha do perfil pode ter até 120 caracteres.", "linha");
		}
		String sobre = pedido.sobre() == null ? "" : pedido.sobre().replace("\r\n", "\n").replace('\r', '\n').strip();
		if (sobre.length() > RegrasDaComunidade.SOBRE) {
			throw ErrosDaComunidade.invalido("O “Sobre” pode ter até 1.000 caracteres.", "sobre");
		}
		if (PalavrasOfensivas.pesada(linha)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_OFENSA, "linha");
		}
		if (PalavrasOfensivas.pesada(sobre)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_OFENSA, "sobre");
		}
		if (LinksDeApostas.tem(linha)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_APOSTAS, "linha");
		}
		if (LinksDeApostas.tem(sobre)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_APOSTAS, "sobre");
		}
		List<String> temas = temas(pedido.temas());
		if (temas.stream().anyMatch(PalavrasOfensivas::pesada)) {
			throw ErrosDaComunidade.invalido(ErrosDaComunidade.SEM_OFENSA, "temas");
		}
		List<Cargo> trajetoria = trajetoria(pedido.trajetoria(), LocalDate.ofInstant(entrada.agora(), Datas.FUSO).getYear());
		String momento = pedido.momento() == null || pedido.momento().isBlank() ? null : pedido.momento().strip();
		if (momento != null && !RegrasDaComunidade.MOMENTOS.contains(momento)) {
			throw ErrosDaComunidade.invalido("Escolha um dos momentos de liderança.", "momento");
		}
		boolean mostrar = pedido.mostrarCertificados() == null ? m.isMostrarCertificados() : pedido.mostrarCertificados();
		m.salvarPerfil(linha, sobre, JsonDoPerfil.temas(temas), JsonDoPerfil.trajetoria(trajetoria), momento, mostrar,
				EntradaNaComunidade.buscaDoMembro(c.nome(), linha, temas), entrada.agora());
		membros.flush();
		return inicio(c);
	}

	// ------------------------------------------------------------------ os outros líderes

	/** O perfil de um líder desta comunidade (o seu também). De outra comunidade, 404. */
	@Transactional
	public PerfilDoLider perfil(PortalService.Pessoa pessoa, String comunidade, String codigo) {
		Contexto c = entrada.paraLer(pessoa, comunidade);
		return membros.findByCodigo(codigo == null ? "" : codigo.strip())
			.flatMap(alvo -> perfil(c, alvo))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.LIDER_NAO_ENCONTRADO));
	}

	/** O perfil de uma conta (a página do mentor mostra o dele). Vazio: ela não entrou na comunidade ou quem lê não a vê. */
	Optional<PerfilDoLider> daConta(Contexto c, long conta) {
		return membros.findById(conta).flatMap(alvo -> perfil(c, alvo));
	}

	private Optional<PerfilDoLider> perfil(Contexto c, MembroDaComunidade alvo) {
		if (!visivel(c, alvo)) {
			return Optional.empty();
		}
		Membro membro = cartoes.mapaDeMembros(List.of(alvo.getContaId())).get(alvo.getContaId());
		if (membro == null) {
			return Optional.empty();
		}
		boolean eu = alvo.getContaId().equals(c.contaId());
		List<Certificado> lista = eu || alvo.isMostrarCertificados()
				? certificados.emitidosDaConta(alvo.getContaId()).stream().map(x -> new Certificado(x.conteudo(), x.nome(), x.emitidoEm())).toList()
				: null;
		List<PostResumo> conversas = cartoes.resumos(
				consultas.doAutor(c.comunidade(), alvo.getContaId(), c.contaId(), RegrasDaComunidade.NO_PERFIL), c);
		return Optional.of(new PerfilDoLider(membro, alvo.desde(), alvo.getSobre(), JsonDoPerfil.temas(alvo.getTemas()),
				JsonDoPerfil.trajetoria(alvo.getTrajetoria()), lista, conversas, respostasDoPerfil(c, alvo)));
	}

	/** Alguns líderes da comunidade ao acaso, que aceitaram os combinados, sem você. */
	@Transactional
	public List<Membro> sugeridos(PortalService.Pessoa pessoa, String comunidade, Integer quantos) {
		Contexto c = entrada.paraLer(pessoa, comunidade);
		int n = quantos == null ? RegrasDaComunidade.SUGERIDOS : Math.clamp(quantos, 1, RegrasDaComunidade.SUGERIDOS_MAXIMO);
		return consultas.aoAcaso(c.comunidade(), c.contaId(), n).stream().map(CartoesDaComunidade::membro).toList();
	}

	/**
	 * A foto de um líder, para quem é da mesma comunidade (ou da equipe). A chave tem de ser a da foto de hoje (a de
	 * antes não sai mais).
	 */
	@Transactional
	public Optional<byte[]> foto(PortalService.Pessoa pessoa, String codigo, String chave, int largura) {
		MembroDaComunidade alvo = membros.findByCodigo(codigo == null ? "" : codigo).orElse(null);
		if (alvo == null) {
			return Optional.empty();
		}
		if (!pessoa.equipe() || pessoa.mentor()) {
			Contexto c = entrada.paraLer(pessoa, null);
			if (!podeVer(c, alvo)) {
				return Optional.empty();
			}
		}
		return perfis.fotoDaConta(alvo.getContaId(), chave, largura);
	}

	// ------------------------------------------------------------------ o bloqueio

	/**
	 * Bloqueia (ou desbloqueia) um líder pelo código do perfil (Apple 1.2 e Google pedem): nenhum dos dois vê mais as
	 * conversas, as respostas e o perfil do outro, e os avisos de um não chegam ao outro. O bloqueado não é avisado.
	 * Desbloquear desfaz só o bloqueio de quem pede. Vale até para quem não aceitou as regras, e a equipe fica sabendo que alguém bloqueou a
	 * pessoa ({@link ConsultasDaModeracao#bloqueadas}). Devolve a lista de quem você bloqueou.
	 */
	@Transactional
	public List<Bloqueado> bloquear(PortalService.Pessoa pessoa, String codigo, boolean bloqueado) {
		Contexto c = entrada.paraDenunciar(pessoa);
		MembroDaComunidade alvo = membros.findByCodigo(codigo == null ? "" : codigo.strip())
			.filter(m -> m.getComunidade().equals(c.comunidade()))
			.orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.LIDER_NAO_ENCONTRADO));
		if (alvo.getContaId().equals(c.contaId())) {
			throw ErrosDaComunidade.pedidoInvalido("Você não pode bloquear o seu próprio perfil.");
		}
		if (bloqueado) {
			consultas.bloquear(c.contaId(), alvo.getContaId(), entrada.agora());
		}
		else {
			consultas.desbloquear(c.contaId(), alvo.getContaId());
		}
		return bloqueados(c);
	}

	/** Quem você bloqueou, o mais recente primeiro (para desbloquear). */
	@Transactional(readOnly = true)
	public List<Bloqueado> bloqueados(PortalService.Pessoa pessoa) {
		return bloqueados(entrada.paraLer(pessoa, null));
	}

	private List<Bloqueado> bloqueados(Contexto c) {
		return consultas.bloqueadosPor(c.comunidade(), c.contaId())
			.stream()
			.map(b -> new Bloqueado(CartoesDaComunidade.membro(b.cartao()), b.desde()))
			.toList();
	}

	// ------------------------------------------------------------------ o que você segue

	/** Segue (ou deixa de seguir) um conteúdo: o sino avisa as conversas novas sobre ele nesta comunidade. */
	@Transactional
	public List<String> seguirConteudo(PortalService.Pessoa pessoa, String slug, boolean seguindo) {
		Contexto c = entrada.paraEscrever(pessoa);
		String conteudo = MuralDaComunidade.slug(slug);
		if (seguindo) {
			catalogo.citavel(conteudo).orElseThrow(() -> ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.CONTEUDO_NAO_ENCONTRADO));
			consultas.seguirConteudo(c.contaId(), conteudo, entrada.agora());
		}
		else {
			consultas.deixarDeSeguirConteudo(c.contaId(), conteudo);
		}
		return consultas.conteudosQueSegue(c.contaId());
	}

	/** "Não sugerir": o mural não sugere mais o conteúdo (dispensada falso desfaz). */
	@Transactional
	public List<String> dispensarSugestao(PortalService.Pessoa pessoa, String slug, boolean dispensada) {
		Contexto c = entrada.paraEscrever(pessoa);
		String conteudo = MuralDaComunidade.slug(slug);
		if (dispensada) {
			consultas.dispensar(c.contaId(), conteudo, entrada.agora());
		}
		else {
			consultas.desfazerDispensa(c.contaId(), conteudo);
		}
		return consultas.dispensadas(c.contaId());
	}

	// ------------------------------------------------------------------ apoio

	private Inicio inicio(Contexto c) {
		Comunidade comunidade = new Comunidade(c.comunidade(), RegrasDaComunidade.TITULO, RegrasDaComunidade.QUEM_LE,
				RegrasDaComunidade.contagem(consultas.lideres(c.comunidade())),
				RegrasDaComunidade.contagem(consultas.ativos(c.comunidade(), entrada.agora().minus(RegrasDaComunidade.JANELA_DOS_ATIVOS))),
				RegrasDaComunidade.REGRAS, RegrasDaComunidade.PROIBIDO, RegrasDaComunidade.CONSEQUENCIAS);
		if (c.equipe()) {
			return new Inicio(comunidade, null, true, true, List.of(), List.of(), List.of(), null, null);
		}
		MembroDaComunidade m = c.membro();
		Membro voce = cartoes.mapaDeMembros(List.of(c.contaId())).get(c.contaId());
		if (voce == null) {
			voce = CartoesDaComunidade.membro(m.getCodigo(), c.nome(), m.getLinha(), m.getMomento(), c.foto());
		}
		MeuPerfil meuPerfil = new MeuPerfil(m.getLinha(), m.getSobre(), JsonDoPerfil.temas(m.getTemas()),
				JsonDoPerfil.trajetoria(m.getTrajetoria()), m.getMomento(), m.isMostrarCertificados());
		return new Inicio(comunidade, voce, m.aceitouRegras(), false, List.of(), consultas.conteudosQueSegue(c.contaId()),
				consultas.dispensadas(c.contaId()), meuPerfil, m.desde());
	}

	/**
	 * Quem lê pode ver este líder: mesma comunidade e já aceitou os combinados (ou é você), o perfil não
	 * está escondido de todos, quem lê não o denunciou e nenhum dos dois bloqueou o outro.
	 */
	private boolean visivel(Contexto c, MembroDaComunidade m) {
		return podeVer(c, m) && (m.getContaId().equals(c.contaId())
				|| (m.visivel() && !consultas.ocultoPara(c.contaId(), CartoesDaComunidade.PERFIL, m.getContaId())
						&& !consultas.bloqueio(c.contaId(), m.getContaId())));
	}

	private static boolean podeVer(Contexto c, MembroDaComunidade m) {
		return m.getComunidade().equals(c.comunidade()) && (m.aceitouRegras() || m.getContaId().equals(c.contaId()));
	}

	/** As respostas que o líder deu nesta comunidade, cada uma com a conversa em que está. */
	private List<RespostaNoPerfil> respostasDoPerfil(Contexto c, MembroDaComunidade alvo) {
		List<RespostaDaComunidade> lista = consultas.respostasDoAutor(c.comunidade(), alvo.getContaId(), c.contaId(),
				RegrasDaComunidade.NO_PERFIL);
		if (lista.isEmpty()) {
			return List.of();
		}
		List<Long> idsDosPosts = lista.stream().map(RespostaDaComunidade::getPostId).distinct().toList();
		Map<Long, PostDaComunidade> porId = posts.findAllById(idsDosPosts)
			.stream()
			.collect(Collectors.toMap(PostDaComunidade::getId, Function.identity()));
		List<PostDaComunidade> conversas = idsDosPosts.stream().map(porId::get).filter(p -> p != null).toList();
		Map<Long, PostResumo> resumos = new LinkedHashMap<>();
		List<PostResumo> feitos = cartoes.resumos(conversas, c);
		for (int i = 0; i < conversas.size(); i++) {
			resumos.put(conversas.get(i).getId(), feitos.get(i));
		}
		Map<Long, Resposta> soltas = cartoes.soltas(lista, c);
		return lista.stream()
			.filter(r -> resumos.containsKey(r.getPostId()))
			.map(r -> new RespostaNoPerfil(resumos.get(r.getPostId()), soltas.get(r.getId())))
			.toList();
	}

	/** Uma linha só, sem espaços sobrando. */
	private static String umaLinha(String texto) {
		return texto == null ? "" : texto.strip().replaceAll("\\s+", " ");
	}

	/** Os temas sem repetir (sem ligar para acentos nem maiúsculas), até 5, cada um com até 40 caracteres. */
	static List<String> temas(List<String> brutos) {
		Map<String, String> unicos = new LinkedHashMap<>();
		for (String bruto : brutos == null ? List.<String>of() : brutos) {
			String tema = umaLinha(bruto);
			if (tema.isEmpty()) {
				continue;
			}
			if (tema.length() > RegrasDaComunidade.TEMA) {
				throw ErrosDaComunidade.invalido("Cada tema pode ter até 40 caracteres.", "temas");
			}
			unicos.putIfAbsent(TermosDaBusca.normalizar(tema), tema);
		}
		if (unicos.size() > RegrasDaComunidade.TEMAS) {
			throw ErrosDaComunidade.invalido("Escolha até 5 temas.", "temas");
		}
		return List.copyOf(unicos.values());
	}

	/** Os cargos da trajetória, conferidos: o nome, o ano de início (de 1950 até hoje) e o de saída (depois do início). */
	static List<Cargo> trajetoria(List<Cargo> brutos, int anoAtual) {
		List<Cargo> lista = brutos == null ? List.of() : brutos.stream().filter(x -> x != null).toList();
		if (lista.size() > RegrasDaComunidade.CARGOS) {
			throw ErrosDaComunidade.invalido("A trajetória pode ter até 10 cargos.", "trajetoria");
		}
		List<Cargo> cargos = new ArrayList<>();
		for (Cargo bruto : lista) {
			String cargo = umaLinha(bruto.cargo());
			if (cargo.isEmpty()) {
				throw ErrosDaComunidade.invalido("Escreva o nome de cada cargo.", "trajetoria");
			}
			if (cargo.length() > RegrasDaComunidade.CARGO) {
				throw ErrosDaComunidade.invalido("O nome do cargo pode ter até 80 caracteres.", "trajetoria");
			}
			Integer inicio = bruto.inicio();
			if (inicio == null || inicio < RegrasDaComunidade.PRIMEIRO_ANO || inicio > anoAtual) {
				throw ErrosDaComunidade.invalido("Escreva o ano em que você começou em cada cargo, de 1950 até hoje.", "trajetoria");
			}
			Integer fim = bruto.fim();
			if (fim != null && (fim < inicio || fim > anoAtual)) {
				throw ErrosDaComunidade.invalido("O ano de saída vem depois do ano de início e vai até hoje.", "trajetoria");
			}
			String detalhe = umaLinha(bruto.detalhe());
			if (detalhe.length() > RegrasDaComunidade.DETALHE_DO_CARGO) {
				throw ErrosDaComunidade.invalido("O detalhe do cargo pode ter até 120 caracteres.", "trajetoria");
			}
			cargos.add(new Cargo(cargo, inicio, fim, detalhe.isEmpty() ? null : detalhe));
		}
		return List.copyOf(cargos);
	}

}
