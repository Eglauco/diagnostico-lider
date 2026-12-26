import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import {
  KeyboardChatScrollView,
  KeyboardController,
  KeyboardEvents,
  type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';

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
  type CampoNaLinha,
  type LinhaDaLista,
  type PropsDaLista,
} from './lista-da-conversa.tipos';

const noAndroid = Platform.OS === 'android';
/** Longe o bastante: a rolagem para no fim, já contando o teclado e o campo de escrever. */
const FIM = 10_000_000;
/** O tempo de o espaço do campo que cresceu existir na tela, antes de conferir a posição. */
const ASSENTAR = 60;
/** Quanto a tela que girou leva para parar de mudar de altura (os textos quebram em outro lugar). */
const GIRAR = 250;
/** Enquanto a pessoa move a lista, e por este tempo depois, uma mensagem que chega não a leva de volta ao fim. */
const MEXENDO = 300;
/** Se a medida da linha procurada não chegar até aqui, a lista aparece assim mesmo. */
const ESPERA_DO_LUGAR = 500;
/** Se o aviso de que o teclado parou não chegar até aqui (o app saiu da frente no meio), ele já parou. */
const TECLADO_PAROU = 700;
/** Duas cores que ninguém vê: trocar uma pela outra faz o Android redesenhar a lista. */
const FUNDOS = ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.004)'] as const;

