import { Pipe, type PipeTransform } from '@angular/core';

/** O "·" fica preso à palavra de antes: quando a linha quebra, ele não cai sozinho no começo da seguinte. */
@Pipe({ name: 'pontoPreso' })
export class PontoPreso implements PipeTransform {
  transform(texto: string): string {
    return texto.replace(/ · /g, '\u00a0· ');
  }
}
