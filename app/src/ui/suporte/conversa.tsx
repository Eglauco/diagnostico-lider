import * as Clipboard from 'expo-clipboard';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo } from '@/api/consultas';
import { dispensarAvisosDoSuporte } from '@/api/push';
import {
  atualDe,
  buscar,
  descartar,
  enviar,
  escrevendoAoSuporte,
  guardarNoSuporte,
  leuNoSuporte,
  mandarCopia,
  porNaTela,
  rascunhoDoSuporte,
  reabrir,
  tentarAbrir,
  tentarDeNovo,
  useSuporte,
  type Envio,
} from '@/api/suporte';
import { formatarTempo } from '@/dominio/formatos';
import { novasMensagens } from '@/dominio/mensagens';
import {
  ateODia,
  cartaoDoFim,
  comAAula,
  daParaEscrever,
  estaAberto,
  faltou,
  linhasDoFio,
  novasAoAbrir,
  primeiraNaoLida,
  reciboDe,
  ultimaDe,
  type Atendimento,
  type AulaDoPedido,
  type Estado,
  type LinhaDoFio,
} from '@/dominio/suporte';
import { useTecladoAberto } from '@/ui/barra-de-abas';
import { Botao, Esqueleto, Falha, tocar } from '@/ui/base';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { LARGURA_DO_TABLET } from '@/ui/medidas';
import { useAgora } from '@/ui/mensagens/agora';
import { AvisoRapido, useAvisoRapido } from '@/ui/mensagens/aviso-rapido';
import { Digitando } from '@/ui/mensagens/digitando';
import { useDuasColunas, useLarguraDaConversa } from '@/ui/mensagens/larga';
import { ListaDaConversa } from '@/ui/mensagens/lista-da-conversa';
import type { ControleDaLista, LugarNaConversa } from '@/ui/mensagens/lista-da-conversa.tipos';
import { useNaFrente, useSemVer } from '@/ui/mensagens/na-frente';
import { cor, esp, fonte, noPeDaTela } from '@/ui/tema';

import { abrirAtendimento } from './abrir';
import { AvaliacaoDoAtendimento } from './avaliacao';
import { Avisos, Bolha, ROSTO_DA_BOLHA } from './bolha';
import { CabecalhoDoAtendimento } from './cabecalho';
import { ALTURA_DO_CAMPO, Compositor } from './compositor';
import { Espera } from './espera';
import { FaltaResponder } from './falta-responder';
import { FolhaDeEncerrar, SobreOSuporte } from './folhas';
import { ImagemGrande, type ImagemDaFala } from './imagem-grande';
import { Rosto } from './rosto';

/** A mensagem precisa ficar um instante na tela para contar como lida. */
const PARA_LER = 400;
/** Quanto o cartão da espera ainda fica depois que chega a vez: o tempo de ler quem entrou. */
const CHEGOU_POR = 2_600;
/** O tempo de um cartão que apareceu (ou cresceu) ocupar o lugar dele, antes de a conversa ir até ele. */
const ASSENTAR = 320;

/**
 * Um atendimento do Suporte: a fila, a conversa e o fim, no mesmo lugar. O que falta fazer agora (esperar, responder, avaliar) é
 * um cartão no fim do fio, e o campo de escrever está sempre ali enquanto o atendimento está aberto.
 */
