import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { NotificationResponse } from 'expo-notifications';
import { router, usePathname, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';

import { useAoVivo } from '@/api/ao-vivo';
import { api, enderecoDaPagina } from '@/api/cliente';
import { useContagemDeAvisos } from '@/api/consultas';
import { porEmDia, relerInicio, useContadorDeMensagens } from '@/api/mensagens';
import {
  conferirPush,
  convitePossivel,
  dispensarAvisosDasMensagens,
  dispensarAvisosDoSino,
  dispensarAvisosDoSuporte,
  dispensarConvite,
  entrouNoPush,
  fecharConvite,
  ligarPush,
  notificacoes,
  saiuDoPush,
  usePush,
} from '@/api/push';
import { useSessao } from '@/api/sessao';
import { atualDe, atualizarOSuporte, doNumero, novasDoSuporte, useSuporte } from '@/api/suporte';
import { rotaDoLink } from '@/dominio/links';
import { usaMensagens } from '@/dominio/mensagens';
import { mentorDe } from '@/dominio/perguntas';
import {
  botoesDoConvite,
  caminhoDaRota,
  CONVITES,
  dadosDaNotificacao,
  doAtendimento,
  ehDeConversa,
  type MotivoDoConvite,
} from '@/dominio/push';

import { BotaoDeIcone, Botao, Texto, tocar } from './base';
import { Folha } from './folha';
import { Icone } from './icones';
import { abrirConversa, listaNaTela } from './mensagens/abrir';
import { abrirAtendimento } from './suporte/abrir';
import { cor, esp, fonte, raio } from './tema';

// ------------------------------------------------------------------ a notificação que chega e a que é tocada

/** Onde a pessoa está ("/post/12"): a notificação da conversa que ela está lendo não aparece por cima. */
let telaAtual = '/';

const naTelaDela = (url: string | null) => caminhoDaRota(rotaDoLink(url)) === telaAtual && !!url;

/** O atendimento está aberto na frente da pessoa (o endereço dele pode ser só "/suporte"). */
function atendimentoNaTela(id: number): boolean {
  const s = useSuporte.getState();
  return !!s.naTela && doNumero(s, id)?.ref === s.naTela;
}

// Com o app aberto: um aviso discreto, sem som; nada na conversa aberta, e só na lista durante uma aula. O do Suporte aparece e
// toca em qualquer outra tela, também na aula: a pessoa está esperando por ele, e tem alguém do outro lado.
notificacoes?.setNotificationHandler({
  handleNotification: ({ request: r }) => {
    const { url } = dadosDaNotificacao(r.content.data);
    const daConversa = ehDeConversa(r.identifier, r.content.data);
    const atendimento = doAtendimento(r.identifier, r.content.data);
    const doSuporte = atendimento !== null;
    const aqui = doSuporte ? atendimentoNaTela(atendimento) : naTelaDela(url) || (daConversa && listaNaTela());
    const mostrar = !aqui && (doSuporte || !telaAtual.startsWith('/assistir/'));
    return Promise.resolve({
      shouldShowBanner: mostrar,
      shouldShowList: !aqui,
      // O Android só põe por cima da tela o que tem som: uma mensagem aparece; os outros avisos vão quietos para a bandeja.
      shouldPlaySound: mostrar && (doSuporte || (Platform.OS === 'android' && daConversa)),
      shouldSetBadge: true,
    });
  },
});

/** O que mudou com o aviso: o sino, a lista e, se for de uma conversa, de um atendimento ou de uma pergunta, ela. */
function atualizarCom(consultas: QueryClient, { url, conversa }: ReturnType<typeof dadosDaNotificacao>) {
  if (/^\/portal-lider\/suporte(\/|$)/.test(url ?? '')) {
    atualizarOSuporte();
    return;
  }
  if (conversa) {
    // Com a linha aberta, a mensagem já chegou por ela.
    if (!useAoVivo.getState().ligado) porEmDia(consultas);
    return;
  }
  void consultas.invalidateQueries({ queryKey: ['avisos', 'contagem'] });
  void consultas.invalidateQueries({ queryKey: ['avisos', 'lista'] });
  const caminho = caminhoDaRota(rotaDoLink(url)) ?? '';
  if (caminho.startsWith('/mensagens')) void relerInicio(consultas);
  const post = /^\/post\/(.+)$/.exec(caminho)?.[1];
  if (post) void consultas.invalidateQueries({ queryKey: ['comunidade', 'post', post] });
  if (caminho === '/mentor') void consultas.invalidateQueries({ queryKey: ['mentor'] });
  if (caminho === '/minhas-perguntas' || caminho.startsWith('/perguntas/'))
    void consultas.invalidateQueries({ queryKey: ['perguntas'] });
}

/** Os toques já abertos: o de quem abriu o app chega pelo "último toque" e, às vezes, também pelo ouvinte. */
const abertos = new Set<string>();

/** As telas que põem no alto a pergunta que o aviso pede. */
const COM_PEDIDO = /^\/(mentor|minhas-perguntas|perguntas\/)/;

/** Abre a tela do aviso. Se a pessoa já está nela, só quando o aviso pede algo lá dentro. */
function irPara(rota: Href, jaEsta: boolean) {
  if (typeof rota === 'object' && rota.pathname === '/mensagens/[codigo]') {
    const { codigo, ...pedido } = rota.params as { codigo: string };
    abrirConversa(codigo, pedido, true);
  } else if (!jaEsta) router.push(rota);
  else if (COM_PEDIDO.test(caminhoDaRota(rota) ?? '')) router.replace(rota);
}

function abrirNotificacao(consultas: QueryClient, resposta: NotificationResponse) {
  const { identifier, content } = resposta.notification.request;
  const chave = `${identifier}:${resposta.notification.date}`;
  notificacoes?.clearLastNotificationResponse();
  if (abertos.has(chave)) return;
  abertos.add(chave);
  const dados = dadosDaNotificacao(content.data);
  const { url, aviso } = dados;
  if (aviso) {
    void api(`/api/portal/avisos/${aviso}/lido`, { metodo: 'POST', corpo: { lido: true } })
      .catch(() => undefined)
      .finally(() => atualizarCom(consultas, dados));
  } else {
    atualizarCom(consultas, dados);
  }
  // Direto na conversa com a equipe, de onde a pessoa estiver.
  const atendimento = doAtendimento(identifier, content.data);
  if (atendimento !== null) {
    abrirAtendimento(atendimento);
    return;
  }
  const rota = rotaDoLink(url);
  if (rota) irPara(rota, naTelaDela(url));
  else if (url) void WebBrowser.openBrowserAsync(enderecoDaPagina(url));
}

/**
 * O push enquanto o app está aberto, sem nada na tela: registra o aparelho de quem entrou, abre a tela certa quando a
 * pessoa toca numa notificação (também a que abriu o app) e mantém o número do ícone igual ao do sino e das mensagens.
 */
export function OuvinteDoPush() {
  const { situacao, pessoa } = useSessao();
  const consultas = useQueryClient();
  const tela = usePathname();
  const dentro = situacao === 'dentro';
  const email = dentro ? pessoa?.email : undefined;
  const mentor = !!mentorDe(pessoa);
  const mensagens = usaMensagens(pessoa);

  useEffect(() => {
    telaAtual = tela;
  }, [tela]);

  useEffect(() => {
    if (email) void entrouNoPush(email, { mentor, mensagens });
    else if (situacao === 'fora') void saiuDoPush();
  }, [situacao, email, mentor, mensagens]);

  // Voltou ao app: a permissão pode ter mudado nos ajustes do sistema.
  useEffect(() => {
    if (!notificacoes || !email) return;
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void conferirPush();
    });
    return () => assinatura.remove();
  }, [email]);

  useEffect(() => {
    const n = notificacoes;
    if (!n || !dentro) return;
    let ultimo: unknown;
    const assinaturas = [
      // O sistema trocou o endereço. Pedir o endereço também cai aqui: só o que mudou vai adiante.
      n.addPushTokenListener((token) => {
        if (token.data === ultimo) return;
        ultimo = token.data;
        void conferirPush(false, token);
      }),
      n.addNotificationReceivedListener((recebida) =>
        atualizarCom(consultas, dadosDaNotificacao(recebida.request.content.data)),
      ),
      n.addNotificationResponseReceivedListener((resposta) => abrirNotificacao(consultas, resposta)),
    ];
    const queAbriu = n.getLastNotificationResponse();
    if (queAbriu) abrirNotificacao(consultas, queAbriu);
    return () => assinaturas.forEach((a) => a.remove());
  }, [dentro, consultas]);

  return dentro && notificacoes ? <NumeroNoIcone mensagens={mensagens} /> : null;
}

