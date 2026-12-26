import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { noMeioDaFrase } from '@/dominio/catalogo';
import { contar, mesEAno } from '@/dominio/comunidade';
import type { Conversa, SobreOPedido } from '@/dominio/mensagens';
import { Texto, Toque } from '@/ui/base';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, esp, fonte } from '@/ui/tema';

import { AvatarDe } from './quem';
import { tom } from './tons';

const DO_MOMENTO: Record<string, string> = {
  primeira: 'Vocês dois estão na primeira liderança',
  lideres: 'Vocês dois lideram outros líderes',
  gerencia: 'Vocês dois estão na gerência',
  transicao: 'Vocês dois estão em transição',
};

/** "planejamento, equipe e segurança". */
const juntar = (itens: string[]) =>
  itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;

export interface Fato {
  icone: NomeDoIcone;
  texto: string;
}

/** O que as duas pessoas têm em comum, em frases curtas: o melhor começo de uma conversa. */
export function emComumDe(c: Pick<Conversa, 'emComum' | 'naComunidadeDesde' | 'ajudou'>): Fato[] {
  const fatos: Fato[] = [];
  const e = c.emComum;
  if (e?.conversaramNoMural) fatos.push({ icone: 'comunidade', texto: 'Vocês já conversaram no mural' });
  if (e?.temas.length)
    fatos.push({
      icone: 'conversa',
      texto: `Vocês dois topam ajudar com ${juntar(e.temas.slice(0, 3).map(noMeioDaFrase))}`,
    });
  if (e?.conteudos.length)
    fatos.push({
      icone: 'certificado',
      texto: `Vocês dois têm o certificado de ${juntar(e.conteudos.slice(0, 2).map((x) => x.nome))}`,
    });
  const momento = e?.momento ? DO_MOMENTO[e.momento] : undefined;
  if (momento) fatos.push({ icone: 'jornada', texto: momento });
  if (c.naComunidadeDesde)
    fatos.push({
      icone: 'calendario',
      texto: `Na comunidade desde ${mesEAno(c.naComunidadeDesde)}${
        c.ajudou ? `, com ${contar(c.ajudou, 'resposta que ajudou', 'respostas que ajudaram')}` : ''
      }`,
    });
  return fatos;
}

export function Fatos({ fatos }: { fatos: Fato[] }) {
  return (
    <View style={{ gap: 6 }}>
      {fatos.map((f) => (
        <View key={f.texto} style={estilos.fato}>
          <Icone nome={f.icone} tamanho={16} cor={cor.texto3} style={{ marginTop: 1 }} />
          <Text style={estilos.textoDoFato}>{f.texto}</Text>
        </View>
      ))}
    </View>
  );
}

/** De onde a conversa veio: o tema do perfil em que a pessoa tocou ou uma conversa do mural. */
export function DeOndeVeio({ sobre, meuTema }: { sobre: SobreOPedido; meuTema?: boolean }) {
  const texto =
    sobre.tipo === 'tema'
      ? `Sobre ${meuTema ? 'o seu tema' : 'o tema'}: ${sobre.texto}`
      : `Começou no mural: ${sobre.texto}`;
  const dentro = (
    <>
      <Icone nome="conversa" tamanho={16} cor={tom.claro} />
      <Text style={estilos.sobre} numberOfLines={2}>
        {texto}
      </Text>
    </>
  );
  return sobre.post ? (
    <Toque
      accessibilityRole="link"
      accessibilityHint="Abre a conversa do mural"
      onPress={() => router.push({ pathname: '/post/[id]', params: { id: sobre.post! } })}
      hitSlop={{ top: 14, bottom: 14 }}
      style={estilos.deOnde}
    >
      {dentro}
    </Toque>
  ) : (
    <View style={estilos.deOnde}>{dentro}</View>
  );
}

/** O alto da conversa, antes da primeira mensagem: com quem é, o que há em comum e como as mensagens são cuidadas. */
export function ComecoDaConversa({ conversa: c }: { conversa: Conversa }) {
  const fatos = emComumDe(c);
  return (
    <View style={estilos.comeco}>
      <AvatarDe pessoa={c.pessoa} tamanho={72} />
      <View style={estilos.nome}>
        <Text style={estilos.quem} accessibilityRole="header">
          {c.nome}
        </Text>
        {c.pessoa?.mentor ? <SeloDoMentor /> : null}
      </View>
      {c.pessoa?.linha ? <Texto style={{ textAlign: 'center' }}>{c.pessoa.linha}</Texto> : null}
      {fatos.length ? (
        <View style={estilos.fatos}>
          <Fatos fatos={fatos} />
        </View>
      ) : null}
      {c.sobre ? (
        <View style={estilos.origem}>
          <DeOndeVeio sobre={c.sobre} />
        </View>
      ) : null}
      {c.situacao === 'aceita' ? (
        <>
          {c.impedimento ? null : <Text style={estilos.semPressa}>Responda quando puder.</Text>}
          <Toque accessibilityRole="link" onPress={() => router.push('/mensagens/cuidados')} style={estilos.cuidados}>
            <View style={estilos.soVoces}>
              <Icone nome="trancado" tamanho={14} cor={cor.texto3} />
              <Text style={estilos.textoDosCuidados}>Esta conversa é só de vocês dois.</Text>
            </View>
            <Text style={[estilos.textoDosCuidados, { color: cor.texto2, textDecorationLine: 'underline' }]}>
              Veja como cuidamos dela.
            </Text>
          </Toque>
        </>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fato: { flexDirection: 'row', gap: 8 },
  textoDoFato: { flexShrink: 1, fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  deOnde: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sobre: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: tom.claro },
  comeco: { alignItems: 'center', gap: 6, paddingTop: esp.lg, paddingBottom: esp.xs, paddingHorizontal: esp.sm },
  nome: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  quem: {
    fontFamily: fonte.titulo,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
    textAlign: 'center',
    color: cor.texto,
  },
  fatos: { marginTop: 10, padding: 14, borderRadius: 12, backgroundColor: cor.camada, maxWidth: 420 },
  origem: { maxWidth: 420, marginTop: 10, marginBottom: 6 },
  semPressa: { marginTop: 8, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  cuidados: { alignItems: 'center', justifyContent: 'center', minHeight: 48, maxWidth: 420 },
  soVoces: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoDosCuidados: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
});
