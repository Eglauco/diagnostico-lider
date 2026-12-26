import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { diaLocal, diaPorExtenso, diasProntos, diaVale, mesesPara, rotuloDoDia } from '@/dominio/mensagens';
import { tocar, Toque } from '@/ui/base';
import { depoisDeFechar, Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** Até quando: três dias prontos (o próximo fim de semana de trabalho e o começo do outro) e o calendário para o resto. */
export function EscolherDia({
  pergunta,
  dia,
  menos,
  agora,
  aoEscolher,
}: {
  pergunta: string;
  dia: string;
  /** O dia que o combinado já tem: ao remarcar, escolher o mesmo não mudaria nada. */
  menos?: string;
  agora: number;
  aoEscolher: (dia: string) => void;
}) {
  const [calendario, setCalendario] = useState(false);
  const prontos = diasProntos(agora).filter((p) => p.dia !== menos);
  const outro = dia && !prontos.some((p) => p.dia === dia) ? dia : null;
  return (
    <View style={{ gap: 12 }}>
      <Text style={estilos.pergunta} accessibilityRole="header">
        {pergunta}
      </Text>
      <View style={estilos.dias} accessibilityRole="radiogroup" accessibilityLabel={pergunta}>
        {prontos.map((p) => (
          <Dia
            key={p.dia}
            rotulo={p.rotulo}
            nome={diaPorExtenso(p.dia)}
            escolhido={p.dia === dia}
            aoTocar={() => aoEscolher(p.dia)}
          />
        ))}
        <Dia
          rotulo={outro ? rotuloDoDia(outro, agora) : 'Outro dia'}
          nome={outro ? `${diaPorExtenso(outro)}. Toque para mudar` : 'Outro dia: abre o calendário'}
          calendario
          escolhido={!!outro}
          aoTocar={() => setCalendario(true)}
        />
      </View>
      <FolhaDoCalendario
        aberta={calendario}
        dia={dia}
        menos={menos}
        agora={agora}
        aoFechar={() => setCalendario(false)}
        aoEscolher={(novo) => {
          setCalendario(false);
          depoisDeFechar(() => aoEscolher(novo));
        }}
      />
    </View>
  );
}

function Dia({
  rotulo,
  nome,
  calendario,
  escolhido,
  aoTocar,
}: {
  rotulo: string;
  nome: string;
  calendario?: boolean;
  escolhido: boolean;
  aoTocar: () => void;
}) {
  const letra = escolhido ? cor.fundo : cor.texto;
  return (
    <Toque
      accessibilityRole="radio"
      accessibilityLabel={nome}
      accessibilityState={{ checked: escolhido }}
      aria-checked={escolhido}
      onPress={() => {
        tocar();
        aoTocar();
      }}
      hitSlop={{ top: 2, bottom: 2 }}
      style={[estilos.dia, escolhido && { backgroundColor: cor.texto, borderColor: cor.texto }]}
    >
      {calendario ? <Icone nome="calendario" tamanho={18} cor={letra} /> : null}
      <Text style={[estilos.rotulo, { color: letra }]}>{rotulo}</Text>
    </Toque>
  );
}

/** Os próximos 60 dias, mês a mês. */
function FolhaDoCalendario({
  aberta,
  dia,
  menos,
  agora,
  aoFechar,
  aoEscolher,
}: {
  aberta: boolean;
  dia: string;
  menos?: string;
  agora: number;
  aoFechar: () => void;
  aoEscolher: (dia: string) => void;
}) {
  const { height } = useWindowDimensions();
  const hoje = diaLocal(agora);
  return (
    <Folha aberta={aberta} titulo="Escolha o dia" aoFechar={aoFechar}>
      <View style={estilos.semana} aria-hidden importantForAccessibility="no-hide-descendants">
        {SEMANA.map((s, i) => (
          <Text key={i} style={estilos.letraDaSemana}>
            {s}
          </Text>
        ))}
      </View>
      <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={estilos.meses}>
        {mesesPara(agora).map((m) => (
          <View key={m.chave}>
            <Text style={estilos.mes} accessibilityRole="header">
              {m.nome}
            </Text>
            <View style={estilos.grade}>
              {m.dias.map((d, i) => {
                if (!d) return <View key={`vazio-${i}`} style={estilos.casa} />;
                const vale = diaVale(d, agora) && d !== menos;
                const escolhido = d === dia;
                return (
                  <Toque
                    key={d}
                    accessibilityRole="button"
                    accessibilityLabel={`${d === hoje ? 'Hoje, ' : ''}${diaPorExtenso(d)}${d === menos ? ', o dia que já está combinado' : ''}`}
                    accessibilityState={{ selected: escolhido, disabled: !vale }}
                    aria-selected={escolhido}
                    disabled={!vale}
                    onPress={() => {
                      tocar();
                      aoEscolher(d);
                    }}
                    style={estilos.casa}
                  >
                    <View
                      style={[
                        estilos.bola,
                        d === hoje && { borderColor: cor.linhaForte },
                        escolhido && { backgroundColor: cor.texto, borderColor: cor.texto },
                      ]}
                    >
                      <Text
                        style={[
                          estilos.numero,
                          !vale && { color: cor.texto3, opacity: 0.45 },
                          escolhido && { color: cor.fundo, fontFamily: fonte.textoNegrito },
                        ]}
                      >
                        {Number(d.slice(8))}
                      </Text>
                    </View>
                  </Toque>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  pergunta: { fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: cor.texto },
  dias: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: cor.linhaForte,
  },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20 },
  semana: { flexDirection: 'row', paddingHorizontal: 8 },
  letraDaSemana: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontFamily: fonte.textoForte,
    fontSize: 13,
    lineHeight: 28,
    color: cor.texto3,
  },
  meses: { paddingHorizontal: 8, paddingBottom: 12 },
  mes: {
    paddingLeft: 8,
    paddingTop: 8,
    paddingBottom: 4,
    fontFamily: fonte.titulo,
    fontSize: 17,
    lineHeight: 24,
    color: cor.texto,
  },
  grade: { flexDirection: 'row', flexWrap: 'wrap' },
  casa: { width: `${100 / 7}%`, height: 48, alignItems: 'center', justifyContent: 'center' },
  bola: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  numero: { fontFamily: fonte.textoMedio, fontSize: 16, lineHeight: 22, color: cor.texto },
});
