import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { NotificationResponse } from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';

import { api, SITE } from '@/api/cliente';
import { useContagemDeAvisos } from '@/api/consultas';
import {
  conferirPush,
  convitePossivel,
  dispensarConvite,
  entrouNoPush,
  fecharConvite,
  ligarPush,
  notificacoes,
  saiuDoPush,
  usePush,
} from '@/api/push';
import { useSessao } from '@/api/sessao';
import type { ContagemDeAvisos } from '@/api/tipos';
import { rotaDoLink } from '@/dominio/links';
import { caminhoDaRota, CONVITES, dadosDaNotificacao, type MotivoDoConvite } from '@/dominio/push';

import { BotaoDeIcone, Botao, Texto, tocar } from './base';
import { Folha } from './folha';
import { Icone } from './icones';
import { cor, esp, fonte, raio } from './tema';

// ------------------------------------------------------------------ a notificação que chega e a que é tocada

/** Onde a pessoa está ("/post/12"): a notificação da conversa que ela está lendo não aparece por cima. */
let telaAtual = '/';

const naTelaDela = (url: string | null) => caminhoDaRota(rotaDoLink(url)) === telaAtual && !!url;

// Com o app aberto: um aviso discreto, sem som; nada na conversa aberta, e só na lista durante uma aula.
notificacoes?.setNotificationHandler({
  handleNotification: (n) => {
    const { url } = dadosDaNotificacao(n.request.content.data);
    const aqui = naTelaDela(url);
    return Promise.resolve({
      shouldShowBanner: !aqui && !telaAtual.startsWith('/assistir/'),
      shouldShowList: !aqui,
      shouldPlaySound: false,
      shouldSetBadge: true,
    });
  },
});

/** O que mudou com o aviso: o sino, a lista e, se for de uma conversa, a conversa. */
function atualizarCom(consultas: QueryClient, url: string | null) {
  void consultas.invalidateQueries({ queryKey: ['avisos', 'contagem'] });
  void consultas.invalidateQueries({ queryKey: ['avisos', 'lista'] });
  const post = /^\/post\/(.+)$/.exec(caminhoDaRota(rotaDoLink(url)) ?? '')?.[1];
  if (post) void consultas.invalidateQueries({ queryKey: ['comunidade', 'post', post] });
}

/** Os toques já abertos: o de quem abriu o app chega pelo "último toque" e, às vezes, também pelo ouvinte. */
const abertos = new Set<string>();

function abrirNotificacao(consultas: QueryClient, resposta: NotificationResponse) {
  const { identifier, content } = resposta.notification.request;
  const chave = `${identifier}:${resposta.notification.date}`;
  notificacoes?.clearLastNotificationResponse();
  if (abertos.has(chave)) return;
  abertos.add(chave);
  const { url, aviso } = dadosDaNotificacao(content.data);
  if (aviso) {
    void api<ContagemDeAvisos>(`/api/portal/avisos/${aviso}/lido`, { metodo: 'POST', corpo: { lido: true } })
      .then((c) => consultas.setQueryData(['avisos', 'contagem'], c))
      .catch(() => undefined)
      .finally(() => atualizarCom(consultas, url));
  } else {
    atualizarCom(consultas, url);
  }
  const rota = rotaDoLink(url);
  if (rota && !naTelaDela(url)) router.push(rota);
  else if (!rota && url) void WebBrowser.openBrowserAsync(SITE + url);
}

/**
 * O push enquanto o app está aberto, sem nada na tela: registra o aparelho de quem entrou, abre a tela certa quando a
 * pessoa toca numa notificação (também a que abriu o app) e mantém o número do ícone igual ao do sino.
 */
