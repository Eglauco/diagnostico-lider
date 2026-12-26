import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { mandarJa, useConversa } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { primeiroNomeDe } from '@/dominio/comunidade';
import { formatarTempo } from '@/dominio/formatos';
import {
  corpoDoTrecho,
  diasAte,
  diasProntos,
  fusoDoAparelho,
  LIMITE_DO_COMBINADO,
  noDia,
  nomeDoDia,
  nomeDoTrecho,
  type Trecho,
} from '@/dominio/mensagens';
import { BotaoDeIcone, tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { useAgora } from '@/ui/mensagens/agora';
import { useChaveDoEnvio } from '@/ui/mensagens/chave-do-envio';
import { CurvaNaTela } from '@/ui/mensagens/curva-na-tela';
import { EscolherDia } from '@/ui/mensagens/escolher-dia';
import { AreaDeTexto, Formulario, Pergunta } from '@/ui/mensagens/formulario';
import { voltarParaAsMensagens } from '@/ui/mensagens/na-frente';
import { aulaEscolhida, comecoDoCombinado } from '@/ui/mensagens/passar';
import { usePorTerminar } from '@/ui/mensagens/por-terminar';
import { tom } from '@/ui/mensagens/tons';
import { cor, esp, fonte } from '@/ui/tema';

/** O texto de uma mensagem que vira combinado: cabe no limite, cortado numa palavra. */
function caber(texto: string): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t.length <= LIMITE_DO_COMBINADO) return t;
  const espaco = t.lastIndexOf(' ', LIMITE_DO_COMBINADO);
  return t.slice(0, espaco > LIMITE_DO_COMBINADO / 2 ? espaco : LIMITE_DO_COMBINADO);
}

interface Escrito {
  texto: string;
  trecho: Trecho | null;
}
const NADA: Escrito = { texto: '', trecho: null };

/** Uma coisa que a pessoa vai praticar, e até quando. No dia, o app pergunta como foi; o colega acompanha. */
export default function NovoCombinado() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const consultas = useQueryClient();
  const agora = useAgora();
  const { data: c } = useConversa(codigo);
  const primeiro = c ? primeiroNomeDe(c.nome) : '';
  const [comeco] = useState(comecoDoCombinado.ver);
  useEffect(() => comecoDoCombinado.limpar(), []);
  const { valor, mudar, esquecer } = usePorTerminar<Escrito>(
    `combinado:${codigo}`,
    NADA,
    comeco && { texto: caber(comeco.texto), trecho: comeco.trecho },
  );
  const { texto, trecho } = valor;
  const [dia, setDia] = useState(() => diasProntos(agora)[1].dia);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroNoTexto, setErroNoTexto] = useState<string | null>(null);
  const envio = useChaveDoEnvio();
  const campo = useRef<ComponentRef<typeof TextInput>>(null);

  // A aula escolhida na outra tela chega quando esta volta à frente.
  useFocusEffect(
    useCallback(() => {
      const t = aulaEscolhida.pegar();
      if (t) mudar({ trecho: t });
    }, [mudar]),
  );

  async function combinar() {
    const limpo = texto.trim();
    if (!limpo) {
      setErroNoTexto('Escreva o que você vai praticar.');
      campo.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    const corpo = {
      tipo: 'combinado' as const,
      texto: limpo,
      dia,
      fuso: fusoDoAparelho(),
      ...(trecho ? corpoDoTrecho(trecho) : {}),
    };
    try {
      await mandarJa(consultas, codigo, { chave: envio.chave(corpo), ...corpo });
      esquecer();
      tocar(true);
      voltarParaAsMensagens();
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para combinar agora. O texto continua aqui: tente de novo.'));
      setEnviando(false);
    }
  }

  return (
    <Formulario
      titulo="Novo combinado"
      botao={{
        rotulo: primeiro ? `Combinar com ${primeiro}` : 'Combinar',
        carregando: enviando,
        desligado: !c,
        aoTocar: () => void combinar(),
      }}
      erro={erro}
    >
      <Pergunta>O que você vai praticar?</Pergunta>
      <AreaDeTexto
        ref={campo}
        rotulo="O que você vai praticar?"
        semRotulo
        valor={texto}
        aoMudar={(t) => {
          mudar({ texto: t.replace(/\n/g, ' ') });
          setErroNoTexto(null);
          setErro(null);
        }}
        limite={LIMITE_DO_COMBINADO}
        dica="Uma coisa só, que dê para fazer e contar depois"
        erro={erroNoTexto}
        grande
        focar={!texto}
        desligado={enviando}
        style={{ marginTop: 14 }}
      />
      {trecho ? (
        <View style={estilos.aula}>
          <Icone nome="play" tamanho={14} cor={tom.claro} cheio />
          <Text style={estilos.nomeDaAula} numberOfLines={2}>
            {trecho.aula ? 'Da aula ' : 'Do conteúdo '}
            {nomeDoTrecho(trecho)}
            {trecho.segundos ? `, em ${formatarTempo(trecho.segundos)}` : ''}
          </Text>
          <BotaoDeIcone
            icone="fechar"
            rotulo="Tirar a aula do combinado"
            tamanho={16}
            corDoIcone={cor.texto3}
            aoTocar={() => mudar({ trecho: null })}
          />
        </View>
      ) : (
        <Toque
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/mensagens/aula', params: { codigo, para: 'escolher' } })}
          style={estilos.aula}
        >
          <Icone nome="mais" tamanho={18} cor={cor.texto2} />
          <Text style={estilos.escolherAula}>De onde veio a ideia: escolher a aula</Text>
        </Toque>
      )}

      <View style={{ marginTop: 14 }}>
        <EscolherDia pergunta="Até quando?" dia={dia} agora={agora} aoEscolher={setDia} />
      </View>
      <View style={{ marginTop: 22 }}>
        <CurvaNaTela
          altura={92}
          onde={0}
          de={diasAte(dia, agora) === 0 ? 'agora' : 'hoje'}
          ate={nomeDoDia(dia, agora)}
        />
      </View>
      <Text style={estilos.explica}>
        {noDia(dia, agora)}, o app pergunta a você como foi. O combinado e a sua resposta aparecem só nesta conversa.
      </Text>
    </Formulario>
  );
}

const estilos = StyleSheet.create({
  aula: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, marginTop: esp.xxs, marginRight: -14 },
  nomeDaAula: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  escolherAula: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  explica: { marginTop: 16, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
});
