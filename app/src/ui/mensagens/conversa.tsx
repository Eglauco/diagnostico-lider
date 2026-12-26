import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { avisarQueDigito, useAoVivo } from '@/api/ao-vivo';
import { desistir, mandar, mandarDeNovo, naTela, useSaida } from '@/api/caixa-de-saida';
import { ErroDaApi } from '@/api/cliente';
import {
  apagarMensagem,
  contarComoFoi,
  editarMensagem,
  fecharConversa,
  ficarJunto,
  lerConversa,
  mandarJa,
  marcarLeitura,
  mostrarCoberta,
  puxarAntigas,
  puxarAte,
  reagirAMensagem,
  relerSituacao,
  useInicioDasMensagens,
} from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { convidarParaOPush, dispensarAvisosDaConversa } from '@/api/push';
import { useSessao } from '@/api/sessao';
import { noMeioDaFrase } from '@/dominio/catalogo';
import {
  COMBINADOS_ABERTOS,
  comoChamar,
  daParaContar,
  esperaResposta,
  estadoDoEnvio,
  linhasDaConversa,
  mensagemPedida,
  novasDe,
  novasMensagens,
  primeiraDasNovas,
  quantasNovas,
  resumoDe,
  textoDe,
  ultimaMinha,
  type Combinado,
  type Conversa,
  type LinhaDaConversa,
  type Mensagem,
  type MensagemNaTela,
} from '@/dominio/mensagens';
import { Botao, tocar, Toque } from '@/ui/base';
import { Dialogo } from '@/ui/dialogo';
import { Icone } from '@/ui/icones';
import { LARGURA_DO_TABLET } from '@/ui/medidas';
import { cor, esp, fonte, noPeDaTela } from '@/ui/tema';

import type { AcoesDaConversa } from './acoes';
import { useAgora } from './agora';
import { AvisoRapido, useAvisoRapido } from './aviso-rapido';
import { BuscaNaConversa } from './busca-na-conversa';
import { CabecalhoDaConversa } from './cabecalho-da-conversa';
import { useChaveDoEnvio } from './chave-do-envio';
import { ComecoDaConversa } from './comeco-da-conversa';
import { ALTURA_DO_COMPOSITOR, Compositor, type ControleDoCompositor } from './compositor';
import { Digitando } from './digitando';
import { useEmDia } from './em-dia';
import { FaixaDoCombinado, FolhaDoMais, FolhaDosDois, type OQueMandar } from './folhas';
import {
  janelaEm,
  janelaNasNovas,
  janelaNoFim,
  maisAntigas,
  maisNovas,
  MONTADAS,
  pontasDa,
  type Janela,
} from './janela';
import { useDuasColunas, useLarguraDaConversa } from './larga';
import { LinhaDaMensagem } from './linha-da-mensagem';
import { ListaDaConversa } from './lista-da-conversa';
import type { ControleDaLista, LugarNaConversa } from './lista-da-conversa.tipos';
import { MenuDaMensagem, type MenuAberto } from './menu-da-mensagem';
import { useNaFrente, useSemVer, voltarParaAsMensagens } from './na-frente';
import { OpcoesDaConversa } from './opcoes-da-conversa';
import { comecoDoCombinado, useTextoParaOCampo } from './passar';
import { useRascunho } from './rascunho';
import { fecharOTeclado } from './teclado';
import { RodapeParado } from './rodape-parado';
import { abrirLink } from './texto';

/** A mensagem precisa ficar um instante na tela para contar como lida. */
const PARA_LER = 400;
/** Quantas páginas de mensagens antigas valem a busca do cartão de um combinado. */
const PAGINAS_ATE_O_CARTAO = 12;
/** O clarão da mensagem procurada dura isto; depois, procurar a mesma acende de novo. */
const ACESA_POR = 1_700;
/** Buscar uma mensagem antiga que demora mais que isto merece um recado. */
const DEMOROU = 350;
const depois = () => undefined;
const ehOCartaoDe = (id: string) => (m: Mensagem) => m.tipo === 'combinado' && m.combinado?.id === id && !m.apagada;
/** Quantas telas mostram cada conversa. */
const abertas = new Map<string, number>();

/**
 * A conversa com alguém: as mensagens, o combinado aberto à vista e o campo de escrever colado no teclado. Quando algo
 * impede de escrever, a conversa continua aberta para ler e o motivo fica no lugar do campo. O pedido que a outra pessoa
 * apagou depois de lido também aparece aqui, por alguns dias: ainda dá para denunciar, e o campo manda um pedido meu.
 */
