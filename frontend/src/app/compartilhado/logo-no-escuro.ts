/**
 * Como uma logo vai sobre um fundo escuro: "branca" (a silhueta em branco, como nos materiais de
 * alto padrão) só quando ela é vazada e de uma cor só, porque aí nada se perde; senão, "placa"
 * (a logo original numa placa clara). Uma logo de duas cores (um símbolo laranja num quadrado
 * azul, por exemplo) viraria um borrão branco.
 */
export type ModoLogo = 'branca' | 'placa';

/** Quanto da borda precisa ser transparente para a logo contar como vazada. */
const BORDA_TRANSPARENTE = 0.9;
/** Quanto dos pixels visíveis precisa ser da cor principal para a logo contar como de uma cor. */
const UMA_COR = 0.86;

/** Por endereço sem a assinatura: a mesma logo não é lida de novo. */
const lidas = new Map<string, ModoLogo>();

export async function modoDaLogo(url: string | null | undefined): Promise<ModoLogo> {
  if (!url) return 'placa';
  const chave = url.split('?')[0];
  const sabido = lidas.get(chave);
  if (sabido) return sabido;
  const modo = await lerLogo(url);
  lidas.set(chave, modo);
  return modo;
}

async function lerLogo(url: string): Promise<ModoLogo> {
  try {
    const img = new Image();
    // O bucket libera a leitura (CORS); sem isso, o canvas fica bloqueado e a logo vai na placa.
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    const largura = Math.max(1, Math.min(120, img.naturalWidth));
    const altura = Math.max(1, Math.round((largura * img.naturalHeight) / Math.max(1, img.naturalWidth)));
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 'placa';
    ctx.drawImage(img, 0, 0, largura, altura);
    const px = ctx.getImageData(0, 0, largura, altura).data;

    let borda = 0;
    let bordaVazia = 0;
    const cores = new Map<number, number>();
    let visiveis = 0;
    for (let y = 0; y < altura; y++) {
      for (let x = 0; x < largura; x++) {
        const i = (y * largura + x) * 4;
        const alfa = px[i + 3];
        if (x === 0 || y === 0 || x === largura - 1 || y === altura - 1) {
          borda++;
          if (alfa < 24) bordaVazia++;
        }
        // Só o miolo opaco conta (a borda serrilhada é meio transparente).
        if (alfa > 200) {
          visiveis++;
          const chave = ((px[i] >> 5) << 6) | ((px[i + 1] >> 5) << 3) | (px[i + 2] >> 5);
          cores.set(chave, (cores.get(chave) ?? 0) + 1);
        }
      }
    }
    if (!borda || bordaVazia / borda < BORDA_TRANSPARENTE || !visiveis) return 'placa';
    const principal = Math.max(...cores.values());
    return principal / visiveis >= UMA_COR ? 'branca' : 'placa';
  } catch {
    return 'placa';
  }
}
