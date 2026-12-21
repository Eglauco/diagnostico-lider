package br.com.diagnosticolider.empresa;

import java.io.ByteArrayInputStream;
import java.io.IOException;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * A foto da apresentação para a diretoria (a capa e o resumo, por trás do título), guardada no bucket como a
 * logomarca. O painel já envia um JPEG pronto (reduzido e comprimido no navegador): aqui só se confere que é mesmo um
 * JPEG razoável. Até 21/12/2026 a empresa tinha também a imagem do topo da página do RH; ela saiu com o Portal do
 * Gestor (a V51 anotou os arquivos para o ArquivosAApagar).
 */
@Service
public class FotoDeFundoService {

	/** Como a foto aparece nas mensagens. */
	private static final String ROTULO = "foto da apresentação";

	/** O menor tamanho que não fica borrado no telão. */
	static final int LARGURA_MINIMA = 640;

	static final int ALTURA_MINIMA = 400;

	private static final Logger log = LoggerFactory.getLogger(FotoDeFundoService.class);

	static final int MAXIMO_BYTES = 2_500_000;

	static final int LADO_MAXIMO = 3200;

	private final EmpresaRepository empresas;

	private final Armazenamento armazenamento;

	FotoDeFundoService(EmpresaRepository empresas, Armazenamento armazenamento) {
		this.empresas = empresas;
		this.armazenamento = armazenamento;
	}

	static String caminho(Long empresaId, int versao) {
		return "empresas/" + empresaId + "/fundo-v" + versao + ".jpg";
	}

	/** A foto para as telas (null sem foto): o endereço assinado do bucket, que o navegador baixa direto. */
	public MarcaEmpresa.Foto fundo(Empresa empresa) {
		if (empresa == null || !empresa.getFundo().existe()) {
			return null;
		}
		FotoDaEmpresa f = empresa.getFundo();
		String url = armazenamento.urlDireta(caminho(empresa.getId(), f.getVersao()));
		return new MarcaEmpresa.Foto(url, f.getLargura(), f.getAltura(), f.getFocoX(), f.getFocoY());
	}

	@Transactional
	public void gravar(Long empresaId, byte[] jpeg, int focoX, int focoY) {
		if (jpeg == null || jpeg.length == 0) {
			throw new RegraNegocioException("Envie a " + ROTULO + ".");
		}
		if (jpeg.length > MAXIMO_BYTES) {
			throw new RegraNegocioException("A " + ROTULO + " ficou grande demais. Use uma imagem menor.");
		}
		if (jpeg.length < 3 || (jpeg[0] & 0xFF) != 0xFF || (jpeg[1] & 0xFF) != 0xD8 || (jpeg[2] & 0xFF) != 0xFF) {
			throw new RegraNegocioException("Envie a " + ROTULO + " em JPG.");
		}
		int[] tamanho = tamanho(jpeg);
		FotoDaEmpresa foto = buscar(empresaId).getFundo();
		Integer anterior = foto.trocar(tamanho[0], tamanho[1], focoX, focoY);
		armazenamento.gravar(caminho(empresaId, foto.getVersao()), jpeg, "image/jpeg");
		apagarDepoisDoCommit(empresaId, anterior);
	}

	/** Só o ponto de foco muda: a mesma foto, cortada em outro lugar. */
	@Transactional
	public void focar(Long empresaId, int focoX, int focoY) {
		FotoDaEmpresa foto = buscar(empresaId).getFundo();
		if (!foto.existe()) {
			throw new RegraNegocioException("A empresa ainda não tem " + ROTULO + ".");
		}
		foto.focar(focoX, focoY);
	}

	@Transactional
	public void remover(Long empresaId) {
		apagarDepoisDoCommit(empresaId, buscar(empresaId).getFundo().remover());
	}

	private Empresa buscar(Long empresaId) {
		return empresas.findById(empresaId).orElseThrow(() -> new NaoEncontradoException("Empresa não encontrada."));
	}

	/** O arquivo antigo só sai depois que o banco confirmar a troca. */
	private void apagarDepoisDoCommit(Long empresaId, Integer versaoAnterior) {
		if (versaoAnterior == null) {
			return;
		}
		String caminho = caminho(empresaId, versaoAnterior);
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				try {
					armazenamento.apagar(caminho);
				}
				catch (RuntimeException e) {
					log.warn("Não foi possível apagar a foto antiga {}: {}", caminho, e.getMessage());
				}
			}
		});
	}

	/** Largura e altura lidas só do cabeçalho do JPEG. */
	private static int[] tamanho(byte[] jpeg) {
		try (var entrada = ImageIO.createImageInputStream(new ByteArrayInputStream(jpeg))) {
			var leitores = ImageIO.getImageReaders(entrada);
			if (!leitores.hasNext()) {
				throw new RegraNegocioException("Não conseguimos ler a imagem. Tente outro arquivo.");
			}
			ImageReader leitor = leitores.next();
			try {
				leitor.setInput(entrada);
				int largura = leitor.getWidth(0);
				int altura = leitor.getHeight(0);
				if (largura > LADO_MAXIMO || altura > LADO_MAXIMO) {
					throw new RegraNegocioException("A imagem pode ter até 3200 pixels de lado.");
				}
				if (largura < LARGURA_MINIMA || altura < ALTURA_MINIMA) {
					throw new RegraNegocioException("A " + ROTULO + " é pequena demais e ficaria borrada: use uma com pelo menos "
							+ LARGURA_MINIMA + " × " + ALTURA_MINIMA + " pixels.");
				}
				return new int[] { largura, altura };
			}
			finally {
				leitor.dispose();
			}
		}
		catch (IOException e) {
			throw new RegraNegocioException("Não conseguimos ler a imagem. Tente outro arquivo.");
		}
	}

}