export function ConversaAberta({
  conversa: c,
  combinado,
  mensagem,
  tema,
  post,
}: {
  conversa: Conversa;
  /** Do aviso "É hoje": abre o "Como foi?" deste combinado. */
  combinado?: string;
  /** De um aviso ou da busca: vai até esta mensagem. */
  mensagem?: string;
  /** O tema do perfil em que a pessoa tocou para perguntar: o campo convida a falar dele, até ela mandar. */
  tema?: string;
  /** A conversa do mural de onde a pessoa veio: vai junto de um pedido. */
  post?: string;
}) {
  const { codigo, nome, pessoa } = c;
  const primeiro = comoChamar(nome);
  const consultas = useQueryClient();
  const dono = useSessao().pessoa?.email ?? '';
  const margens = useSafeAreaInsets();
  const duas = useDuasColunas();
  const largura = useLarguraDaConversa();
  const agora = useAgora();
  const naFrente = useNaFrente();
  const digitando = useAoVivo((e) => !!e.digitando[codigo]);
  const saindo = useSaida((e) => e.itens);
  const item = useInicioDasMensagens(false).data?.conversas.find((i) => i.codigo === codigo);
  const { aviso, avisar, falhou } = useAvisoRapido();

  const lista = useRef<ControleDaLista>(null);
  const campo = useRef<ControleDoCompositor>(null);
  const [novas, setNovas] = useState(() => novasDe(c));
  // O que chegou sem a pessoa ver (ela estava em outra tela ou em outro app) ganha a marca de onde começa, e a conversa para
  // nela. Para quem já voltou, uma só dispensa a marca: ela aparece no fim.
  const maisNova = c.mensagens.at(-1)?.seq ?? 0;
  const { semVer, saidas } = useSemVer(naFrente);
  const [conferida, setConferida] = useState(maisNova);
  const [porVer, setPorVer] = useState(false);
  /** Em qual das vezes que a pessoa esteve aqui a marca foi feita. */
  const [marcada, setMarcada] = useState(saidas);
  /** A primeira das que acabaram de chegar, até aparecer: a conversa para no começo dela, e a comprida se lê de cima. */
  const [recente, setRecente] = useState<{ chave: string; seq: number } | null>(null);
  if (maisNova !== conferida) {
    setRecente(c.mensagens.find((m) => !m.minha && !m.apagada && m.seq > conferida) ?? null);
    setConferida(maisNova);
    const daVez = marcada === saidas ? novas : null;
    const chegaram = daVez ? { ...daVez, ate: maisNova } : novasDe(c);
    if (chegaram && semVer && !c.mensagens.at(-1)?.minha && (daVez || !naFrente || quantasNovas(c) > 1)) {
      setNovas(chegaram);
      setMarcada(saidas);
      if (!daVez) setPorVer(true);
    }
  }
  /** A que a busca, um aviso ou um combinado pediu: se já está no aparelho, a conversa abre nela, e não no fim. */
  const [pedida] = useState(() => {
    const seq = mensagemPedida(c, mensagem, combinado);
    return seq === null ? undefined : c.mensagens.find((m) => m.seq === seq);
  });
  const [janela, setJanela] = useState(() => {
    if (pedida) return janelaEm(c.mensagens, pedida.seq);
    const primeira = novas && primeiraDasNovas(c.mensagens, novas);
    return primeira ? janelaNasNovas(c.mensagens, primeira.seq) : janelaNoFim(c.mensagens);
  });
  const [lugar, setLugar] = useState<LugarNaConversa>(
    pedida ? { vez: 0, chave: pedida.chave, onde: 'meio' } : { vez: 0, chave: novas ? 'novas' : null, onde: 'alto' },
  );
  const [perto, setPerto] = useState(true);
  const [puxando, setPuxando] = useState(false);
  const [naoPuxou, setNaoPuxou] = useState(false);
  const [acesa, setAcesa] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuAberto | null>(null);
  /** O menu já mostra a mensagem dele por cima: a da conversa some, para não aparecer em dobro. */
  const [erguida, setErguida] = useState(false);
  const [apagando, setApagando] = useState<MensagemNaTela | null>(null);
  const [desfazendo, setDesfazendo] = useState<Combinado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [folha, setFolha] = useState<'opcoes' | 'mais' | 'dois' | null>(null);
  const [buscando, setBuscando] = useState(false);

  const escreve = c.situacao === 'aceita' && !c.impedimento;
  /** Não há mais conversa entre os dois: o que eu escrever é um pedido. */
  const semConversa = c.situacao === 'nova';
  /** O pedido que a outra pessoa apagou depois que eu li: por uns dias, ainda dá para denunciar. */
  const pedidoApagado = semConversa ? c.mensagens.find((m) => !m.minha && m.guardada) : undefined;
  const espera = c.impedimento === 'esperando';
  const pode = {
    escrever: escreve,
    editar: escreve || espera,
    denunciar: !!pessoa || c.mensagens.some((m) => m.guardada),
  };
  const daqui = saindo.filter((i) => i.codigo === codigo && !c.mensagens.some((m) => m.chave === i.chave));
  const mensagens: MensagemNaTela[] = daqui.length ? [...c.mensagens, ...daqui.map(naTela)] : c.mensagens;
  const [de, ate] = pontasDa(mensagens, janela);
  const linhas = linhasDaConversa(mensagens, novas, c.temAntes, agora, [de, ate]);
  const minhaUltima = ultimaMinha(mensagens);
  const porLer = quantasNovas(c);

  // ------------------------------------------------------------------ as medidas

  const tablet = largura >= LARGURA_DO_TABLET;
  const margem = duas ? 32 : tablet ? 24 : 12;
  const maxima = Math.min(460, Math.round((largura - margem * 2) * 0.815));
  const pe = noPeDaTela(margens.bottom, duas ? 18 : esp.xs);
  const base = ALTURA_DO_COMPOSITOR + (duas ? 2 : 0) + pe;
  const [altura, setAltura] = useState(base);
  const extra = useSharedValue(0);

  // ------------------------------------------------------------------ o rascunho

  const rascunho = useRascunho(codigo, dono, c.rascunho, c.situacao === 'aceita');
  const doTema = !!tema && c.temas.includes(tema);
  /** O que vai junto do que eu escrever, dito no convite do campo ("Sobre conversas difíceis…"). */
  const [assunto, setAssunto] = useState(() =>
    doTema ? noMeioDaFrase(tema) : post && c.situacao === 'nova' ? 'a conversa no mural' : null,
  );
  // "Perguntar como foi": o começo da mensagem vem de outra tela, e a pessoa muda antes de enviar. Vazio (aceitou um
  // pedido): só o campo pronto para responder.
  const deixado = useTextoParaOCampo((e) => (e.codigo === codigo ? e : null));
  /** O cartão de um combinado: aqui ou, se for antigo, nas mensagens de antes. */
  async function buscarCartao(id: string) {
    const achar = () => lerConversa(consultas, codigo)?.mensagens.find(ehOCartaoDe(id));
    // Dos combinados da conversa, dá para saber em que mensagem cada um está: vai direto até ela.
    const numero = lerConversa(consultas, codigo)?.combinados.find((x) => x.id === id)?.seq;
    if (numero) await puxarAte(consultas, codigo, numero);
    for (let volta = 0; volta < PAGINAS_ATE_O_CARTAO; volta++) {
      const m = achar();
      if (m || numero || !lerConversa(consultas, codigo)?.temAntes) return m;
      await puxarAntigas(consultas, codigo);
    }
  }
  const receberTexto = useEffectEvent(() => {
    if (!deixado) return;
    useTextoParaOCampo.setState({ codigo: null, texto: '', combinado: null });
    campo.current?.escrever(deixado.texto);
    if (deixado.combinado)
      buscarCartao(deixado.combinado).then((cartao) => cartao && campo.current?.responder(cartao), depois);
  });
  useEffect(() => {
    if (deixado && naFrente) receberTexto();
  }, [deixado, naFrente]);

  // ------------------------------------------------------------------ em dia e lida

  useEmDia(codigo, naFrente, !!c.impedimento || !c.recebe);

  // A mesma conversa pode estar em duas telas (o perfil aberto por cima dela leva a ela de novo): só a última a fechar
  // guarda o fim dela.
  useEffect(() => {
    abertas.set(codigo, (abertas.get(codigo) ?? 0) + 1);
    return () => {
      const restam = (abertas.get(codigo) ?? 1) - 1;
      if (restam > 0) abertas.set(codigo, restam);
      else {
        abertas.delete(codigo);
        fecharConversa(consultas, codigo);
      }
    };
  }, [consultas, codigo]);

  /** As mensagens estão mesmo à vista: nada por cima delas (a busca, o menu, uma folha, uma pergunta). */
  const aVista = naFrente && !buscando && !menu && !folha && !apagando && !desfazendo;
  /** A mensagem mais nova que já apareceu na tela. */
  const vista = useRef(0);
  const saindoDaqui = useRef(false);
  const relogioDaLeitura = useRef<ReturnType<typeof setTimeout>>(undefined);
  function agendarLeitura() {
    if (relogioDaLeitura.current || !aVista) return;
    if (vista.current <= c.lidaAte && !item?.marcadaNaoLida && !item?.novidade) return;
    relogioDaLeitura.current = setTimeout(() => {
      relogioDaLeitura.current = undefined;
      if (!saindoDaqui.current) marcarLeitura(consultas, codigo, vista.current).catch(depois);
    }, PARA_LER);
  }
  /** A primeira das que ela não viu chegar já apareceu: daqui em diante, a conversa acompanha o fim. */
  function viuAsNovas() {
    if (porVer && vista.current > (novas?.depoisDe ?? 0)) setPorVer(false);
    if (recente && vista.current >= recente.seq) setRecente(null);
  }
  function aoVer(naTelaAgora: LinhaDaConversa[]) {
    // Com algo por cima, ninguém está lendo: a lista diz de novo o que está na tela quando a conversa volta à vista.
    if (!aVista) return;
    for (const l of naTelaAgora)
      if (l.tipo === 'mensagem' && !l.m.saida && l.m.seq > vista.current) vista.current = l.m.seq;
    viuAsNovas();
    agendarLeitura();
  }
  // Numa conversa curta, que cabe na tela, a mensagem que chega não rola nem estica nada, e a lista não tem o que avisar:
  // quem está no fim já a vê.
  const [maisNovaAoAbrir] = useState(maisNova);
  const chegouNoFim = useEffectEvent(() => {
    if (!perto || !aVista) return;
    vista.current = Math.max(vista.current, maisNova);
    viuAsNovas();
    agendarLeitura();
  });
  useEffect(() => {
    if (maisNova === maisNovaAoAbrir) return;
    const relogio = setTimeout(() => chegouNoFim(), 400);
    return () => clearTimeout(relogio);
  }, [maisNova, maisNovaAoAbrir]);
  const conferirLeitura = useEffectEvent(agendarLeitura);
  useEffect(() => {
    if (!aVista) return;
    lista.current?.conferir();
    conferirLeitura();
    return () => {
      clearTimeout(relogioDaLeitura.current);
      relogioDaLeitura.current = undefined;
    };
  }, [aVista, item?.marcadaNaoLida, item?.novidade]);

  // O que mandei de outra tela (o "Como foi?", uma aula) chegou com a conversa atrás dela: na volta, o fim está à vista.
  const deixei = useRef<string | undefined>(undefined);
  const irParaTras = useEffectEvent(() => {
    deixei.current = mensagens.at(-1)?.chave;
  });
  const voltarParaCa = useEffectEvent(() => {
    const ultima = mensagens.at(-1);
    if (deixei.current && ultima?.minha && ultima.chave !== deixei.current) irAoFim(false);
  });
  useEffect(() => {
    if (!naFrente) return;
    // Só passou por aqui a caminho de outra tela: a volta que conta é a próxima.
    let assentou = false;
    const relogio = setTimeout(() => {
      assentou = true;
      voltarParaCa();
    }, 80);
    return () => {
      clearTimeout(relogio);
      if (assentou) irParaTras();
    };
  }, [naFrente]);

  // Aberta: o aviso dela na bandeja do celular já cumpriu o papel.
  const ultimaDela = c.mensagens.findLast((m) => !m.minha)?.seq;
  useEffect(() => {
    if (naFrente) void dispensarAvisosDaConversa(codigo, nome);
  }, [naFrente, codigo, nome, ultimaDela]);

  // ------------------------------------------------------------------ andar pela conversa

  /** Monta outro ponto da conversa, já com esta linha no meio da tela (nula: o fim). */
  function pular(para: Janela, chave: string | null) {
    setJanela(para);
    setLugar((l) => ({ vez: l.vez + 1, chave, onde: 'meio' }));
  }

  function irAoFim(animado = true) {
    if (ate < mensagens.length) pular(janelaNoFim(mensagens), null);
    else lista.current?.irAoFim(animado);
  }

  /** Vai até uma mensagem: a que já está aqui ou, se for antiga, depois de buscar as de antes. */
  async function irAte(qual: (m: Mensagem) => boolean, buscar: () => Promise<unknown>) {
    const achar = () => lerConversa(consultas, codigo)?.mensagens.find(qual);
    let m = achar();
    if (!m && lerConversa(consultas, codigo)?.temAntes) {
      let avisei = false;
      const relogio = setTimeout(() => {
        avisei = true;
        avisar({ texto: 'Buscando a mensagem…' });
      }, DEMOROU);
      setPuxando(true);
      try {
        await buscar();
        // As de antes chegaram: o recado de que não deu para buscá-las não vale mais.
        setNaoPuxou(false);
      } catch (e) {
        falhou(e);
        return;
      } finally {
        clearTimeout(relogio);
        setPuxando(false);
      }
      if (avisei) avisar(null);
      m = achar();
    }
    if (!m) {
      avisar({ texto: 'Esta mensagem não está mais na conversa.' });
      return;
    }
    const { chave, seq } = m;
    // Fora do pedaço montado, aparece lá de uma vez, sem atravessar a conversa inteira.
    if (!lista.current?.irPara(chave)) pular(janelaEm(lerConversa(consultas, codigo)?.mensagens ?? [], seq), chave);
    setAcesa(chave);
    setTimeout(() => setAcesa((a) => (a === chave ? null : a)), ACESA_POR);
  }
  const irPara = (seq: number) =>
    irAte(
      (m) => m.seq === seq,
      () => puxarAte(consultas, codigo, seq),
    );
  const irAoCombinado = (id: string) => irAte(ehOCartaoDe(id), () => buscarCartao(id));

  /** As de antes: as que já estão no aparelho e, quando elas acabam, as do servidor. */
  async function pedirAntes() {
    if (de > 0) {
      setJanela(maisAntigas(mensagens, janela));
      return;
    }
    if (puxando) return;
    setPuxando(true);
    setNaoPuxou(false);
    try {
      await puxarAntigas(consultas, codigo);
      const agoraTem = lerConversa(consultas, codigo)?.mensagens ?? [];
      setJanela((j) => maisAntigas(agoraTem, j));
    } catch {
      setNaoPuxou(true);
    } finally {
      setPuxando(false);
    }
  }

  const abrirComoFoi = (x: Combinado) =>
    router.push({ pathname: '/mensagens/como-foi', params: { codigo, combinado: x.id } });

  // O que o aviso (ou a busca) pediu: a mensagem ou o "Como foi?". Vale também com a conversa já aberta.
  const atender = useEffectEvent(() => {
    if (mensagem) {
      router.setParams({ mensagem: undefined });
      setTimeout(() => void irPara(Number(mensagem)), 350);
    }
    if (combinado) {
      router.setParams({ combinado: undefined });
      const qual = c.combinados.find((x) => x.id === combinado) ?? c.mensagens.find(ehOCartaoDe(combinado))?.combinado;
      if (qual && daParaContar(qual)) abrirComoFoi(qual);
      else setTimeout(() => void irAoCombinado(combinado), 350);
    }
  });
  useEffect(() => atender(), [mensagem, combinado]);

  // ------------------------------------------------------------------ o que fazer com cada mensagem

  function combinar(comeco?: { texto: string; trecho: Combinado['trecho'] }) {
    const abertos = lerConversa(consultas, codigo)?.combinados.filter((x) => x.meu && x.situacao === 'aberto') ?? [];
    if (abertos.length >= COMBINADOS_ABERTOS) {
      avisar({
        texto: `Você já tem ${COMBINADOS_ABERTOS} combinados abertos com ${primeiro}. Conte como foi um deles antes.`,
      });
      return;
    }
    if (comeco) comecoDoCombinado.deixar(comeco);
    router.push({ pathname: '/mensagens/combinado', params: { codigo } });
  }

  const acoes: AcoesDaConversa = {
    abrirMenu: (m, lugar) => setMenu({ m, lugar }),
    mostrar: (m) => mostrarCoberta(consultas, codigo, m.seq),
    responder: (m) => campo.current?.responder(m),
    irPara: (seq) => void irPara(seq),
    copiar: (m) => {
      void Clipboard.setStringAsync(textoDe(m)).then(() => avisar({ texto: 'Copiado' }), falhou);
    },
    abrirLink,
    editar,
    apagar: setApagando,
    virarCombinado: (m) => combinar({ texto: m.texto ?? '', trecho: m.trecho }),
    denunciar: (m) => router.push({ pathname: '/mensagens/denunciar', params: { codigo, mensagem: String(m.seq) } }),
    ficarJunto: (x) => {
      tocar(true);
      ficarJunto(consultas, codigo, x, !x.junto).catch(falhou);
    },
    contar: abrirComoFoi,
    desfazer: setDesfazendo,
    responderOlhares: (o) =>
      router.push({ pathname: '/mensagens/responder-olhares', params: { codigo, olhares: o.id } }),
    tentarDeNovo: (m) => mandarDeNovo(m.chave),
    desistir: (m) => desistir(m.chave),
  };

  function escolherNoMais(o: OQueMandar) {
    if (o === 'combinado') combinar();
    else if (o === 'aula') router.push({ pathname: '/mensagens/aula', params: { codigo } });
    else router.push({ pathname: '/mensagens/olhares', params: { codigo } });
  }

  function mandarTexto(texto: string, respondendo: MensagemNaTela | null) {
    mandar(
      codigo,
      { tipo: 'texto', texto, respondeA: respondendo?.seq },
      {
        responde: respondendo
          ? {
              seq: respondendo.seq,
              minha: respondendo.minha,
              tipo: respondendo.tipo,
              resumo: resumoDe(respondendo).slice(0, 140),
              apagada: false,
            }
          : null,
      },
    );
    // De um ponto antigo da conversa, a que acabei de mandar me leva ao fim. E, depois de muito escrever, o fim fica leve.
    if (ate < mensagens.length) pular(janelaNoFim(mensagens), null);
    else if (ate - de > MONTADAS) setJanela(janelaNoFim(mensagens));
    rascunho.mandou();
    setAssunto(null);
    setNovas(null);
    setPorVer(false);
  }

  const doPedido = useChaveDoEnvio();
  const doDesfeito = useChaveDoEnvio();
  /** O pedido sai na hora ou não sai: o que o servidor não aceita (um link, por exemplo) a pessoa corrige no campo. */
  async function pedir(texto: string) {
    const corpo = { tipo: 'texto' as const, texto, ...(!assunto ? {} : doTema ? { tema } : { post }) };
    try {
      await mandarJa(consultas, codigo, { chave: doPedido.chave(corpo), ...corpo });
    } catch (e) {
      falhou(e);
      // O que dá para fazer aqui mudou (o de antes já tinha chegado, por exemplo): a conversa conta como ficou.
      if (e instanceof ErroDaApi && e.status === 409) relerSituacao(consultas, codigo);
      throw e;
    }
    doPedido.saiu();
    rascunho.mandou();
    setAssunto(null);
    convidarParaOPush('mensagens', 1_500);
  }

  // O pedido que ainda espera também se corrige (apagado, o próximo só sai amanhã): o campo abre só para isso.
  const [corrigindo, setCorrigindo] = useState<{ m: MensagemNaTela; texto?: string } | null>(null);
  if (corrigindo && !pode.editar) setCorrigindo(null);
  useEffect(() => {
    if (corrigindo) campo.current?.editar(corrigindo.m, corrigindo.texto);
  }, [corrigindo]);
  function editar(m: MensagemNaTela, texto?: string) {
    if (campo.current) campo.current.editar(m, texto);
    else setCorrigindo({ m, texto });
  }

  /** Salva a mudança numa mensagem. Se não der, o que a pessoa escreveu continua com ela. */
  async function salvar(m: MensagemNaTela, texto: string) {
    try {
      await editarMensagem(consultas, codigo, m.seq, texto);
    } catch (e) {
      const status = e instanceof ErroDaApi ? e.status : 0;
      if (status === 409) {
        // Esta não muda mais (passou do tempo, mudou muitas vezes): o texto fica no campo, para mandar outra. Se o campo já
        // tinha outro, dá para copiar.
        const voltou = !!campo.current?.escrever(texto);
        const copiar = () => void Clipboard.setStringAsync(texto).then(() => avisar({ texto: 'Copiado' }), falhou);
        falhou(e, voltou ? undefined : { rotulo: 'Copiar o que escrevi', aoTocar: copiar });
        return;
      }
      if (status === 422) editar(m, texto);
      falhou(e, status === 422 ? undefined : { rotulo: 'Tentar de novo', aoTocar: () => void salvar(m, texto) });
    }
  }

  /** As duas perguntas antes do que não volta: apagar e desfazer. */
  async function confirmar(tarefa: () => Promise<void>, fechar: () => void, frase: string) {
    setOcupado(true);
    setErro(null);
    try {
      await tarefa();
      tocar(true);
      fechar();
    } catch (e) {
      setErro(falhaDe(e, frase));
    } finally {
      setOcupado(false);
    }
  }

  // ------------------------------------------------------------------ a tela

  const pedido = c.situacao === 'pedido-enviado';
  const temNoMais = !!c.combinados.length || !!c.aulas.length;

  function desenhar(linha: LinhaDaConversa) {
    if (linha.tipo === 'dia')
      return (
        <View style={[estilos.dia, { marginHorizontal: margem }]}>
          <Text style={estilos.textoDoDia}>{linha.rotulo}</Text>
        </View>
      );
    if (linha.tipo === 'novas')
      return (
        <View style={[estilos.novas, { marginHorizontal: margem }]}>
          <View style={estilos.traco} />
          <Text style={estilos.textoDasNovas}>{novasMensagens(linha.quantas)}</Text>
          <View style={estilos.traco} />
        </View>
      );
    return (
      <View style={{ paddingHorizontal: margem }}>
        <LinhaDaMensagem
          linha={linha}
          nome={nome}
          pessoa={pessoa}
          agora={agora}
          estado={linha.chave === minhaUltima || linha.m.saida ? estadoDoEnvio(linha.m, c.lidaPelaOutra) : null}
          maxima={maxima}
          larga={duas}
          acesa={acesa === linha.chave}
          erguida={erguida && menu?.m.chave === linha.m.chave}
          pode={pode}
          acoes={acoes}
        />
      </View>
    );
  }

  return (
    <View style={estilos.tela}>
      <CabecalhoDaConversa
        pessoa={pessoa}
        nome={nome}
        detalhe={pedido ? 'Pedido enviado' : (pessoa?.linha ?? null)}
        // De quem eu bloqueei, o perfil também não se abre: o bloqueio vale para os dois lados.
        comPerfil={c.recebe && !c.bloqueada}
        digitando={digitando && escreve}
        aoLado={duas}
        aoBuscar={semConversa ? undefined : () => setBuscando(true)}
        aoAbrirOpcoes={semConversa && !c.mensagens.length ? undefined : () => setFolha('opcoes')}
      />
      <FaixaDoCombinado
        combinados={c.combinados}
        nome={nome}
        agora={agora}
        aoTocar={(x) => (x.meu && esperaResposta(x, agora) ? abrirComoFoi(x) : setFolha('dois'))}
      />

      <View style={estilos.corpo}>
        <ListaDaConversa
          ref={lista}
          linhas={linhas}
          desenhar={desenhar}
          cabecalho={
            c.temAntes && naoPuxou ? (
              <View style={estilos.naoPuxou}>
                <Text style={estilos.textoDoNaoPuxou}>Não deu para buscar as mensagens de antes.</Text>
                <Botao
                  rotulo="Tentar de novo"
                  icone="tentarDeNovo"
                  tipo="secundario"
                  carregando={puxando}
                  aoTocar={() => void pedirAntes()}
                />
              </View>
            ) : c.temAntes || de > 0 ? (
              <ActivityIndicator
                color={cor.texto3}
                style={estilos.carregando}
                accessibilityLabel="Carregando as mensagens mais antigas"
              />
            ) : (
              <ComecoDaConversa conversa={c} />
            )
          }
          rodape={
            ate < mensagens.length ? (
              <ActivityIndicator
                color={cor.texto3}
                style={estilos.carregando}
                accessibilityLabel="Carregando as mensagens mais novas"
              />
            ) : digitando && escreve ? (
              <View style={{ paddingHorizontal: margem }}>
                <Digitando nome={primeiro} />
              </View>
            ) : pedidoApagado ? (
              <View style={{ paddingHorizontal: margem }}>
                <PedidoApagado
                  nome={pedidoApagado.contaExcluida ? null : primeiro}
                  maxima={maxima}
                  aoDenunciar={() => router.push({ pathname: '/mensagens/denunciar', params: { codigo } })}
                />
              </View>
            ) : null
          }
          lugar={lugar}
          pararEm={porVer ? 'novas' : (recente?.chave ?? null)}
          fim={mensagens.at(-1)?.chave}
          minha={!!mensagens.at(-1)?.minha}
          temAntes={c.temAntes || de > 0}
          temDepois={ate < mensagens.length}
          // Depois de uma falha, só o botão pede de novo: a rolagem não fica piscando o recado.
          aoPedirAntes={() => {
            if (de > 0 || !naoPuxou) void pedirAntes();
          }}
          aoPedirDepois={() => setJanela(maisNovas(mensagens, janela))}
          aoVer={aoVer}
          aoMudarPerto={setPerto}
          base={base + 10}
          extra={extra}
          altura={altura + 10}
          pe={pe}
        />

        <KeyboardStickyView
          style={estilos.embaixo}
          offset={{ closed: 0, opened: pe - esp.xs }}
          pointerEvents="box-none"
        >
          <View style={estilos.flutua} pointerEvents="box-none">
            {perto && !aviso ? null : (
              <>
                <View style={{ flexShrink: 1 }} pointerEvents="box-none">
                  <AvisoRapido aviso={aviso} aoFechar={() => avisar(null)} />
                </View>
                {perto ? null : <BotaoDescer novas={porLer} aoTocar={() => irAoFim()} />}
              </>
            )}
          </View>
          <View
            onLayout={(e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              setAltura(h);
              extra.set(Math.max(0, h - base));
            }}
          >
            {escreve || corrigindo || (semConversa && !c.impedimento) ? (
              <Compositor
                ref={campo}
                nome={nome}
                inicial={rascunho.atual}
                assunto={assunto}
                pedido={!escreve}
                pe={pe}
                largo={duas}
                aoEscrever={(texto) => {
                  rascunho.escreveu(texto);
                  if (texto.trim() && !semConversa) avisarQueDigito(codigo);
                }}
                aoMandar={semConversa ? pedir : mandarTexto}
                aoEditar={(m, texto) => void salvar(m, texto)}
                aoPararDeEditar={() => setCorrigindo(null)}
                aoAbrirMais={() => setFolha('mais')}
              />
            ) : semConversa && !pessoa ? (
              // Um pedido de quem excluiu a conta: o que aconteceu já está escrito embaixo dele.
              <View style={{ height: pe }} />
            ) : (
              <RodapeParado codigo={codigo} impedimento={c.impedimento} frase={c.frase} pe={pe} />
            )}
          </View>
        </KeyboardStickyView>
      </View>

      <MenuDaMensagem
        aberto={menu}
        acoes={acoes}
        pode={pode}
        nome={nome}
        pessoa={pessoa}
        agora={agora}
        maxima={maxima}
        larga={duas}
        aoErguer={() => setErguida(true)}
        aoFechar={() => {
          setMenu(null);
          setErguida(false);
        }}
        aoReagir={(m, reacao) => void reagirAMensagem(consultas, codigo, m, reacao).catch(falhou)}
      />

      <FolhaDoMais aberta={folha === 'mais'} nome={nome} aoEscolher={escolherNoMais} aoFechar={() => setFolha(null)} />
      <FolhaDosDois
        aberta={folha === 'dois'}
        conversa={c}
        agora={agora}
        aoFechar={() => setFolha(null)}
        aoContar={abrirComoFoi}
        aoIrPara={(x) => void irAoCombinado(x.id)}
      />
      <OpcoesDaConversa
        alvo={
          folha === 'opcoes'
            ? {
                codigo,
                nome,
                existe: !!pessoa,
                denunciavel: pode.denunciar,
                situacao: c.situacao,
                silenciada: c.silenciada,
                fixada: c.fixada,
                arquivada: c.arquivada,
                naoLida: false,
                bloqueada: c.bloqueada,
              }
            : null
        }
        antes={[
          ...(duas || semConversa
            ? []
            : [
                {
                  chave: 'buscar',
                  rotulo: 'Buscar nesta conversa',
                  icone: 'buscar' as const,
                  aoTocar: () => setBuscando(true),
                },
              ]),
          ...(temNoMais
            ? [
                {
                  chave: 'dois',
                  rotulo: 'Combinados e aulas de vocês',
                  icone: 'combinado' as const,
                  aoTocar: () => setFolha('dois'),
                },
              ]
            : []),
        ]}
        naConversa
        aoFechar={() => setFolha((f) => (f === 'opcoes' ? null : f))}
        aoSair={() => {
          saindoDaqui.current = true;
          voltarParaAsMensagens();
        }}
        avisar={avisar}
      />

      <Dialogo
        aberto={!!apagando}
        titulo={pedido ? 'Apagar o pedido?' : 'Apagar esta mensagem?'}
        texto={
          !pessoa
            ? 'Some da conversa.'
            : pedido
              ? `Some para você e para ${primeiro}, que pode já ter lido. Para mandar outro pedido, só amanhã.`
              : `Some para você e para ${primeiro}, que pode já ter lido.`
        }
        sim="Apagar"
        nao="Cancelar"
        perigo
        carregando={ocupado}
        erro={erro}
        aoConfirmar={() =>
          void confirmar(
            () => apagarMensagem(consultas, codigo, apagando!.seq),
            () => {
              setApagando(null);
              if (pedido) voltarParaAsMensagens();
            },
            'Não deu para apagar agora. Confira a internet e tente de novo.',
          )
        }
        aoFechar={() => {
          setErro(null);
          setApagando(null);
        }}
      />
      <Dialogo
        aberto={!!desfazendo}
        titulo="Desfazer o combinado?"
        texto={`${c.impedimento ? '' : `${primeiro} vê que você desfez. `}Se só mudou o dia, você pode remarcar em “Contar como foi”.`}
        sim="Desfazer"
        nao="Manter"
        perigo
        carregando={ocupado}
        erro={erro}
        aoConfirmar={() =>
          void confirmar(
            () =>
              contarComoFoi(consultas, codigo, desfazendo!.id, {
                chave: doDesfeito.chave(desfazendo!.id),
                como: 'desfeito',
              }),
            () => setDesfazendo(null),
            'Não deu para desfazer agora. Confira a internet e tente de novo.',
          )
        }
        aoFechar={() => {
          setErro(null);
          setDesfazendo(null);
        }}
      />

      {buscando ? (
        <BuscaNaConversa
          codigo={codigo}
          nome={nome}
          agora={agora}
          aoFechar={() => setBuscando(false)}
          aoEscolher={async (seq) => {
            // Primeiro o teclado sai: descendo, ele puxaria a conversa de volta para onde ela estava.
            await fecharOTeclado();
            setBuscando(false);
            void irPara(seq);
          }}
        />
      ) : null}
    </View>
  );
}

