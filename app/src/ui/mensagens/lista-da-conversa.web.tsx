import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { esp } from '@/ui/tema';

import {
  CRESCE_POUCO,
  ENTRE_PEDIDOS,
  MEDIR,
  NO_CAMINHO,
  NOVAS_NO_ALTO,
  PERTO_DO_FIM,
  QUASE_INTEIRA,
  TELAS_DE_FOLGA,
  type LinhaDaLista,
  type PropsDaLista,
} from './lista-da-conversa.tipos';

/**
 * As mensagens no navegador: o mesmo comportamento da lista do aparelho (abre na primeira não lida, segue o fim, monta só um
 * pedaço da conversa e não pula quando ele cresce ou anda), com as medidas da própria página.
 */
export function ListaDaConversa<L extends LinhaDaLista>({
  ref,
  linhas,
  desenhar,
  cabecalho,
  rodape,
  lugar,
  pararEm,
  fim,
  minha,
  temAntes,
  temDepois,
  aoPedirAntes,
  aoPedirDepois,
  aoVer,
  aoMudarPerto,
  altura,
}: PropsDaLista<L>) {
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const vistas = useRef(new Map<string, HTMLElement>());
  const m = useRef({
    conteudo: 0,
    /** O último lugar em que a lista se pôs. */
    vez: null as number | null,
    perto: true,
    indo: false,
    /** Entrou uma mensagem no fim e a lista vai até ela: no caminho, estar longe dele não quer dizer que a pessoa saiu dali. */
    seguindo: false,
    /** Indo ao fim, a linha de que ela não passa. */
    pararEm: null as string | null,
    pediu: false,
    /** A primeira mensagem à vista e onde ela está na caixa: é ela que segura o lugar quando o pedaço muda. */
    ancora: null as { chave: string; alto: number } | null,
  });
  const [pronta, setPronta] = useState(false);
  const [idas, setIdas] = useState(0);
  const [medidas, setMedidas] = useState(0);
  const larguraDaJanela = useWindowDimensions().width;
  const digitando = !!rodape && !temDepois;
  const caixa = () => (rolagem.current?.getScrollableNode() as HTMLElement | undefined) ?? null;
  const colocada = () => m.current.vez === lugar.vez;

  // Pela lista, e não pela caixa: o react-native-web põe o scrollTo dele (com x e y) no lugar do da página.
  const rolarAte = (y: number, animado: boolean) => rolagem.current?.scrollTo({ y, animated: animado });

  function irAoFim(animado = true) {
    const no = caixa();
    if (no) rolarAte(no.scrollHeight, animado);
  }

  /** Ao fim ou, se há onde parar antes, só até ali. */
  function seguirOFim(animado = true) {
    const no = caixa();
    const marca = m.current.pararEm === null ? undefined : vistas.current.get(m.current.pararEm);
    if (!no || !marca) return irAoFim(animado);
    const alto = marca.getBoundingClientRect().top - no.getBoundingClientRect().top + no.scrollTop - NOVAS_NO_ALTO;
    const ultimo = no.scrollHeight - no.clientHeight;
    // Cabe tudo na tela: é o fim. Não cabe: a conversa para aqui e deixa de estar nele.
    m.current.seguindo = alto >= ultimo;
    rolarAte(Math.min(alto, ultimo), animado);
  }

  function irPara(chave: string, onde: 'alto' | 'meio', animado: boolean): boolean {
    const no = caixa();
    const linha = vistas.current.get(chave);
    if (!no || !linha) return false;
    const folga =
      onde === 'alto' ? NOVAS_NO_ALTO : Math.max(esp.md, (no.clientHeight - altura - linha.offsetHeight) / 2);
    const y = linha.getBoundingClientRect().top - no.getBoundingClientRect().top + no.scrollTop;
    rolarAte(y - folga, animado);
    return true;
  }

  useImperativeHandle(ref, () => ({
    irAoFim: (animado) => {
      m.current.pararEm = null;
      irAoFim(animado);
    },
    conferir,
    // O navegador já leva a página até o campo.
    manterAVista: () => undefined,
    irPara: (chave) => {
      if (!irPara(chave, 'meio', true)) return false;
      m.current.seguindo = false;
      m.current.pararEm = null;
      m.current.indo = true;
      setIdas((n) => n + 1);
      return true;
    },
  }));

  function conferir() {
    const no = caixa();
    if (!no || !colocada()) return;
    const falta = no.scrollHeight - (no.scrollTop + no.clientHeight);
    const perto = !temDepois && (falta < PERTO_DO_FIM || m.current.seguindo);
    if (perto !== m.current.perto) {
      m.current.perto = perto;
      aoMudarPerto(perto);
    }
    if (!m.current.indo && !m.current.pediu) {
      const folga = no.clientHeight * (perto ? 1 : TELAS_DE_FOLGA);
      const pedir = temAntes && no.scrollTop < folga ? aoPedirAntes : temDepois && falta < folga ? aoPedirDepois : null;
      if (pedir) {
        m.current.pediu = true;
        setTimeout(() => {
          m.current.pediu = false;
        }, ENTRE_PEDIDOS);
        pedir();
      }
    }
    const alto = no.getBoundingClientRect().top;
    const baixo = alto + no.clientHeight - altura;
    const naTela = linhas.flatMap((linha) => {
      const r = vistas.current.get(linha.chave)?.getBoundingClientRect();
      return r && r.bottom > alto && r.top < baixo ? [{ linha, r }] : [];
    });
    const segura = naTela.find(({ linha }) => linha.tipo === 'mensagem');
    m.current.ancora = segura ? { chave: segura.linha.chave, alto: segura.r.top - alto } : null;
    // No caminho até uma mensagem, o que só passa pela tela não foi lido.
    if (m.current.indo) return;
    // Vista: a mensagem até o fim, ou um bom pedaço de uma comprida.
    aoVer(
      naTela
        .filter(({ r }) => r.bottom <= baixo + QUASE_INTEIRA || baixo - r.top > no.clientHeight / 5)
        .map(({ linha }) => linha),
    );
  }

  const chegar = useEffectEvent(() => {
    m.current.indo = false;
    conferir();
  });
  useEffect(() => {
    if (!idas) return;
    const relogio = setTimeout(() => chegar(), NO_CAMINHO);
    return () => clearTimeout(relogio);
  }, [idas]);

  // Depois de entrarem ou saírem linhas: se ainda falta conversa para encher a tela, pede mais.
  const conferirMedida = useEffectEvent(conferir);
  useEffect(() => {
    if (!medidas) return;
    const relogio = setTimeout(() => conferirMedida(), MEDIR);
    return () => clearTimeout(relogio);
  }, [medidas]);

  // Cada lugar novo (antes de a página pintar) e, depois, o lugar guardado quando o pedaço montado cresce ou anda. Vale
  // também no fim: entraram as de antes, e a última mensagem continua à vista.
  const primeira = linhas.find((l) => l.tipo === 'mensagem')?.chave ?? '';
  const ultima = linhas.at(-1)?.chave ?? '';
  const arrumar = useEffectEvent(() => {
    const no = caixa();
    if (!no) return;
    if (!colocada()) {
      m.current.vez = lugar.vez;
      m.current.indo = false;
      m.current.seguindo = false;
      m.current.pararEm = null;
      if (!lugar.chave || !irPara(lugar.chave, lugar.onde, false)) irAoFim(false);
      // Já aqui, e não só depois: quem abriu na primeira não lida não está no fim, e a conversa não pode ir para lá.
      conferir();
      // Aparece logo em seguida, já no lugar.
      setTimeout(() => setPronta(true));
      setTimeout(conferir, 200);
    } else if (m.current.ancora) {
      const linha = vistas.current.get(m.current.ancora.chave);
      if (linha)
        no.scrollTop += linha.getBoundingClientRect().top - no.getBoundingClientRect().top - m.current.ancora.alto;
    }
    m.current.conteudo = no.scrollHeight;
  });
  useLayoutEffect(() => arrumar(), [lugar.vez, primeira, ultima]);

  // O campo cresceu (mais uma linha, a resposta citada) ou a janela mudou de largura e as linhas quebraram de outro jeito:
  // quem estava no fim continua vendo a última mensagem.
  const continuarNoFim = useEffectEvent(() => {
    if (colocada() && m.current.perto) irAoFim(false);
  });
  useLayoutEffect(() => continuarNoFim(), [altura, larguraDaJanela]);

  // Mandei uma mensagem, ou chegou uma (ou o "digitando…") e eu estava no fim: a conversa acompanha. Quem lê as antigas não
  // sai do lugar porque a outra pessoa começou a escrever.
  const fimDeAntes = useRef(fim);
  const acompanhar = useEffectEvent(() => {
    const mandei = fim !== fimDeAntes.current && minha;
    fimDeAntes.current = fim;
    // Várias seguidas: quem ainda ia para a de antes continua indo.
    const vai = colocada() && !temDepois && (mandei || m.current.perto || m.current.seguindo);
    m.current.seguindo = vai;
    m.current.pararEm = vai && !mandei ? pararEm : null;
    if (!vai) return;
    seguirOFim();
    const outra = setTimeout(() => {
      if (m.current.seguindo) seguirOFim();
    }, 220);
    const chegou = setTimeout(() => chegarAoFim(), NO_CAMINHO);
    return () => {
      clearTimeout(outra);
      clearTimeout(chegou);
    };
  });
  const chegarAoFim = useEffectEvent(() => {
    m.current.seguindo = false;
    m.current.pararEm = null;
    conferir();
  });
  useEffect(() => acompanhar(), [fim, digitando]);

  return (
    <ScrollView
      ref={rolagem}
      style={[estilos.caixa, { opacity: pronta ? 1 : 0 }]}
      contentContainerStyle={[estilos.conteudo, { paddingBottom: altura }]}
      scrollEventThrottle={16}
      onScroll={conferir}
      onLayout={() => {
        if (m.current.perto) irAoFim(false);
      }}
      onContentSizeChange={(_largura, tamanho) => {
        const cresceu = Math.abs(tamanho - m.current.conteudo);
        m.current.conteudo = tamanho;
        if (m.current.pararEm !== null) seguirOFim(false);
        else if (m.current.perto && cresceu < CRESCE_POUCO) irAoFim(false);
        conferir();
        setMedidas((n) => n + 1);
      }}
    >
      {cabecalho}
      {linhas.map((linha) => (
        <View
          key={linha.chave}
          ref={(vista) => {
            if (vista) vistas.current.set(linha.chave, vista as unknown as HTMLElement);
            else vistas.current.delete(linha.chave);
          }}
        >
          {desenhar(linha)}
        </View>
      ))}
      {rodape}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  // O navegador não corrige a rolagem sozinho: a conta é daqui.
  caixa: { flex: 1, overflowAnchor: 'none' } as ViewStyle,
  conteudo: { flexGrow: 1, justifyContent: 'flex-end' },
});
