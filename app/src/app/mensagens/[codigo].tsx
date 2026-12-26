import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroDaApi } from '@/api/cliente';
import { buscarMudancas, estaAtras, lerConversa, puxarAte, useConversa, useInicioDasMensagens } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { ehDeAntes, mensagemPedida } from '@/dominio/mensagens';
import { Falha } from '@/ui/base';
import { BarraDasMensagens } from '@/ui/mensagens/barra';
import { CabecalhoDaConversa } from '@/ui/mensagens/cabecalho-da-conversa';
import { ConversaAberta } from '@/ui/mensagens/conversa';
import { useDuasColunas } from '@/ui/mensagens/larga';
import { PedidoAEscrever, PedidoRecebido } from '@/ui/mensagens/pedido';
import { PrimeiraVez } from '@/ui/mensagens/primeira-vez';
import { cor } from '@/ui/tema';

type DaRota = { codigo: string; combinado?: string; mensagem?: string; tema?: string; post?: string };

/** A conversa com um líder: aberta, um pedido que eu vou escrever ou um pedido que chegou. */
export default function TelaDaConversa() {
  const rota = useLocalSearchParams<DaRota>();
  return rota.codigo ? <ComAlguem key={rota.codigo} {...rota} /> : null;
}

/** Quanto esperar o que falta de uma conversa antes de abrir com o que há. */
const ESPERA = 1_500;

function ComAlguem({ codigo, combinado, mensagem, tema, post }: DaRota) {
  const consultas = useQueryClient();
  const duas = useDuasColunas();
  const { data: c, isError, error, refetch } = useConversa(codigo);
  const item = useInicioDasMensagens(false).data?.conversas.find((i) => i.codigo === codigo);
  // O aparelho guarda o fim das conversas já abertas. Se chegou algo depois, a diferença vem primeiro: a tela abre na
  // primeira mensagem não lida, e não num lugar que muda em seguida. A mensagem antiga que a busca ou um aviso pediu também
  // vem antes: a conversa já abre nela, sem passar pelo fim.
  const [esperando, setEsperando] = useState(() => {
    const guardada = lerConversa(consultas, codigo);
    if (!guardada) return !!(mensagem || combinado);
    return estaAtras(consultas, codigo) || ehDeAntes(guardada, mensagemPedida(guardada, mensagem, combinado));
  });
  const trazerOQueFalta = useEffectEvent(async () => {
    if (estaAtras(consultas, codigo)) await buscarMudancas(consultas, codigo);
    const guardada = lerConversa(consultas, codigo);
    const pedida = guardada && mensagemPedida(guardada, mensagem, combinado);
    if (pedida) await puxarAte(consultas, codigo, pedida);
  });
  const chegou = !!c;
  useEffect(() => {
    if (!esperando || !chegou) return;
    let valendo = true;
    const seguir = () => valendo && setEsperando(false);
    const relogio = setTimeout(seguir, ESPERA);
    trazerOQueFalta()
      .catch(() => undefined)
      .finally(seguir);
    return () => {
      valendo = false;
      clearTimeout(relogio);
    };
  }, [esperando, chegou]);

  // Com as mensagens já à vista, a tela continua sendo a da conversa: limpar ou apagar o próprio pedido não a troca pelo
  // formulário de um pedido novo no meio do caminho.
  const [comMensagens, setComMensagens] = useState(false);
  if (c?.mensagens.length && !comMensagens) setComMensagens(true);

  // A conversa que estava no aparelho não existe mais no servidor: abrir a cópia só mostraria o que já saiu.
  const sumiu = isError && error instanceof ErroDaApi && error.status === 404;
  if (c && !esperando && !sumiu) {
    // Só o nome chega antes de a pessoa escolher entre ativar e deixar para depois.
    if (c.impedimento === 'ativar' && !c.mensagens.length) return <PrimeiraVez para={c} />;
    if (c.situacao === 'nova' && !comMensagens) return <PedidoAEscrever conversa={c} tema={tema} post={post} />;
    if (c.situacao === 'pedido-recebido') return <PedidoRecebido conversa={c} />;
    return <ConversaAberta conversa={c} combinado={combinado} mensagem={mensagem} tema={tema} post={post} />;
  }

  return (
    <View style={estilos.tela}>
      {sumiu && !item ? (
        // Não há conversa nem com quem: ao lado da lista, a frase basta.
        duas ? null : (
          <BarraDasMensagens titulo="Mensagens" />
        )
      ) : (
        <CabecalhoDaConversa
          pessoa={item?.pessoa ?? null}
          nome={item?.nome ?? ''}
          detalhe={item?.pessoa?.linha ?? null}
          abrindo={!item}
          aoLado={duas}
        />
      )}
      {isError && (!c || sumiu) ? (
        <Falha
          mensagem={falhaDe(error, 'Não deu para abrir a conversa agora. Confira a internet e tente de novo.')}
          aoTentar={sumiu ? undefined : () => void refetch()}
        />
      ) : (
        <Esboco />
      )}
    </View>
  );
}

const BOLHAS = [
  { minha: false, largura: '58%', altura: 44 },
  { minha: false, largura: '72%', altura: 66 },
  { minha: true, largura: '46%', altura: 44 },
  { minha: false, largura: '64%', altura: 66 },
  { minha: true, largura: '68%', altura: 88 },
  { minha: true, largura: '34%', altura: 44 },
] as const;

/** As bolhas enquanto a conversa chega, encostadas embaixo como as de verdade. */
function Esboco() {
  return (
    <View style={estilos.esboco} accessibilityLabel="Abrindo a conversa">
      {BOLHAS.map((b, i) => (
        <View
          key={i}
          style={[
            estilos.bolha,
            { width: b.largura, height: b.altura, alignSelf: b.minha ? 'flex-end' : 'flex-start' },
            b.minha && { backgroundColor: 'rgba(15, 74, 70, 0.45)' },
          ]}
        />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  esboco: { flex: 1, justifyContent: 'flex-end', gap: 10, paddingHorizontal: 12, paddingBottom: 96 },
  bolha: { maxWidth: 420, borderRadius: 18, backgroundColor: cor.camada },
});
