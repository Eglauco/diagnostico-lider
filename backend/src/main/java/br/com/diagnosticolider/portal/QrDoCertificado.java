package br.com.diagnosticolider.portal;

import io.nayuki.qrcodegen.QrCode;

/**
 * O QR Code do certificado em PDF, desenhado em SVG: um caminho só, uma linha de quadradinhos por vez
 * (os vizinhos escuros viram um retângulo), sem a margem branca (o template põe a dele). Leva à
 * verificação pública. Correção média: o papel impresso aguenta um amassado.
 */
final class QrDoCertificado {

	/** tamanho: quantos quadradinhos tem cada lado. caminho: o "d" do path, em quadradinhos. */
	record Desenho(int tamanho, String caminho) {
	}

	private QrDoCertificado() {
	}

	static Desenho desenhar(String texto) {
		QrCode qr = QrCode.encodeText(texto, QrCode.Ecc.MEDIUM);
		StringBuilder d = new StringBuilder();
		for (int y = 0; y < qr.size; y++) {
			int x = 0;
			while (x < qr.size) {
				if (!qr.getModule(x, y)) {
					x++;
					continue;
				}
				int inicio = x;
				while (x < qr.size && qr.getModule(x, y)) {
					x++;
				}
				d.append('M').append(inicio).append(' ').append(y).append('h').append(x - inicio).append("v1h-").append(x - inicio)
					.append('z');
			}
		}
		return new Desenho(qr.size, d.toString());
	}

}