/** Embaixo da mensagem apagada: o que aconteceu com o pedido, e a denúncia que ainda dá para fazer. */
function PedidoApagado({
  nome,
  maxima,
  aoDenunciar,
}: {
  /** O primeiro nome de quem apagou. Nulo: quem mandou excluiu a conta. */
  nome: string | null;
  maxima: number;
  aoDenunciar: () => void;
}) {
  return (
    <View style={[estilos.apagado, { maxWidth: maxima }]}>
      <Text style={estilos.textoDoApagado}>
        {nome ? `${nome} apagou o pedido que mandou para você.` : 'Quem mandou este pedido excluiu a conta.'} Se ele
        incomodou você, ainda dá para denunciar.
      </Text>
      <Toque accessibilityRole="button" onPress={aoDenunciar} style={estilos.denunciar}>
        <Icone nome="denunciar" tamanho={18} cor={cor.erro} />
        <Text style={estilos.textoDeDenunciar}>Denunciar</Text>
      </Toque>
    </View>
  );
}

/** Longe do fim: leva até a mensagem mais nova e diz quantas chegaram. */
function BotaoDescer({ novas, aoTocar }: { novas: number; aoTocar: () => void }) {
  return novas ? (
    <Botao
      rotulo={novasMensagens(novas)}
      icone="descer"
      tipo="destaque"
      aoTocar={aoTocar}
      style={estilos.descerComNovas}
    />
  ) : (
    <Toque
      accessibilityRole="button"
      accessibilityLabel="Ir para o fim da conversa"
      onPress={aoTocar}
      style={estilos.descer}
    >
      <Icone nome="descer" tamanho={20} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  corpo: { flex: 1 },
  embaixo: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  flutua: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 60,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  descer: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada3,
    borderWidth: 1,
    borderColor: cor.linha,
  },
  descerComNovas: { borderRadius: 24, paddingHorizontal: 18 },
  dia: {
    alignSelf: 'center',
    marginTop: 14,
    marginBottom: -2,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: cor.camada,
  },
  textoDoDia: { fontFamily: fonte.textoForte, fontSize: 12, lineHeight: 18, color: cor.texto3 },
  novas: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, marginBottom: 2 },
  traco: { flex: 1, height: 1, backgroundColor: 'rgba(63, 208, 201, 0.35)' },
  textoDasNovas: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.destaque },
  carregando: { height: 56 },
  naoPuxou: { alignItems: 'center', gap: 10, paddingHorizontal: esp.md, paddingVertical: esp.sm },
  textoDoNaoPuxou: {
    fontFamily: fonte.texto,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: cor.texto2,
  },
  apagado: { alignItems: 'flex-start', marginTop: 10 },
  textoDoApagado: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  denunciar: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingRight: 12 },
  textoDeDenunciar: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 20, color: cor.erro },
});
