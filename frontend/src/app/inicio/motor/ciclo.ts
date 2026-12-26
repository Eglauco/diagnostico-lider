/** Um desenho que se mexe sozinho: um quadro por vez, só enquanto aparece na tela e com a aba na frente. */
export class Ciclo {
  private pedido = 0;
  private vendo = false;

  constructor(private readonly desenhar: (agora: number) => void) {
    document.addEventListener('visibilitychange', this.acordar);
  }

  /** A cena apareceu ou saiu da tela. */
  ver(vendo: boolean): void {
    this.vendo = vendo;
    this.acordar();
  }

  fechar(): void {
    this.vendo = false;
    cancelAnimationFrame(this.pedido);
    document.removeEventListener('visibilitychange', this.acordar);
  }

  private readonly acordar = () => {
    if (!this.pedido && this.vendo && !document.hidden)
      this.pedido = requestAnimationFrame(this.rodar);
  };

  private readonly rodar = (agora: number) => {
    this.pedido = 0;
    if (!this.vendo || document.hidden) return;
    this.pedido = requestAnimationFrame(this.rodar);
    this.desenhar(agora);
  };
}