/**
 * O número no ícone do app (iPhone) é o do sino mais o das mensagens e o do Suporte. Com um deles visto, a bandeja do celular
 * perde os avisos dele e guarda os dos outros.
 */
function NumeroNoIcone({ mensagens: usa }: { mensagens: boolean }) {
  const novos = useContagemDeAvisos().data?.novos;
  const lidas = useContadorDeMensagens(usa).data?.total;
  const mensagens = usa ? lidas : 0;
  const suporte = useSuporte((s) => (s.emDia ? novasDoSuporte(s) : undefined));
  const semSuporte = useSuporte((s) => s.emDia && !atualDe(s));
  const total =
    novos === undefined || mensagens === undefined || suporte === undefined ? undefined : novos + mensagens + suporte;
  useEffect(() => {
    if (total !== undefined && Platform.OS === 'ios')
      void notificacoes?.setBadgeCountAsync(total).catch(() => undefined);
  }, [total]);
  useEffect(() => {
    if (novos === 0) void dispensarAvisosDoSino();
  }, [novos]);
  useEffect(() => {
    if (mensagens === 0) void dispensarAvisosDasMensagens();
  }, [mensagens]);
  useEffect(() => {
    if (semSuporte) void dispensarAvisosDoSuporte(null);
  }, [semSuporte]);
  return null;
}