export function ConversaDoSuporte({
  a,
  aula,
  aoVoltar,
  aoNovo,
}: {
  a: Atendimento;
  /** A aula de onde a pessoa veio, com este atendimento já aberto: o campo começa por ela. */
  aula: AulaDoPedido | null;
  aoVoltar: () => void;
  aoNovo: () => void;
}) {
  const margens = useSafeAreaInsets();
  const duas = useDuasColunas();
  const largura = useLarguraDaConversa();
  const agora = useAgora();
  const focada = useIsFocused();
  const naFrente = useNaFrente();
  const teclado = useTecladoAberto();
  const { titulos } = useCatalogo();
  const { aviso, avisar } = useAvisoRapido();
  const digitando = useSuporte((s) => !!s.digitando[a.id]);
  const ligado = useSuporte((s) => !!s.inicio?.ligado);
  const outro = useSuporte((s) => {
    const x = atualDe(s);
    return x && x.ref !== a.ref && daParaEscrever(x) ? x.id : null;
  });
  const lista = useRef<ControleDaLista>(null);
  const [perto, setPerto] = useState(true);
  const [folha, setFolha] = useState<'menu' | 'encerrar' | 'sobre' | null>(null);
  const [imagem, setImagem] = useState<ImagemDaFala | null>(null);
  /** A aula vai na primeira mensagem. Depois dela, o campo é só da pessoa. */
  const [mandou, setMandou] = useState(false);

  const e = a.estado;
  const escreve = daParaEscrever(a);
  const maisNova = ultimaDe(a);

  // ------------------------------------------------------------------ o cartão do fim

  const [antes, setAntes] = useState(e?.situacao);
  const [chegou, setChegou] = useState(false);
  if (e && e.situacao !== antes) {
    setAntes(e.situacao);
    setChegou(antes === 'fila' && e.situacao === 'conversa');
  }
  useEffect(() => {
    if (!chegou) return;
    const relogio = setTimeout(() => setChegou(false), CHEGOU_POR);
    return () => clearTimeout(relogio);
  }, [chegou]);
  const cartao = cartaoDoFim(e, chegou);

  // ------------------------------------------------------------------ o fio

  /** Onde a conversa abre: no que a pessoa ainda não leu, no cartão que espera por ela ou no fim. */
  const [abertura, setAbertura] = useState<{
    novas: ReturnType<typeof novasAoAbrir>;
    lugar: LugarNaConversa;
    /** Abriu sem internet, só com o que estava saindo: quando o resto chegar, ela se põe no lugar de novo. */
    semHistorico: boolean;
    /** A última mensagem que já estava lá. */
    ate: number;
  } | null>(null);
  const semHistorico = !!a.id && !a.lido;
  // Um que já tem número espera o que foi dito antes: só com o que está saindo, a conversa abriria no lugar errado.
  const pronta = !!abertura || a.lido || (a.saindo.length > 0 && (!semHistorico || !!a.falha));
  if (pronta && (!abertura || (abertura.semHistorico && !semHistorico))) {
    const novas = novasAoAbrir(a);
    const primeira = novas ? 'novas' : primeiraNaoLida(a)?.chave;
    const vez = abertura ? abertura.lugar.vez + 1 : 0;
    setAbertura({
      novas,
      lugar: primeira
        ? { vez, chave: primeira, onde: 'alto' }
        : { vez, chave: cartao ? `cartao-${cartao}` : null, onde: 'meio' },
      semHistorico,
      ate: maisNova,
    });
  }
  // O que chegou sem a pessoa ver (ela espera em outra tela ou em outro app) ganha a marca de onde começa, e a conversa para nela.
  const { semVer, saidas } = useSemVer(naFrente);
  const [conferida, setConferida] = useState(maisNova);
  const [porVer, setPorVer] = useState(false);
  /** Em qual das vezes que a pessoa esteve aqui a marca foi feita. */
  const [marcada, setMarcada] = useState(saidas);
  /** A primeira das que acabaram de chegar, até aparecer: a conversa para no começo dela, e a comprida se lê de cima. */
  const [recente, setRecente] = useState<{ chave: string; seq: number } | null>(null);
  if (maisNova !== conferida) {
    setConferida(maisNova);
    // O que veio com a própria conversa não acabou de chegar.
    const aberta = abertura && !abertura.semHistorico;
    setRecente((aberta && a.mensagens.find((m) => m.de === 'equipe' && m.seq > conferida)) || null);
    const daVez = marcada === saidas ? abertura?.novas : null;
    const novas = daVez ? { ...daVez, ate: maisNova } : novasAoAbrir(a);
    if (novas && aberta && semVer && a.mensagens.at(-1)?.de !== 'eu') {
      setAbertura({ ...abertura, novas });
      setMarcada(saidas);
      if (!daVez) setPorVer(true);
    }
  }
  const linhas = abertura ? linhasDoFio(a, abertura.novas, cartao, agora) : [];
  const ultimaFala = linhas.findLast((l) => l.tipo === 'mensagem');
  const recibo = reciboDe(a);
  const porLer = a.mensagens.filter((m) => m.de === 'equipe' && m.seq > (e?.lidaPorMim ?? 0)).length;

  // ------------------------------------------------------------------ em dia e lida

  useEffect(() => {
    if (!focada) return;
    porNaTela(a.ref);
    return () => {
      if (useSuporte.getState().naTela === a.ref) porNaTela(null);
    };
  }, [focada, a.ref]);
  // Sempre que ela ganha a frente, mesmo com a linha aberta: a pessoa pode ter continuado a conversa em outro aparelho.
  const porEmDia = useEffectEvent(() => {
    if (a.id) void buscar(a.ref);
  });
  useEffect(() => {
    if (focada) porEmDia();
  }, [focada, a.ref, a.id]);

  // Aberta: o aviso dela na bandeja do celular já cumpriu o papel.
  useEffect(() => {
    if (naFrente && a.id) void dispensarAvisosDoSuporte(a.id);
  }, [naFrente, a.id, e?.ultimaSeq]);

  /** O fio está mesmo à vista: nada por cima dele. */
  const aVista = naFrente && !folha && !imagem;
  const vista = useRef(0);
  const relogioDaLeitura = useRef<ReturnType<typeof setTimeout>>(undefined);
  function agendarLeitura() {
    if (relogioDaLeitura.current || !aVista || !e || vista.current <= e.lidaPorMim) return;
    relogioDaLeitura.current = setTimeout(() => {
      relogioDaLeitura.current = undefined;
      leuNoSuporte(a.ref, vista.current);
    }, PARA_LER);
  }
  /** A primeira das que ela não viu chegar já apareceu: daqui em diante, a conversa acompanha o fim. */
  function viuAsNovas() {
    if (porVer && vista.current > (abertura?.novas?.depoisDe ?? 0)) setPorVer(false);
    if (recente && vista.current >= recente.seq) setRecente(null);
  }
  function aoVer(naTelaAgora: LinhaDoFio[]) {
    if (!aVista) return;
    for (const l of naTelaAgora) {
      const seq =
        l.tipo === 'mensagem' || l.tipo === 'aviso'
          ? (l.seq ?? 0)
          : // O cartão diz o mesmo que o aviso que saiu do fio: visto ele, visto o aviso.
            l.tipo === 'cartao' && l.qual === 'falta-responder'
            ? ultimaDe(a)
            : 0;
      if (seq > vista.current) vista.current = seq;
    }
    viuAsNovas();
    agendarLeitura();
  }
  // Numa conversa curta, que cabe na tela, o que chega não rola nem estica nada, e a lista não tem o que avisar: quem está no
  // fim já o vê. O que estava lá ao abrir é a lista que diz, já no lugar: num aparelho lento, ela demora mais que isto.
  const chegouNoFim = useEffectEvent(() => {
    if (!perto || !aVista) return;
    vista.current = Math.max(vista.current, maisNova);
    viuAsNovas();
    agendarLeitura();
  });
  const aoAbrir = abertura?.ate;
  useEffect(() => {
    if (aoAbrir === undefined || maisNova === aoAbrir) return;
    const relogio = setTimeout(() => chegouNoFim(), PARA_LER);
    return () => clearTimeout(relogio);
  }, [maisNova, aoAbrir]);
  const conferirLeitura = useEffectEvent(agendarLeitura);
  useEffect(() => {
    if (!aVista) return;
    lista.current?.conferir();
    conferirLeitura();
    return () => {
      clearTimeout(relogioDaLeitura.current);
      relogioDaLeitura.current = undefined;
    };
  }, [aVista]);

  // ------------------------------------------------------------------ andar pelo fio

  const caminho = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(caminho.current), []);
  function irDepois(chave: string) {
    clearTimeout(caminho.current);
    caminho.current = setTimeout(() => lista.current?.irPara(chave), ASSENTAR);
  }
  // Um cartão novo no fim: quem está perto dele o vê inteiro. O mais alto que a tela para no começo dele.
  const [cartaoAoAbrir] = useState(cartao);
  const irAoCartao = useEffectEvent(() => {
    if (cartao && perto) irDepois(`cartao-${cartao}`);
  });
  const mudouOCartao = useRef(cartaoAoAbrir);
  useEffect(() => {
    if (mudouOCartao.current === cartao) return;
    mudouOCartao.current = cartao;
    irAoCartao();
  }, [cartao]);

  function mandar(envio: Envio): boolean {
    enviar(a.ref, envio);
    setMandou(true);
    setAbertura((x) => x && { ...x, novas: null });
    setPorVer(false);
    // Com o cartão da espera embaixo, a que acabou de sair fica acima dele: a conversa vai até ela.
    if (cartao) {
      const minha = useSuporte.getState().atendimentos[a.ref]?.saindo.at(-1);
      if (minha) irDepois(minha.chave);
    }
    return true;
  }

  // ------------------------------------------------------------------ as medidas

  const margem = duas ? 32 : largura >= LARGURA_DO_TABLET ? 24 : 12;
  const maxima = Math.min(460, Math.round((largura - margem * 2) * 0.815));
  const pe = noPeDaTela(margens.bottom, duas ? 18 : esp.xs);
  const base = ALTURA_DO_CAMPO + (duas ? 2 : 0) + pe;
  const [altura, setAltura] = useState(base);
  const extra = useSharedValue(0);

  // ------------------------------------------------------------------ o que dá para fazer

  function copiar(texto: string, frase: string) {
    void Clipboard.setStringAsync(texto).then(
      () => avisar({ texto: frase }),
      () => avisar({ texto: 'Não deu para copiar agora.', erro: true }),
    );
  }
  async function receberCopia() {
    avisar({ texto: 'Mandando a cópia…' });
    const falha = await mandarCopia(a.ref);
    avisar(falha ? { texto: falha, erro: true } : { texto: 'Mandamos uma cópia para o seu e-mail.' });
  }
  const naFila = e?.situacao === 'fila' && !e.atendente;

  function desenhar(l: LinhaDoFio) {
    switch (l.tipo) {
      case 'comeco':
        return <Comeco e={e} margem={margem} />;
      case 'dia':
        return (
          <View style={[estilos.dia, { marginHorizontal: margem }]}>
            <Text style={estilos.textoDoDia}>{l.rotulo}</Text>
          </View>
        );
      case 'novas':
        return (
          <View style={[estilos.novas, { marginHorizontal: margem }]}>
            <View style={estilos.traco} />
            <Text style={estilos.textoDasNovas}>{novasMensagens(l.quantas)}</Text>
            <View style={estilos.traco} />
          </View>
        );
      case 'aviso':
        return <Avisos textos={l.textos} />;
      case 'mensagem':
        return (
          <View style={{ paddingHorizontal: margem }}>
            <Bolha
              f={l.f}
              primeira={l.primeira}
              ultima={l.ultima}
              maxima={l.f.de === 'eu' ? maxima : maxima - ROSTO_DA_BOLHA - 8}
              recibo={recibo?.chave === l.chave ? recibo : undefined}
              aoAbrirImagem={setImagem}
              aoCopiar={(texto) => copiar(texto, 'Copiado')}
              aoTentar={() => tentarDeNovo(a.ref)}
              aoApagar={() => descartar(a.ref, l.f.saindo?.chave ?? l.chave)}
            />
          </View>
        );
      case 'cartao':
        return (
          <View style={{ paddingHorizontal: margem }}>
            {l.qual === 'espera' && e ? (
              <Espera estado={e} chegou={chegou} />
            ) : l.qual === 'falta-responder' ? (
              <FaltaResponder a={a} />
            ) : l.qual === 'avaliacao' ? (
              <AvaliacaoDoAtendimento
                a={a}
                podeContinuar={!!e?.reabreAte && !outro}
                aoCrescer={() => irDepois('cartao-avaliacao')}
                aoEscrever={(ponto) => lista.current?.manterAVista(ponto && { chave: 'cartao-avaliacao', ponto })}
              />
            ) : null}
          </View>
        );
    }
  }

  return (
    <View style={estilos.tela}>
      <CabecalhoDoAtendimento
        a={a}
        agora={agora}
        digitando={digitando}
        aoLado={duas}
        aoVoltar={aoVoltar}
        aoAbrirMenu={() => setFolha('menu')}
        aoEncerrar={() => setFolha('encerrar')}
      />
      {a.saindo.some((s) => s.estado === 'esperando') ? (
        <View style={estilos.semRede} accessible role="status">
          <Icone nome="semRede" tamanho={18} cor={cor.texto2} />
          <Text style={estilos.textoSemRede}>Sem internet. O que você escrever sai quando ela voltar.</Text>
        </View>
      ) : null}

      <View style={estilos.corpo}>
        {pronta ? (
          <ListaDaConversa
            ref={lista}
            linhas={linhas}
            desenhar={desenhar}
            cabecalho={<View />}
            rodape={
              digitando && e?.situacao === 'conversa' ? (
                <View style={[estilos.digitando, { paddingHorizontal: margem }]}>
                  <Rosto quem={e.atendente} tamanho={ROSTO_DA_BOLHA} />
                  <Digitando nome={e.atendente?.nome ?? 'A equipe'} />
                </View>
              ) : null
            }
            lugar={abertura?.lugar ?? { vez: 0, chave: null, onde: 'meio' }}
            pararEm={porVer ? 'novas' : (recente?.chave ?? null)}
            fim={ultimaFala?.chave}
            minha={a.saindo.length > 0}
            temAntes={false}
            temDepois={false}
            aoPedirAntes={() => undefined}
            aoPedirDepois={() => undefined}
            aoVer={aoVer}
            aoMudarPerto={setPerto}
            base={base + 10}
            extra={extra}
            altura={altura + 10}
            pe={pe}
          />
        ) : a.falha ? (
          <View style={estilos.nada}>
            <Falha mensagem={a.falha} aoTentar={() => tentarAbrir(a.ref)} />
          </View>
        ) : (
          <Abrindo margem={margem} />
        )}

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
                {perto ? null : <Descer novas={porLer} aoTocar={() => lista.current?.irAoFim()} />}
              </>
            )}
          </View>
          <View
            onLayout={(ev) => {
              const h = Math.round(ev.nativeEvent.layout.height);
              setAltura(h);
              extra.set(Math.max(0, h - base));
            }}
          >
            {!pronta ? null : escreve ? (
              <Compositor
                // O catálogo pode chegar depois da conversa: aí o campo recomeça, com a aula na frente do que ele já tinha.
                key={aula ? 'com-aula' : 'campo'}
                rotulo={`Escreva para ${e?.atendente?.nome ?? 'o Suporte'}`}
                inicial={() => {
                  const rascunho = rascunhoDoSuporte(a);
                  return aula && !mandou ? comAAula(aula, rascunho, titulos) : rascunho;
                }}
                pe={pe}
                largo={duas}
                aoEscrever={(texto) => {
                  guardarNoSuporte(a, texto);
                  if (texto.trim()) escrevendoAoSuporte(a.ref);
                }}
                aoMandar={mandar}
              />
            ) : e && !teclado ? (
              <PeDoEncerrado a={a} e={e} outro={outro} ligado={ligado} pe={pe} largo={duas} aoNovo={aoNovo} />
            ) : null}
          </View>
        </KeyboardStickyView>
      </View>

      <Folha
        aberta={folha === 'menu'}
        titulo={e ? `Atendimento ${e.protocolo}` : 'Suporte'}
        aoFechar={() => setFolha((f) => (f === 'menu' ? null : f))}
        itens={[
          {
            chave: 'protocolo',
            rotulo: 'Copiar o protocolo',
            icone: 'copiar',
            aoTocar: () => copiar(e?.protocolo ?? '', `Protocolo ${e?.protocolo} copiado.`),
          },
          ...(a.mensagens.length
            ? [
                {
                  chave: 'copia',
                  rotulo: 'Receber uma cópia por e-mail',
                  icone: 'envelope' as const,
                  aoTocar: () => void receberCopia(),
                },
              ]
            : []),
          ...(duas
            ? []
            : [
                {
                  chave: 'meus',
                  rotulo: 'Meus atendimentos',
                  icone: 'extrato' as const,
                  aoTocar: () => router.push('/suporte/atendimentos'),
                },
              ]),
          {
            chave: 'sobre',
            rotulo: 'Como funciona o Suporte',
            icone: 'info',
            aoTocar: () => setFolha('sobre'),
          },
          ...(estaAberto(e)
            ? [
                {
                  chave: 'encerrar',
                  rotulo: naFila ? 'Sair da fila' : 'Encerrar o atendimento',
                  icone: 'sair' as const,
                  perigo: true,
                  aoTocar: () => setFolha('encerrar'),
                },
              ]
            : []),
        ]}
      />
      <FolhaDeEncerrar
        a={a}
        aberta={folha === 'encerrar'}
        aoFechar={() => setFolha((f) => (f === 'encerrar' ? null : f))}
      />
      <SobreOSuporte aberta={folha === 'sobre'} aoFechar={() => setFolha((f) => (f === 'sobre' ? null : f))} />
      <ImagemGrande imagem={imagem} aoFechar={() => setImagem(null)} />
    </View>
  );
}