/**
 * As mensagens de uma conversa, da mais antiga à mais nova. Abre na primeira que a pessoa ainda não leu (ou no fim) sem
 * piscar no começo, segue o fim quando ela está nele e não sai do lugar quando chegam as mais antigas. O teclado empurra a
 * conversa inteira, como nos apps de mensagem. Só um pedaço da conversa fica montado (janela.ts), e todas as linhas dele de
 * uma vez: assim a posição de cada uma é exata. Quando o pedaço passa para outro ponto da conversa, a lista se põe de novo no
 * lugar sem ser refeita: refeita com o teclado aberto, ela esqueceria o espaço que ele ocupa.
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
  base,
  extra,
  altura: alturaDoCampo,
  pe,
}: PropsDaLista<L>) {
  const lista = useRef<KeyboardChatScrollViewRef>(null);
  /** Onde cada linha está, dentro do que rola. */
  const lugares = useRef(new Map<string, { y: number; altura: number }>());
  const m = useRef({
    altura: 0,
    largura: 0,
    conteudo: 0,
    rolou: 0,
    teclado: 0,
    /** O conteúdo deste lugar já foi medido, e a lista já se pôs nele. */
    medida: false,
    colocada: false,
    perto: true,
    indo: false,
    /** Entrou uma mensagem no fim e a lista vai até ela: no caminho, estar longe dele não quer dizer que a pessoa saiu dali. */
    seguindo: false,
    /** Indo ao fim, a linha de que ela não passa. */
    pararEm: null as string | null,
    /** A pessoa arrastou a lista, e quando a lista andou assim pela última vez. O Android nem sempre avisa que o dedo saiu. */
    arrastada: false,
    mexeu: 0,
    /** A quantos pontos do fim ela ainda conta como no fim. */
    limite: PERTO_DO_FIM,
    pediu: false,
    girando: false,
    /** O teclado está abrindo ou fechando: a lista anda com ele, quadro a quadro, e o tamanho dele só chega no fim. */
    movendo: false,
    /**
     * Entraram ou saíram linhas em cima. O aparelho corrige a rolagem sozinho, mas os avisos que já estavam no caminho ainda
     * trazem a posição de antes: falta a medida nova e, depois dela, o primeiro aviso que já conta com ela.
     */
    falta: null as 'medida' | 'rolagem' | null,
    /** A primeira linha à vista: é ela que segura o lugar quando o tablet gira. */
    noAlto: null as string | null,
    /** O campo de dentro de uma linha em que a pessoa escreve: é ele que fica à vista, e não o fim. */
    escrevendo: null as CampoNaLinha | null,
  });
  const giro = useRef<ReturnType<typeof setTimeout>>(undefined);
  const quadro = useRef(0);
  const [pronta, setPronta] = useState(false);
  const [idas, setIdas] = useState(0);
  const [medidas, setMedidas] = useState(0);
  // O teclado de outra tela (o da busca, por exemplo) ainda está saindo: esta lista já nasce no lugar e não anda com ele.
  const [deOutraTela, setDeOutraTela] = useState(() => KeyboardController.isVisible());
  const digitando = !!rodape && !temDepois;

  // Outro ponto da conversa: as linhas dele acabaram de entrar, e a lista só aparece de novo no lugar certo.
  const [vez, setVez] = useState(lugar.vez);
  if (lugar.vez !== vez) {
    setVez(lugar.vez);
    setPronta(false);
  }

  /** O que o teclado e as linhas a mais do campo cobrem, além do campo de uma linha. */
  const coberto = () => (m.current.teclado ? m.current.teclado - (pe - esp.xs) : 0) + extra.get();

  function conferir() {
    const { altura, conteudo, rolou, colocada, girando, movendo, falta, escrevendo, seguindo, limite } = m.current;
    // A posição ainda não é a de verdade: com ela, o que ninguém viu contaria como lido e a lista pediria mais à toa.
    if (!colocada || girando || movendo || falta) return;
    const resta = conteudo + coberto() - (rolou + altura);
    const perto = !temDepois && (resta < limite || seguindo || !!escrevendo);
    if (perto !== m.current.perto) {
      m.current.perto = perto;
      aoMudarPerto(perto);
    }
    if (!m.current.indo && !m.current.pediu) {
      const folga = altura * (perto ? 1 : TELAS_DE_FOLGA);
      const pedir = temAntes && rolou < folga ? aoPedirAntes : temDepois && resta < folga ? aoPedirDepois : null;
      if (pedir) {
        m.current.pediu = true;
        setTimeout(() => {
          m.current.pediu = false;
        }, ENTRE_PEDIDOS);
        pedir();
      }
    }
    const visivel = altura - base - coberto();
    const baixo = rolou + visivel;
    // Um ponto de folga: a posição chega arredondada, e a linha que acabou de sair por cima seguraria o lugar no giro.
    const naTela = linhas.filter((l) => {
      const onde = lugares.current.get(l.chave);
      return !!onde && onde.y + onde.altura > rolou + 1 && onde.y < baixo;
    });
    m.current.noAlto = naTela[0]?.chave ?? null;
    // No caminho até uma mensagem, o que só passa pela tela não foi lido.
    if (m.current.indo) return;
    aoVer(
      naTela.filter((l) => {
        const onde = lugares.current.get(l.chave)!;
        // Vista: a mensagem até o fim, ou um bom pedaço de uma comprida.
        return onde.y + onde.altura <= baixo + QUASE_INTEIRA || baixo - onde.y > visivel / 5;
      }),
    );
  }

  /** Sem animação, a posição já é esta: o aviso da rolagem pode chegar só depois da primeira conta. */
  function rolar(y: number, animado: boolean) {
    m.current.arrastada = false;
    lista.current?.scrollTo({ y, animated: animado });
    if (!animado) m.current.rolou = Math.max(0, Math.min(y, m.current.conteudo + coberto() - m.current.altura));
  }

  function irAoFim(animado = true) {
    rolar(FIM, animado);
  }

  /** No fim, e sem o dedo a levar a lista para outro lugar: o que entra embaixo pode ir para a vista. */
  const paradaNoFim = () => m.current.perto && Date.now() - m.current.mexeu > MEXENDO;

  /** Ao fim; se a pessoa escreve num campo no meio de uma linha, só até ele; se há onde parar antes, só até ali. */
  function seguirOFim(animado = true) {
    const { escrevendo, pararEm: marca, conteudo, altura } = m.current;
    const ultimo = conteudo + coberto() - altura;
    const linha = escrevendo && lugares.current.get(escrevendo.chave);
    if (linha) return rolar(Math.max(0, Math.min(linha.y + escrevendo.ponto() - esp.md, ultimo)), animado);
    if (marca === null) return irAoFim(animado);
    const novas = lugares.current.get(marca);
    // A marca acabou de entrar: quando ela disser onde ficou, a conversa desce.
    if (!novas) return;
    const alto = novas.y - NOVAS_NO_ALTO;
    // Cabe tudo na tela: é o fim. Não cabe: a conversa para aqui e deixa de estar nele.
    m.current.seguindo = alto >= ultimo;
    if (m.current.seguindo) return irAoFim(animado);
    m.current.limite = QUASE_INTEIRA;
    rolar(Math.max(0, alto), animado);
  }

  function irPara(chave: string, onde: 'alto' | 'meio', animado: boolean) {
    const linha = lugares.current.get(chave);
    if (!linha) return;
    const visivel = m.current.altura - base - coberto();
    const folga = onde === 'alto' ? NOVAS_NO_ALTO : Math.max(esp.md, (visivel - linha.altura) / 2);
    rolar(Math.max(0, linha.y - folga), animado);
  }

  useImperativeHandle(ref, () => ({
    irAoFim: (animado) => {
      m.current.pararEm = null;
      irAoFim(animado);
    },
    conferir,
    manterAVista: (campo) => {
      m.current.escrevendo = campo;
      // Com o teclado já aberto, não vem aviso nenhum dele.
      if (campo && m.current.teclado) seguirOFim();
    },
    irPara: (chave) => {
      if (!m.current.colocada || !lugares.current.has(chave)) return false;
      m.current.seguindo = false;
      m.current.pararEm = null;
      m.current.indo = true;
      setIdas((n) => n + 1);
      irPara(chave, 'meio', true);
      return true;
    },
  }));

  const chegar = useEffectEvent(() => {
    m.current.indo = false;
    conferir();
  });
  useEffect(() => {
    if (!idas) return;
    const relogio = setTimeout(() => chegar(), NO_CAMINHO);
    return () => clearTimeout(relogio);
  }, [idas]);
  // A conversa acabou de aparecer no lugar: as contas (e o que está sendo lido) começam aqui.
  useEffect(() => {
    if (pronta) chegar();
  }, [pronta]);

  // Antes de as linhas novas dizerem onde ficaram: a posição das que saíram não vale mais.
  useLayoutEffect(() => {
    const montadas = new Set(linhas.map((l) => l.chave));
    for (const chave of lugares.current.keys()) if (!montadas.has(chave)) lugares.current.delete(chave);
  }, [linhas]);
  const primeira = linhas.find((l) => l.tipo === 'mensagem')?.chave;
  // Quando a altura do que entra em cima é a mesma do que sai embaixo, o conteúdo fica do mesmo tamanho, e o Android só mostra
  // a posição corrigida um quadro depois: a conversa piscaria. Com o fundo trocado junto, sai tudo no mesmo quadro.
  const [fundo, setFundo] = useState({ primeira, qual: 0 });
  if (fundo.primeira !== primeira) setFundo({ primeira, qual: 1 - fundo.qual });
  const primeiraDeAntes = useRef(primeira);
  useLayoutEffect(() => {
    if (primeiraDeAntes.current !== primeira) m.current.falta = 'medida';
    primeiraDeAntes.current = primeira;
  }, [primeira]);
  /** Uma medida nova chegou: das linhas que entraram, falta só o aviso da rolagem já corrigida. */
  function mediu() {
    if (m.current.falta === 'medida') m.current.falta = 'rolagem';
  }
  // Depois de entrarem ou saírem linhas: se ainda falta conversa para encher a tela, pede mais. Aqui a posição já é a de
  // agora mesmo sem aviso: numa conversa que cabe na tela, nada rola.
  const conferirMedida = useEffectEvent(() => {
    m.current.falta = null;
    conferir();
  });
  useEffect(() => {
    const relogio = setTimeout(() => conferirMedida(), MEDIR);
    return () => clearTimeout(relogio);
  }, [medidas, primeira]);

  const colocarAssimMesmo = useEffectEvent(() => colocar(true));
  useLayoutEffect(() => {
    m.current.medida = false;
    m.current.colocada = false;
    m.current.seguindo = false;
    m.current.pararEm = null;
    const relogio = setTimeout(() => colocarAssimMesmo(), ESPERA_DO_LUGAR);
    return () => {
      clearTimeout(relogio);
      cancelAnimationFrame(quadro.current);
    };
  }, [lugar.vez]);

  /** Cada lugar novo, com tudo já medido: só então a conversa aparece. */
  function colocar(assimMesmo = false) {
    if (m.current.colocada || !m.current.altura || !m.current.conteudo) return;
    const { chave, onde } = lugar;
    // A linha procurada ainda não disse onde ficou (se ela não está mais na conversa, vale o fim).
    const semMedida = chave !== null && !lugares.current.has(chave) && linhas.some((l) => l.chave === chave);
    if (!assimMesmo && (!m.current.medida || semMedida)) return;
    const por = () => {
      if (chave !== null && lugares.current.has(chave)) irPara(chave, onde, false);
      else irAoFim(false);
    };
    m.current.colocada = true;
    m.current.falta = null;
    // Até aparecer, nada de pedir mais mensagens: elas mudariam o lugar no meio da conta.
    m.current.indo = true;
    por();
    // Já aqui: quem abriu na primeira não lida não está no fim, e uma linha que muda de altura não pode levar para lá.
    conferir();
    // De novo, com as linhas já na tela: no Android, a rolagem passa na frente delas e pararia no fim das que saíram.
    quadro.current = requestAnimationFrame(() => {
      por();
      quadro.current = requestAnimationFrame(() => {
        por();
        setPronta(true);
      });
    });
  }

  /** O tablet girou: tudo muda de altura, em mais de uma passada. Quem estava no fim continua nele; quem lia, onde lia. */
  function acompanharOGiro(largura: number): boolean {
    const girou = m.current.colocada && !!m.current.largura && largura !== m.current.largura;
    m.current.largura = largura;
    if (girou) m.current.girando = true;
    if (!m.current.girando) return false;
    const ficar = () => {
      const onde = m.current.perto || !m.current.noAlto ? undefined : lugares.current.get(m.current.noAlto);
      if (onde) rolar(onde.y, false);
      else seguirOFim(false);
    };
    ficar();
    clearTimeout(giro.current);
    giro.current = setTimeout(() => {
      m.current.girando = false;
      ficar();
      // Quando a conversa cabe na tela, nada rola: sem isto, o que apareceu com o giro não contaria como lido.
      setMedidas((n) => n + 1);
    }, GIRAR);
    return true;
  }
  useEffect(() => () => clearTimeout(giro.current), []);

  // Mandei uma mensagem, ou chegou uma (ou o "digitando…") e eu estava no fim: a conversa acompanha. Quem lê as antigas não
  // sai do lugar porque a outra pessoa começou a escrever.
  const fimDeAntes = useRef(fim);
  const acompanhar = useEffectEvent(() => {
    const mandei = fim !== fimDeAntes.current && minha;
    fimDeAntes.current = fim;
    // Várias seguidas: quem ainda ia para a de antes continua indo.
    const vai = m.current.colocada && !temDepois && (mandei || m.current.seguindo || paradaNoFim());
    m.current.seguindo = vai;
    m.current.pararEm = vai && !mandei && linhas.some((l) => l.chave === pararEm) ? pararEm : null;
    // Chegou enquanto a pessoa subia a conversa: ela fica onde está, e o botão diz que há uma nova embaixo.
    if (vai) m.current.limite = PERTO_DO_FIM;
    else if (m.current.perto) m.current.limite = QUASE_INTEIRA;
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

  // O campo cresceu (mais uma linha, a resposta citada, um texto colado): quem estava no fim continua vendo a última mensagem.
  const seguirOCampo = useEffectEvent(() => {
    if (!m.current.colocada || !m.current.perto) return;
    const relogio = setTimeout(() => seguirOFim(false), ASSENTAR);
    return () => clearTimeout(relogio);
  });
  useEffect(() => seguirOCampo(), [alturaDoCampo]);

  // O teclado abre e fecha: a lista anda com ele, e as contas esperam ele parar.
  const parou = useEffectEvent((alturaDoTeclado: number) => {
    const outra = alturaDoTeclado !== m.current.teclado;
    m.current.teclado = alturaDoTeclado;
    setDeOutraTela(false);
    return outra;
  });
  // No Android, o teclado que abre ou fecha junto com uma janela (o menu, uma folha) pode chegar sem o caminho, só com o fim:
  // quem estava no fim da conversa continua vendo a última mensagem.
  const assentou = useEffectEvent((outraAltura: boolean) => {
    m.current.movendo = false;
    if (m.current.escrevendo && m.current.teclado) seguirOFim();
    else if (noAndroid && outraAltura && m.current.colocada && m.current.perto) irAoFim(false);
    conferir();
  });
  useEffect(() => {
    let relogio: ReturnType<typeof setTimeout> | undefined;
    let mudou = false;
    const chegou = (altura: number) => {
      clearTimeout(relogio);
      mudou = parou(altura) || mudou;
      relogio = setTimeout(() => {
        assentou(mudou);
        mudou = false;
      }, ASSENTAR);
    };
    const moveu = (ate: number) => {
      m.current.movendo = true;
      clearTimeout(relogio);
      relogio = setTimeout(() => chegou(ate), TECLADO_PAROU);
    };
    const ouvintes = [
      KeyboardEvents.addListener('keyboardWillShow', (e) => moveu(e.height)),
      KeyboardEvents.addListener('keyboardWillHide', () => moveu(0)),
      KeyboardEvents.addListener('keyboardDidShow', (e) => chegou(e.height)),
      KeyboardEvents.addListener('keyboardDidHide', () => chegou(0)),
    ];
    // O de outra tela pode ter acabado de sair entre o desenho desta lista e agora.
    const jaSaiu = setTimeout(() => {
      if (!KeyboardController.isVisible()) setDeOutraTela(false);
    });
    return () => {
      for (const o of ouvintes) o.remove();
      clearTimeout(relogio);
      clearTimeout(jaSaiu);
    };
  }, []);

  return (
    <KeyboardChatScrollView
      ref={lista}
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
      keyboardLiftBehavior="always"
      freeze={deOutraTela}
      offset={pe - esp.xs}
      extraContentPadding={extra}
      // O começo (índice 0) não conta: quem segura o lugar é uma mensagem.
      maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
      contentContainerStyle={[estilos.conteudo, { paddingBottom: base }]}
      style={[estilos.lista, { opacity: pronta ? 1 : 0 }, noAndroid && { backgroundColor: FUNDOS[fundo.qual] }]}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      // Todos os avisos: com um intervalo, o Android joga fora o último, o da correção de quando entram as de antes, e a lista
      // (e a conta do teclado, na biblioteca) ficaria achando que a tela está em outro ponto.
      scrollEventThrottle={1}
      onScrollBeginDrag={() => {
        m.current.arrastada = true;
        m.current.mexeu = Date.now();
        m.current.seguindo = false;
        m.current.pararEm = null;
      }}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { contentOffset, contentSize } = e.nativeEvent;
        // Numa conversa que cabe na tela, a mensagem nova empurra as outras para cima, e o aparelho rola para elas não saírem
        // do lugar: a nova ficaria escondida embaixo, atrás do teclado.
        if (m.current.seguindo && !m.current.movendo && contentOffset.y < m.current.rolou - 1) seguirOFim();
        if (m.current.arrastada) m.current.mexeu = Date.now();
        m.current.rolou = contentOffset.y;
        if (m.current.falta === 'rolagem' && Math.abs(contentSize.height - m.current.conteudo) < 1)
          m.current.falta = null;
        conferir();
      }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        const encolheu = m.current.altura - height;
        m.current.altura = height;
        const girou = acompanharOGiro(width);
        if (!m.current.colocada) colocar();
        // A janela mudou só de altura (a tela dividida, a faixa do alto): o que estava embaixo continua embaixo.
        else if (encolheu && !girou) {
          rolar(m.current.rolou + encolheu, false);
          setMedidas((n) => n + 1);
        }
      }}
      onContentSizeChange={(largura, altura) => {
        const cresceu = altura - m.current.conteudo;
        m.current.conteudo = altura;
        m.current.medida = true;
        mediu();
        const girou = acompanharOGiro(largura);
        if (!m.current.colocada) {
          colocar();
          return;
        }
        if (girou) return;
        const { seguindo, pararEm: marca, falta } = m.current;
        if (seguindo || marca !== null || (paradaNoFim() && !falta && Math.abs(cresceu) < CRESCE_POUCO)) seguirOFim();
        // As contas ficam para o aviso da rolagem ou, se nada rolar, para daqui a pouco: as linhas ainda vão dizer onde estão.
        setMedidas((n) => n + 1);
      }}
    >
      <View collapsable={false}>{cabecalho}</View>
      {linhas.map((linha) => (
        <View
          key={linha.chave}
          collapsable={false}
          onLayout={(e) => {
            const { y, height } = e.nativeEvent.layout;
            lugares.current.set(linha.chave, { y, altura: height });
            mediu();
            if (lugar.chave === linha.chave) colocar();
            if (m.current.pararEm === linha.chave) seguirOFim();
          }}
        >
          {desenhar(linha)}
        </View>
      ))}
      <View collapsable={false}>{rodape}</View>
    </KeyboardChatScrollView>
  );
}

const estilos = StyleSheet.create({
  lista: { flex: 1 },
  // Poucas mensagens: ficam embaixo, perto do campo.
  conteudo: { flexGrow: 1, justifyContent: 'flex-end' },
});
