import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { ComunidadeDoPrototipo, MembroDoPrototipo, Relato } from './comunidade-do-prototipo';
import { MolduraDaComunidade } from './moldura-da-comunidade';

/** O ritmo de cada semana do trio, sempre igual: é o que substitui o facilitador. */
const SEMANA = [
  { dia: 'Segunda', o: 'A prática chega, tirada de uma aula.' },
  { dia: 'Até quinta', o: 'Cada um conta como foi, em três partes.' },
  { dia: 'Sexta', o: 'Um de vocês traz um caso e cada um faz um combinado.' },
  { dia: 'Segunda seguinte', o: 'O portal pergunta: "você fez?".' },
];

/**
 * O trio de prática: a semana da temporada, a prática ligada à aula, os relatos (os dos colegas só abrem depois
 * do seu), o combinado da semana passada e o caso da vez. Na primeira visita, como funciona e a próxima temporada.
 */
@Component({
  selector: 'app-trio-pagina',
  imports: [RouterLink, Icone, AvatarDaComunidade, MolduraDaComunidade],
  templateUrl: './trio-pagina.html',
  styleUrls: ['../jornada/jornada-base.css', './comunidade-base.css', './trio-pagina.css'],
})
export class TrioPagina {
  /** ?contou=1: voltou do relato. */
  readonly contou = input<string | undefined>();

  protected readonly estado = inject(ComunidadeDoPrototipo);
  protected readonly semana = SEMANA;
  protected readonly trio = computed(() => this.estado.comunidade().trio);
  protected readonly semanas = computed(() =>
    Array.from({ length: this.trio().semanas }, (_, i) => i),
  );
  protected readonly aula = computed(() => this.estado.conteudo(this.trio().conteudo));
  protected readonly relatos = computed<Relato[]>(() => {
    const meu = this.estado.meuRelato();
    return meu ? [meu, ...this.trio().relatos] : this.trio().relatos;
  });
  protected readonly nomesDosColegas = computed(() =>
    this.trio()
      .colegas.map((c) => c.nome.split(' ')[0])
      .join(' e '),
  );
  /** O colega já contou como foi a prática desta semana. */
  protected readonly jaContou = (c: MembroDoPrototipo) =>
    this.trio().relatos.some((r) => r.autor === c);
  protected readonly fotoDe = (r: Relato) =>
    r === this.estado.meuRelato() ? this.estado.fotoDeVoce() : null;
}
