/**
 * O ponto do vídeo que a tela de perguntas pede ao player que espera embaixo dela: tocar em "aos 02:14" volta para o
 * vídeo já nesse ponto. O player pega o pedido quando volta à frente.
 */
let pedido: number | null = null;

export function pedirPonto(segundos: number): void {
  pedido = segundos;
}

export function pegarPonto(): number | null {
  const p = pedido;
  pedido = null;
  return p;
}