/** O número do atendimento, o assunto e o que foi junto: a pessoa vê o mesmo que a equipe. */
function Comeco({ e, margem }: { e: Estado | null; margem: number }) {
  if (!e) return <View style={{ height: esp.md }} />;
  const c = e.contexto;
  const foi = [
    c?.onde ? c.onde + (c.segundos ? `, em ${formatarTempo(c.segundos)}` : '') : null,
    c?.aparelho,
    c?.versao ? `app ${c.versao}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[estilos.comeco, { paddingHorizontal: margem + 12 }]} accessible>
      <Text style={estilos.protocolo}>
        Atendimento <Text style={estilos.numeroDoProtocolo}>{e.protocolo}</Text>
      </Text>
      {e.assunto ? <Text style={estilos.assunto}>{e.assunto}</Text> : null}
      {foi ? <Text style={estilos.foiJunto}>Foi junto: {foi}</Text> : null}
    </View>
  );
}

/** Embaixo de um atendimento que terminou: o caminho para continuar a mesma conversa, enquanto dá, ou para abrir outra. */
function PeDoEncerrado({
  a,
  e,
  outro,
  ligado,
  pe,
  largo,
  aoNovo,
}: {
  a: Atendimento;
  e: Estado;
  /** O número de outro atendimento aberto: um por vez. */
  outro: number | null;
  ligado: boolean;
  pe: number;
  largo: boolean;
  aoNovo: () => void;
}) {
  const [falha, setFalha] = useState<string | null>(null);
  const v = e.avaliacao;
  // Bem atendida, a pessoa não precisa de um botão que chama: o caminho fica ali, discreto.
  const precisa = !v?.pode || faltou(v.nota, v.resolveu) || (e.fim === 'inatividade' && v.nota === null);
  const [frase, rotulo] = outro
    ? ['Você já tem um atendimento aberto.', 'Ir para o atendimento aberto']
    : e.reabreAte
      ? [`Dá para continuar a mesma conversa ${ateODia(e.reabreAte)}.`, 'Continuar a conversa']
      : ['Se precisar de novo, a equipe vê o que já conversamos.', 'Novo atendimento'];

  async function ir() {
    tocar();
    setFalha(null);
    if (outro) abrirAtendimento(outro);
    else if (e.reabreAte) setFalha(await reabrir(a.ref));
    else aoNovo();
  }

  return (
    <View style={[estilos.pe, largo && { paddingHorizontal: 32 }, { paddingBottom: Math.max(pe, esp.sm) }]}>
      {falha ? (
        <Text style={estilos.falha} role="alert">
          {falha}
        </Text>
      ) : null}
      <Text style={estilos.fraseDoPe}>{frase}</Text>
      {outro || e.reabreAte || ligado ? (
        <Botao
          rotulo={rotulo}
          tipo={outro || (e.reabreAte && precisa) ? 'primario' : 'secundario'}
          carregando={a.fazendo === 'reabrir'}
          aoTocar={() => void ir()}
          style={estilos.botaoDoPe}
          cheio
        />
      ) : null}
    </View>
  );
}

function Descer({ novas, aoTocar }: { novas: number; aoTocar: () => void }) {
  return (
    <Botao
      rotulo={novas ? novasMensagens(novas) : ''}
      nome={novas ? `${novasMensagens(novas)}. Ir para o fim` : 'Ir para o fim da conversa'}
      icone="descer"
      tipo={novas ? 'destaque' : 'secundario'}
      aoTocar={aoTocar}
      style={novas ? estilos.comNovas : estilos.descer}
    />
  );
}

/** O formato da conversa enquanto ela chega. */
function Abrindo({ margem }: { margem: number }) {
  return (
    <View style={{ paddingHorizontal: margem, paddingTop: 48, gap: 14 }} accessibilityLabel="Abrindo o atendimento">
      <Esqueleto style={{ alignSelf: 'center', width: 180, height: 16, borderRadius: 8 }} />
      <Esqueleto style={{ alignSelf: 'flex-end', width: '58%', height: 62, borderRadius: 18 }} />
      <Esqueleto style={{ width: '66%', height: 84, borderRadius: 18 }} />
      <Esqueleto style={{ alignSelf: 'flex-end', width: '40%', height: 40, borderRadius: 18 }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  corpo: { flex: 1 },
  nada: { flex: 1, justifyContent: 'center' },
  semRede: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: cor.camada2,
  },
  textoSemRede: { flexShrink: 1, fontFamily: fonte.textoMedio, fontSize: 13.5, lineHeight: 19, color: cor.texto2 },
  comeco: { alignItems: 'center', gap: 2, paddingTop: 20, paddingBottom: 6 },
  protocolo: { textAlign: 'center', fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  numeroDoProtocolo: { fontFamily: fonte.textoForte, fontVariant: ['tabular-nums'], color: cor.texto },
  assunto: { textAlign: 'center', fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 21, color: cor.texto },
  foiJunto: { textAlign: 'center', fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  dia: {
    alignSelf: 'center',
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: cor.camada,
  },
  textoDoDia: { fontFamily: fonte.textoForte, fontSize: 12, lineHeight: 18, color: cor.texto3 },
  novas: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  traco: { flex: 1, height: 1, backgroundColor: 'rgba(63, 208, 201, 0.35)' },
  textoDasNovas: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.destaque },
  digitando: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  embaixo: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  flutua: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  comNovas: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24 },
  descer: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 48,
    height: 48,
    paddingHorizontal: 0,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada3,
  },
  pe: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(237, 242, 239, 0.14)',
    backgroundColor: cor.camada,
  },
  fraseDoPe: { textAlign: 'center', fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  botaoDoPe: { alignSelf: 'center', width: '100%', maxWidth: 480 },
  falha: { textAlign: 'center', fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
});
