package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.function.Supplier;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.acesso.QuemEsta;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.ConteudoDtos.ConteudoDetalhe;

/**
 * Os clipes de um conteúdo no painel: adicionar pelo link do Vimeo, escrever a frase, mudar a ordem e tirar. Cada
 * mudança vale na hora, como os materiais das aulas. O servidor pergunta ao Vimeo e só aceita vídeo em pé e curto: é o
 * que a tela Clipes do app mostra, de cima a baixo.
 */
@Service
class ClipesAdminService {

	static final int MAXIMO_POR_CONTEUDO = 10;

	/** 3 minutos: um clipe é uma amostra; a aula inteira vai nos módulos. */
	static final int MAXIMO_DE_SEGUNDOS = 180;

	static final int FRASE = 200;

	/** A largura sobre a altura: 9:16 é 0,5625. Aceita do 9:21 ao 10:16 e recusa o 4:5, o quadrado e o deitado. */
	private static final double MAIS_ESTREITO = 0.42;

	private static final double MAIS_LARGO = 0.63;

	private final ConteudoAdminService conteudos;

	private final ConteudoRepository repositorio;

	private final VimeoService vimeo;

	private final ArquivosDoCatalogo arquivos;

	private final QuemEsta quem;

	private final TransactionTemplate transacao;

	ClipesAdminService(ConteudoAdminService conteudos, ConteudoRepository repositorio, VimeoService vimeo, ArquivosDoCatalogo arquivos,
			QuemEsta quem, TransactionTemplate transacao) {
		this.conteudos = conteudos;
		this.repositorio = repositorio;
		this.vimeo = vimeo;
		this.arquivos = arquivos;
		this.quem = quem;
		this.transacao = transacao;
	}

	/** Pergunta ao Vimeo e copia a imagem fora da transação: a conexão do banco não espera a internet. */
	ConteudoDetalhe adicionar(Long conteudoId, String link, String frase) {
		VimeoService.Video video = noCampoDoLink(() -> VimeoService.ler(link));
		if (video == null) {
			throw new RegraNegocioException("Cole o link do vídeo no Vimeo (vimeo.com/…).").noCampo("vimeo");
		}
		String texto = frase(frase);
		transacao.executeWithoutResult(s -> conferirSeCabe(conteudos.buscar(conteudoId), video));
		VimeoService.VideoDoClipe lido = noCampoDoLink(() -> vimeo.clipe(video));
		conferir(lido);
		String miniatura = vimeo.miniaturaDoClipe(lido);
		try {
			return transacao.execute(s -> {
				Conteudo c = conteudos.buscar(conteudoId);
				conferirSeCabe(c, video);
				c.getClipes().add(new Clipe(c, c.getClipes().size() + 1, video, lido.segundos(), texto, miniatura, Instant.now()));
				return salvo(c);
			});
		}
		catch (RuntimeException e) {
			if (miniatura != null) {
				arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDoClipe(miniatura));
			}
			throw e;
		}
	}

	ConteudoDetalhe escrever(Long conteudoId, Long clipeId, String frase) {
		String texto = frase(frase);
		return transacao.execute(s -> {
			Conteudo c = conteudos.buscar(conteudoId);
			clipe(c, clipeId).frase(texto);
			return salvo(c);
		});
	}

	/** A ordem inteira, pelos ids: uma lista que não é a dos clipes de agora (outra pessoa mexeu) pede para recarregar. */
	ConteudoDetalhe ordenar(Long conteudoId, List<Long> ids) {
		return transacao.execute(s -> {
			Conteudo c = conteudos.buscar(conteudoId);
			List<Long> atuais = c.getClipes().stream().map(Clipe::getId).toList();
			if (ids.size() != atuais.size() || !new HashSet<>(ids).equals(new HashSet<>(atuais))) {
				throw new RegraNegocioException("Os clipes mudaram enquanto você ordenava. Recarregue a página.");
			}
			List<Clipe> ordenados = new ArrayList<>(ids.stream().map(id -> clipe(c, id)).toList());
			renumerar(ordenados);
			c.getClipes().clear();
			c.getClipes().addAll(ordenados);
			return salvo(c);
		});
	}

	ConteudoDetalhe tirar(Long conteudoId, Long clipeId) {
		return transacao.execute(s -> {
			Conteudo c = conteudos.buscar(conteudoId);
			Clipe clipe = clipe(c, clipeId);
			c.getClipes().remove(clipe);
			renumerar(c.getClipes());
			if (clipe.getMiniatura() != null) {
				arquivos.apagarDepoisDoCommit(ArquivosDoCatalogo.caminhosDoClipe(clipe.getMiniatura()));
			}
			return salvo(c);
		});
	}

	/** O que o Vimeo recusou aparece embaixo do campo do link. */
	private static <T> T noCampoDoLink(Supplier<T> leitura) {
		try {
			return leitura.get();
		}
		catch (RegraNegocioException e) {
			throw e.noCampo("vimeo");
		}
	}

	private ConteudoDetalhe salvo(Conteudo c) {
		c.tocar(Instant.now(), quem.nome());
		repositorio.flush();
		return conteudos.detalhe(c.getId());
	}

	private static void renumerar(List<Clipe> clipes) {
		for (int i = 0; i < clipes.size(); i++) {
			clipes.get(i).ordem(i + 1);
		}
	}

	private static Clipe clipe(Conteudo c, Long id) {
		return c.getClipes().stream().filter(x -> x.getId().equals(id)).findFirst()
			.orElseThrow(() -> new NaoEncontradoException("Clipe não encontrado. Recarregue a página."));
	}

	static void conferirSeCabe(Conteudo c, VimeoService.Video video) {
		if (c.getClipes().size() >= MAXIMO_POR_CONTEUDO) {
			throw new RegraNegocioException("Use até " + Numeros.milhar(MAXIMO_POR_CONTEUDO) + " clipes por conteúdo.").noCampo("vimeo");
		}
		if (c.getClipes().stream().anyMatch(x -> x.getVimeoId().equals(video.id()))) {
			throw new RegraNegocioException("Esse vídeo já é um clipe deste conteúdo.").noCampo("vimeo");
		}
	}

	/** Em pé e com até 3 minutos. */
	static void conferir(VimeoService.VideoDoClipe v) {
		double proporcao = v.altura() > 0 ? (double) v.largura() / v.altura() : 0;
		if (proporcao < MAIS_ESTREITO || proporcao > MAIS_LARGO) {
			throw new RegraNegocioException(proporcao >= 1
					? "Esse vídeo está deitado. O clipe precisa estar em pé, no formato 9:16 (1080 × 1920)."
					: "Esse vídeo não está no formato 9:16 (1080 × 1920), que enche a tela do celular.").noCampo("vimeo");
		}
		if (v.segundos() <= 0) {
			throw new RegraNegocioException("O Vimeo ainda está preparando esse vídeo. Tente de novo em alguns minutos.").noCampo("vimeo");
		}
		if (v.segundos() > MAXIMO_DE_SEGUNDOS) {
			throw new RegraNegocioException("Esse vídeo passa de 3 minutos. Um clipe é curto: escolha o melhor trecho.").noCampo("vimeo");
		}
	}

	/** Uma linha só, sem espaços nas pontas; passar de 200 caracteres é 422 no campo. */
	static String frase(String bruta) {
		String f = bruta == null ? "" : bruta.replaceAll("\\s+", " ").strip();
		if (f.length() > FRASE) {
			throw new RegraNegocioException("A frase do clipe pode ter até 200 caracteres.").noCampo("frase");
		}
		return f;
	}

}