export function OuvinteDoPush() {
  const { situacao, pessoa } = useSessao();
  const consultas = useQueryClient();
  const tela = usePathname();
  const dentro = situacao === 'dentro';
  const email = dentro ? pessoa?.email : undefined;

  useEffect(() => {
    telaAtual = tela;
  }, [tela]);

  useEffect(() => {
    if (email) void entrouNoPush(email);
    else if (situacao === 'fora') void saiuDoPush();
  }, [situacao, email]);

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
        atualizarCom(consultas, dadosDaNotificacao(recebida.request.content.data).url),
      ),
      n.addNotificationResponseReceivedListener((resposta) => abrirNotificacao(consultas, resposta)),
    ];
    const queAbriu = n.getLastNotificationResponse();
    if (queAbriu) abrirNotificacao(consultas, queAbriu);
    return () => assinaturas.forEach((a) => a.remove());
  }, [dentro, consultas]);

  return dentro && notificacoes ? <NumeroNoIcone /> : null;
}

/** O número no ícone do app (iPhone) é o do sino; com tudo visto, a bandeja do celular também fica limpa. */
function NumeroNoIcone() {
  const novos = useContagemDeAvisos().data?.novos;
  useEffect(() => {
    if (novos === undefined || !notificacoes) return;
    if (Platform.OS === 'ios') void notificacoes.setBadgeCountAsync(novos).catch(() => undefined);
    if (!novos) void notificacoes.dismissAllNotificationsAsync().catch(() => undefined);
  }, [novos]);
  return null;
}

// ------------------------------------------------------------------ o convite

const SEM_BARULHO = 'Das 21h às 8h o celular não toca, e você escolhe os assuntos.';

/** O convite que sobe de baixo no momento em que o aviso faz sentido (convidarParaOPush). */
export function ConviteDoPush() {
  const convite = usePush((e) => e.convite);
  const ocupado = usePush((e) => e.ocupado);
  const erro = usePush((e) => e.erro);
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
    <Folha aberta={!!convite} titulo={titulo} aoFechar={dispensarConvite}>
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
          <Botao rotulo="Ativar avisos" icone="sino" carregando={ocupado} aoTocar={() => void ativar()} cheio />
          <Botao rotulo="Agora não" tipo="fantasma" desligado={ocupado} aoTocar={dispensarConvite} cheio />
        </View>
      </View>
    </Folha>
  );
}

/** O mesmo convite, em cartão, dentro de uma tela (os Avisos, o pedido feito). Some quando não cabe convidar. */
export function CartaoDoPush({ motivo }: { motivo: MotivoDoConvite }) {
  const [agora] = useState(Date.now);
  const possivel = usePush((e) => convitePossivel(e, agora));
  const ocupado = usePush((e) => e.ocupado);
  const erro = usePush((e) => e.erro);
  const [ligou, setLigou] = useState(false);
  const { titulo, texto } = CONVITES[motivo];

  if (ligou)
    return (
      <View style={[estilos.cartao, estilos.linha]} accessibilityLiveRegion="polite">
        <Icone nome="check" tamanho={20} cor={cor.sucesso} />
        <Texto style={{ flex: 1, color: cor.texto }}>Avisos ativados neste celular.</Texto>
      </View>
    );
  if (!possivel && !erro) return null;
  return (
    <View style={estilos.cartao}>
      <View style={estilos.topo}>
        <View style={estilos.selo}>
          <Icone nome="sino" tamanho={22} cor={cor.destaque} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto variante="corpoForte">{titulo}</Texto>
          <Texto variante="legenda">{texto}</Texto>
        </View>
        <BotaoDeIcone
          icone="fechar"
          rotulo="Agora não"
          tamanho={18}
          aoTocar={dispensarConvite}
          style={estilos.fechar}
        />
      </View>
      {erro ? (
        <Text style={estilos.erro} role="alert">
          {erro}
        </Text>
      ) : null}
      <Botao
        rotulo="Ativar avisos"
        tipo="secundario"
        carregando={ocupado}
        aoTocar={() => void ligarPush().then(setLigou)}
        cheio
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  convite: { gap: esp.sm, paddingHorizontal: esp.md, paddingTop: esp.xxs },
  linha: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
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
