import { signal, type WritableSignal } from '@angular/core';

/** Várias abas abertas: só uma toca. As outras ficam quietas por este tempo (ms). */
const UMA_SO = 3_000;

export type Toque = 'fila' | 'mensagem' | 'pronto';

/** As notas de cada toque: a frequência (Hz), quando começa e quanto dura (s). */
const NOTAS: Record<Toque, [number, number, number][]> = {
  // Chama sem assustar (alguém na fila; chegou a sua vez): duas notas subindo, duas vezes.
  fila: [
    [659.25, 0, 0.5],
    [987.77, 0.16, 0.7],
    [659.25, 0.75, 0.5],
    [987.77, 0.91, 0.9],
  ],
  // Uma mensagem: uma nota só, curta.
  mensagem: [[880, 0, 0.35]],
  // O exemplo, para a pessoa saber que o som está ligado.
  pronto: [
    [587.33, 0, 0.35],
    [880, 0.13, 0.6],
  ],
};

/** O aviso de exemplo, mostrado uma vez, assim que a pessoa dá a permissão. */
export interface Exemplo {
  titulo: string;
  corpo: string;
}

/**
 * O som e os avisos do navegador. Ele só deixa tocar depois de um clique na página, e só mostra avisos com a permissão da pessoa.
 * Depois de recarregar a página, o som volta no primeiro clique. nome: onde ficam as escolhas neste navegador.
 */
export class Toques {
  /** A pessoa quer o som (vale para este navegador). */
  readonly som: WritableSignal<boolean>;
  /** O navegador ainda não deixou tocar: falta um clique na página. */
  readonly somPreso = signal(true);
  /** granted: ligados; default: dá para pedir; denied: bloqueados neste navegador; sem: ele não tem avisos. */
  readonly avisos = signal<NotificationPermission | 'sem'>('sem');

  private audio: AudioContext | null = null;
  private canal: BroadcastChannel | null = null;
  private readonly deOutraAba: Partial<Record<Toque, number>> = {};

  constructor(
    private readonly janela: Window,
    private readonly nome: string,
    private readonly exemplo: Exemplo,
  ) {
    this.som = signal(lerDaqui(`${nome}.sem-som`) !== '1');
    if ('Notification' in janela) this.avisos.set(Notification.permission);
    if (typeof BroadcastChannel !== 'undefined') {
      this.canal = new BroadcastChannel(`${nome}.toques`);
      this.canal.onmessage = (e: MessageEvent<Toque>) => (this.deOutraAba[e.data] = Date.now());
    }
  }

  ligarSom(ligado: boolean): void {
    this.som.set(ligado);
    guardarAqui(`${this.nome}.sem-som`, ligado ? null : '1');
    if (ligado) void this.soltarOSom().then(() => this.tocar('pronto'));
  }

  /** Chame dentro de um clique ou de uma tecla: é o que o navegador exige. */
  async soltarOSom(): Promise<void> {
    if (!this.audio) {
      const Contexto = (this.janela as Window & typeof globalThis).AudioContext;
      if (!Contexto) return;
      this.audio = new Contexto();
      // O Safari para o som quando o computador dorme: a tela volta a pedir um clique.
      this.audio.onstatechange = () => this.somPreso.set(this.audio?.state !== 'running');
    }
    if (this.audio.state === 'suspended') {
      // Sem um clique de verdade, o navegador deixa esta promessa esperando para sempre.
      await Promise.race([
        this.audio.resume().catch(() => undefined),
        new Promise((ok) => setTimeout(ok, 400)),
      ]);
    }
    this.somPreso.set(this.audio.state !== 'running');
  }

  tocar(qual: Toque): void {
    if (!this.som() || this.audio?.state !== 'running') return;
    // As abas não tocam juntas: quem sorteou o menor tempo toca e avisa as outras.
    setTimeout(
      () => {
        if (Date.now() - (this.deOutraAba[qual] ?? 0) < UMA_SO) return;
        this.canal?.postMessage(qual);
        this.fazerOSom(qual);
      },
      qual === 'pronto' ? 0 : Math.random() * 150,
    );
  }

  private fazerOSom(qual: Toque): void {
    const audio = this.audio;
    if (!audio) return;
    const agora = audio.currentTime + 0.02;
    for (const [frequencia, comeca, dura] of NOTAS[qual]) {
      const nota = audio.createOscillator();
      const volume = audio.createGain();
      nota.type = 'sine';
      nota.frequency.value = frequencia;
      volume.gain.setValueAtTime(0.0001, agora + comeca);
      volume.gain.exponentialRampToValueAtTime(0.16, agora + comeca + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, agora + comeca + dura);
      nota.connect(volume).connect(audio.destination);
      nota.start(agora + comeca);
      nota.stop(agora + comeca + dura + 0.05);
    }
  }

  /** Pede a permissão uma vez; com ela, mostra um aviso de exemplo na primeira vez. */
  async pedirAvisos(): Promise<void> {
    if (this.avisos() !== 'default') return;
    try {
      this.avisos.set(await Notification.requestPermission());
    } catch {
      return;
    }
    const jaMostrou = `${this.nome}.aviso-de-exemplo`;
    if (this.avisos() === 'granted' && lerDaqui(jaMostrou) !== '1') {
      guardarAqui(jaMostrou, '1');
      this.avisar(this.exemplo.titulo, this.exemplo.corpo, 'exemplo');
    }
  }

  /** etiqueta: um aviso novo com a mesma toma o lugar do anterior. O texto de uma mensagem nunca aparece aqui. */
  avisar(titulo: string, corpo: string, etiqueta: string, aoTocar?: () => void): void {
    if (this.avisos() !== 'granted') return;
    try {
      const aviso = new Notification(titulo, { body: corpo, tag: `suporte-${etiqueta}` });
      aviso.onclick = () => {
        this.janela.focus();
        aviso.close();
        aoTocar?.();
      };
    } catch {
      // O Chrome do Android só avisa por um service worker: ali fica o som.
    }
  }
}

function lerDaqui(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function guardarAqui(chave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento: vale até a página fechar.
  }
}
