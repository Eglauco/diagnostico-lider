import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useCatalogo, useJornada } from '@/api/consultas';
import {
  avaliacoesDaJornada,
  dataDe,
  diaEMes,
  notaDe,
  textoDaNota,
  type ModuloAvaliado,
} from '@/dominio/contas-da-jornada';
import { useEstado } from '@/dominio/estado';
import { numero } from '@/dominio/formatos';
import { Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * Suas avaliações (as mesmas contas do site): o que está por fazer, o que vale rever (abaixo de 7,0 na melhor), todas
 * as notas módulo a módulo (da 1ª tentativa à melhor) e como a nota funciona. As respostas certas não aparecem.
 */
export default function PaginaDasAvaliacoes() {
  const espacoDaBarra = useEspacoDaBarra();
  const jornada = useJornada();
  const j = jornada.data;
  const { titulo } = useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  const a = useMemo(() => avaliacoesDaJornada(j?.notas ?? [], titulo, progresso), [j, titulo, progresso]);
  const [agora] = useState(Date.now);
  const hoje = j?.hoje ?? dataDe(agora);

  const abrir = (id: string, modulo: number) =>
    router.push({ pathname: '/avaliacao/[id]/[modulo]', params: { id, modulo: String(modulo) } });

  /** "6,0 → 8,5 (+2,5) · 2 tentativas · a última em 9/12". */
  const historico = (m: ModuloAvaliado) => {
    const notas = m.tentativas.map((t) => textoDaNota(notaDe(t.acertos, t.total)));
    const data = dataDe(m.ultimaEm);
    const quando = `em ${diaEMes(data)}${data.slice(0, 4) === hoje.slice(0, 4) ? '' : '/' + data.slice(0, 4)}`;
    if (notas.length === 1) return `Uma tentativa, ${quando}`;
    const sequencia = notas.length > 4 ? [notas[0], '…', ...notas.slice(-2)] : notas;
    const subiu = m.melhor - m.primeira;
    return `${sequencia.join(' → ')}${subiu > 0 ? ` (+${textoDaNota(subiu)})` : ''} · ${notas.length} tentativas · a última ${quando}`;
  };

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Avaliações" />
      {jornada.isError && !j ? (
        <Falha
          mensagem="Não deu para carregar as suas avaliações agora. Confira a conexão e tente de novo."
          aoTentar={() => void jornada.refetch()}
        />
      ) : !j ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={[estilos.conteudo, { paddingBottom: espacoDaBarra }]}
          refreshControl={
            <RefreshControl
              refreshing={jornada.isRefetching}
              onRefresh={() => void jornada.refetch()}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        >
          {a.modulos.length ? (
            <View style={estilos.numeros}>
              {[
                [a.modulos.length, a.modulos.length === 1 ? 'módulo com nota' : 'módulos com nota'],
                [a.passaram, 'com 7,0 ou mais'],
                [j.notas.length, j.notas.length === 1 ? 'tentativa' : 'tentativas'],
              ].map(([n, rotulo]) => (
                <View key={rotulo} style={estilos.numero} accessible accessibilityLabel={`${n} ${rotulo}`}>
                  <Text style={estilos.valor}>{numero(n as number)}</Text>
                  <Texto variante="mini">{rotulo}</Texto>
                </View>
              ))}
            </View>
          ) : null}

          {a.semNota.length ? (
            <View style={estilos.secao}>
              <Texto variante="fileira" accessibilityRole="header">
                Por fazer
              </Texto>
              <Texto variante="legenda">Você assistiu ao módulo inteiro. A avaliação leva poucos minutos.</Texto>
              {a.semNota.map((s) => (
                <Linha
                  key={`${s.titulo.id}:${s.modulo.numero}`}
                  titulo={`Módulo ${s.modulo.numero} · ${s.modulo.nome}`}
                  detalhe={`${s.titulo.nome} · ${s.modulo.perguntas?.length ?? 0} perguntas`}
                  aoTocar={() => abrir(s.titulo.id, s.modulo.numero)}
                />
              ))}
            </View>
          ) : null}

          {a.paraRever.length ? (
            <View style={estilos.secao}>
              <Texto variante="fileira" accessibilityRole="header">
                Vale rever
              </Texto>
              <Texto variante="legenda">
                Abaixo de 7,0 na melhor tentativa. Reveja as aulas do módulo e refaça quando quiser: a melhor nota é a
                que fica.
              </Texto>
              {a.paraRever.map((m) => (
                <Linha
                  key={`${m.titulo.id}:${m.modulo.numero}`}
                  titulo={`Módulo ${m.modulo.numero} · ${m.modulo.nome}`}
                  detalhe={m.titulo.nome}
                  nota={m.melhor}
                  aoTocar={() => abrir(m.titulo.id, m.modulo.numero)}
                />
              ))}
            </View>
          ) : null}

          {a.modulos.length ? (
            <View style={estilos.secao}>
              <Texto variante="fileira" accessibilityRole="header">
                Todas as notas
              </Texto>
              {a.modulos.map((m) => (
                <Linha
                  key={`${m.titulo.id}:${m.modulo.numero}`}
                  titulo={`${m.titulo.nome} · módulo ${m.modulo.numero}`}
                  detalhe={historico(m)}
                  nota={m.melhor}
                  aoTocar={() => abrir(m.titulo.id, m.modulo.numero)}
                />
              ))}
            </View>
          ) : null}

          {!a.modulos.length && !a.semNota.length ? (
            <Vazio
              icone="avaliacoes"
              titulo="Sua primeira nota vem no fim de um módulo"
              texto="Assista a todas as aulas de um módulo e a avaliação dele aparece aqui."
            />
          ) : null}

          <View style={[estilos.secao, estilos.como]}>
            <Texto variante="corpoForte" accessibilityRole="header">
              Como a nota funciona
            </Texto>
            {[
              'Cada módulo com avaliação tem perguntas sobre as aulas dele. A nota vai de 0 a 10, com uma casa: 7 acertos em 10 perguntas dão 7,0.',
              'Com 7,0 ou mais, o módulo está aprovado. Abaixo disso, vale rever as aulas e refazer.',
              'Você pode refazer quantas vezes quiser. A melhor nota é a que fica em destaque; a 1ª mostra o que você sabia ao terminar as aulas.',
              'As respostas certas não aparecem, nem depois de refazer: assim a avaliação continua valendo para todos.',
            ].map((texto) => (
              <Texto key={texto} variante="legenda">
                {texto}
              </Texto>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Linha({
  titulo,
  detalhe,
  nota,
  aoTocar,
}: {
  titulo: string;
  detalhe: string;
  nota?: number;
  aoTocar: () => void;
}) {
  const passou = nota !== undefined && nota >= 7;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${detalhe}${nota !== undefined ? `. Melhor nota ${textoDaNota(nota)}` : ''}`}
      accessibilityHint="Abre a avaliação"
      onPress={aoTocar}
      style={estilos.linha}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.titulo} numberOfLines={2}>
          {titulo}
        </Text>
        <Texto variante="legenda" numberOfLines={2}>
          {detalhe}
        </Texto>
      </View>
      {nota !== undefined ? (
        <View style={[estilos.nota, passou ? estilos.notaBoa : estilos.notaBaixa]}>
          {passou ? <Icone nome="check" tamanho={14} cor={cor.sucesso} negrito /> : null}
          <Text style={[estilos.textoDaNota, { color: passou ? cor.sucesso : cor.erro }]}>{textoDaNota(nota)}</Text>
        </View>
      ) : (
        <Icone nome="direita" tamanho={18} cor={cor.texto3} />
      )}
    </Toque>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { paddingHorizontal: MARGEM, gap: esp.lg },
  numeros: { flexDirection: 'row', gap: esp.xs },
  numero: { flex: 1, padding: esp.sm, borderRadius: raio.campo, backgroundColor: cor.camada, gap: 2 },
  valor: { fontFamily: fonte.display, fontSize: 26, color: cor.texto },
  secao: { gap: esp.sm },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 64,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  titulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 19, color: cor.texto },
  nota: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: esp.sm,
    paddingVertical: 4,
    borderRadius: raio.pilula,
    borderWidth: 1,
  },
  notaBoa: { borderColor: 'rgba(91, 227, 160, 0.4)' },
  notaBaixa: { borderColor: 'rgba(255, 138, 149, 0.4)' },
  textoDaNota: { fontFamily: fonte.textoNegrito, fontSize: 15 },
  como: { padding: esp.md, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.linha },
});
