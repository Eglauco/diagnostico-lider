import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { mandarJa, useConversa, usePerguntaParaComecar } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { primeiroNomeDe } from '@/dominio/comunidade';
import {
  corpoDoTrecho,
  LIMITE_DA_PERGUNTA_DOS_OLHARES,
  LIMITE_DA_RESPOSTA_DOS_OLHARES,
  type Trecho,
} from '@/dominio/mensagens';
import { tocar } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { useChaveDoEnvio } from '@/ui/mensagens/chave-do-envio';
import { AreaDeTexto, Formulario, QuemVe } from '@/ui/mensagens/formulario';
import { AulaEscolhida } from '@/ui/mensagens/linha-da-aula';
import { voltarParaAsMensagens } from '@/ui/mensagens/na-frente';
import { aulaEscolhida } from '@/ui/mensagens/passar';
import { usePorTerminar } from '@/ui/mensagens/por-terminar';
import { AsVistasHaPouco, Secao, useVistasHaPouco } from '@/ui/mensagens/vistas-ha-pouco';
import { cor, fonte } from '@/ui/tema';

interface Escrito {
  trecho: Trecho | null;
  /** Nula enquanto a pessoa não mexe: vale a pergunta do conteúdo, e trocar de aula troca a sugestão. */
  pergunta: string | null;
  resposta: string;
}
const NADA: Escrito = { trecho: null, pergunta: null, resposta: '' };

/**
 * Mesma aula, dois olhares: a aula, uma pergunta para os dois e a própria resposta. Quem pergunta responde primeiro: assim
 * as duas abrem na hora em que a outra pessoa escrever a dela.
 */
export default function DoisOlhares() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const consultas = useQueryClient();
  const { data: c } = useConversa(codigo);
  const primeiro = c ? primeiroNomeDe(c.nome) : 'a outra pessoa';
  const { valor: escrito, mudar, esquecer } = usePorTerminar(`olhares:${codigo}`, NADA);
  const { trecho, resposta } = escrito;
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [falta, setFalta] = useState<'pergunta' | 'resposta' | null>(null);
  const envio = useChaveDoEnvio();
  const daPergunta = useRef<ComponentRef<typeof TextInput>>(null);
  const daResposta = useRef<ComponentRef<typeof TextInput>>(null);
  const vistas = useVistasHaPouco(3);
  const { data: sugestao } = usePerguntaParaComecar(trecho?.conteudo);
  const pergunta = escrito.pergunta ?? (sugestao?.pergunta ?? '').slice(0, LIMITE_DA_PERGUNTA_DOS_OLHARES);

  useFocusEffect(
    useCallback(() => {
      const t = aulaEscolhida.pegar();
      if (t) mudar({ trecho: t });
    }, [mudar]),
  );

  const escolher = () => router.push({ pathname: '/mensagens/aula', params: { codigo, para: 'escolher' } });

  async function mandar() {
    if (!trecho) {
      escolher();
      return;
    }
    if (!pergunta.trim()) {
      setFalta('pergunta');
      daPergunta.current?.focus();
      return;
    }
    if (!resposta.trim()) {
      setFalta('resposta');
      daResposta.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    const corpo = {
      tipo: 'olhares' as const,
      texto: pergunta.trim(),
      ...corpoDoTrecho(trecho),
      resposta: resposta.trim(),
    };
    try {
      await mandarJa(consultas, codigo, { chave: envio.chave(corpo), ...corpo });
      esquecer();
      tocar(true);
      voltarParaAsMensagens();
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para mandar agora. O que você escreveu continua aqui: tente de novo.'));
      setEnviando(false);
    }
  }

  return (
    <Formulario
      titulo="Mesma aula, dois olhares"
      botao={{
        rotulo: trecho ? `Mandar para ${primeiro}` : vistas.length ? 'Escolher outra aula' : 'Escolher a aula',
        icone: trecho ? undefined : 'play',
        carregando: enviando,
        desligado: !c,
        aoTocar: () => void mandar(),
      }}
      erro={erro}
    >
      <Text style={estilos.explica}>
        Vocês respondem à mesma pergunta sobre a mesma aula: você agora, {primeiro} quando puder. As duas respostas
        abrem juntas.
      </Text>
      {trecho ? (
        <View style={{ gap: 20, marginTop: 20 }}>
          <AulaEscolhida trecho={trecho} rotulo="Troca a aula" aoTocar={enviando ? undefined : escolher} />
          <AreaDeTexto
            ref={daPergunta}
            rotulo="A pergunta para vocês"
            dica={`O que você quer saber de ${primeiro} sobre este trecho?`}
            valor={pergunta}
            aoMudar={(t) => {
              mudar({ pergunta: t });
              setFalta(null);
            }}
            limite={LIMITE_DA_PERGUNTA_DOS_OLHARES}
            erro={falta === 'pergunta' ? 'Escreva a pergunta para vocês.' : null}
            desligado={enviando}
          />
          <View>
            <AreaDeTexto
              ref={daResposta}
              rotulo="A sua resposta"
              dica="Escreva com as suas palavras"
              valor={resposta}
              aoMudar={(t) => {
                mudar({ resposta: t });
                setFalta(null);
              }}
              limite={LIMITE_DA_RESPOSTA_DOS_OLHARES}
              erro={falta === 'resposta' ? 'Responda você também, para as duas respostas abrirem juntas.' : null}
              minima={108}
              desligado={enviando}
            />
            <QuemVe>{`${primeiro} só vê a sua resposta depois de escrever a própria.`}</QuemVe>
          </View>
        </View>
      ) : vistas.length ? (
        <View style={{ marginTop: 6 }}>
          <Secao>Você viu há pouco</Secao>
          <AsVistasHaPouco
            vistas={vistas}
            aoEscolher={(v) =>
              router.push({
                pathname: '/mensagens/aula',
                params: { codigo, para: 'escolher', conteudo: v.titulo.id, aula: v.aula.id },
              })
            }
          />
        </View>
      ) : (
        <Exemplo primeiro={primeiro} />
      )}
    </Formulario>
  );
}

/** Como vai ficar, antes de escolher a aula: a pergunta no meio e as duas respostas ainda cobertas. */
function Exemplo({ primeiro }: { primeiro: string }) {
  return (
    <View style={estilos.exemplo} aria-hidden importantForAccessibility="no-hide-descendants">
      <Icone nome="olhares" tamanho={40} cor={cor.destaque} />
      <View style={estilos.colunas}>
        {['Você', primeiro].map((nome) => (
          <View key={nome} style={estilos.coluna}>
            <Text style={estilos.nome} numberOfLines={1}>
              {nome}
            </Text>
            <View style={estilos.linha} />
            <View style={[estilos.linha, { width: '80%' }]} />
            <View style={[estilos.linha, { width: '55%' }]} />
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  explica: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 23, color: cor.texto2 },
  exemplo: { alignItems: 'center', gap: 20, marginTop: 40 },
  colunas: { flexDirection: 'row', gap: 12, alignSelf: 'stretch' },
  coluna: { flex: 1, gap: 9, padding: 14, borderRadius: 14, backgroundColor: cor.camada },
  nome: { marginBottom: 2, fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  linha: { height: 9, borderRadius: 5, backgroundColor: cor.camada3 },
});