// ------------------------------------------------------------------ o convite

const SEM_BARULHO = 'Das 21h às 8h o celular não toca, e você escolhe os assuntos.';

/** O que o convite mostra agora (no iPhone, antes da pergunta do sistema, um botão só). */
function useBotoesDoConvite() {
  const semResposta = usePush((e) => e.permissao === 'perguntar');
  const erro = usePush((e) => e.erro);
  const { soContinuar, daParaFechar } = botoesDoConvite(Platform.OS === 'ios', semResposta, !!erro);
  return { erro, soContinuar, daParaFechar, ativar: soContinuar ? 'Continuar' : 'Ativar avisos' };
}

/** O convite que sobe de baixo no momento em que o aviso faz sentido (convidarParaOPush). */
export function ConviteDoPush() {
  const convite = usePush((e) => e.convite);
  const ocupado = usePush((e) => e.ocupado);
  const { erro, soContinuar, daParaFechar, ativar: rotulo } = useBotoesDoConvite();
  // Enquanto a folha desce, o texto de antes continua nela.
  const [motivo, setMotivo] = useState<MotivoDoConvite>('avisos');
  if (convite && convite !== motivo) setMotivo(convite);
  const { titulo, texto } = CONVITES[motivo];

  async function ativar() {
    // Negada na pergunta do sistema, o convite sai sozinho. Um erro fica à vista, com o botão para repetir.
    if (!(await ligarPush())) return;
    tocar(true);
    fecharConvite();
  }

  return (
    <Folha aberta={!!convite} titulo={titulo} daParaFechar={daParaFechar} aoFechar={dispensarConvite}>
      <View style={estilos.convite}>
        <Texto>{texto}</Texto>
        <View style={estilos.linha}>
          <Icone nome="relogio" tamanho={18} cor={cor.texto3} />
          <Texto variante="legenda" style={{ flex: 1 }}>
            {SEM_BARULHO}
          </Texto>
        </View>
        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        <View style={{ gap: esp.xs, marginTop: esp.xs }}>
          <Botao rotulo={rotulo} icone="sino" carregando={ocupado} aoTocar={() => void ativar()} cheio />
          {soContinuar ? null : (
            <Botao rotulo="Agora não" tipo="fantasma" desligado={ocupado} aoTocar={dispensarConvite} cheio />
          )}
        </View>
      </View>
    </Folha>
  );
}

/** O mesmo convite, em cartão, dentro de uma tela (os Avisos, o pedido feito). Some quando não cabe convidar. */
export function CartaoDoPush({ motivo, fundo = cor.camada }: { motivo: MotivoDoConvite; fundo?: string }) {
  const [agora] = useState(Date.now);
  const possivel = usePush((e) => convitePossivel(e, agora));
  const { erro, soContinuar, ativar: rotulo } = useBotoesDoConvite();
  const [ativando, setAtivando] = useState(false);
  const [ligou, setLigou] = useState(false);
  const { titulo, texto } = CONVITES[motivo];

  async function ativar() {
    setAtivando(true);
    setLigou(await ligarPush());
    setAtivando(false);
  }

  if (ligou)
    return (
      <View style={[estilos.cartao, estilos.linha, { backgroundColor: fundo }]} accessibilityLiveRegion="polite">
        <Icone nome="check" tamanho={20} cor={cor.sucesso} />
        <Texto style={{ flex: 1, color: cor.texto }}>Avisos ativados neste celular.</Texto>
      </View>
    );
  // Entre a resposta ao sistema e o registro no servidor, o cartão fica no lugar.
  if (!possivel && !erro && !ativando) return null;
  return (
    <View style={[estilos.cartao, { backgroundColor: fundo }]}>
      <View style={estilos.topo}>
        <View style={estilos.selo}>
          <Icone nome="sino" tamanho={22} cor={cor.destaque} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto variante="corpoForte">{titulo}</Texto>
          <Texto variante="legenda">{texto}</Texto>
        </View>
        {soContinuar ? null : (
          <BotaoDeIcone
            icone="fechar"
            rotulo="Agora não"
            tamanho={18}
            aoTocar={dispensarConvite}
            style={estilos.fechar}
          />
        )}
      </View>
      {erro ? (
        <Text style={estilos.erro} role="alert">
          {erro}
        </Text>
      ) : null}
      <Botao rotulo={rotulo} tipo="secundario" carregando={ativando} aoTocar={() => void ativar()} cheio />
    </View>
  );
}

const estilos = StyleSheet.create({
  convite: { gap: esp.sm, paddingHorizontal: esp.md, paddingTop: esp.xxs },
  linha: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  selo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada3,
  },
  fechar: { marginTop: -esp.sm, marginRight: -esp.sm },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
});
