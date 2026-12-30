import { router, usePathname, type Href } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { duracao, semelhantes, umVideoSo, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { oQueFechou } from '@/dominio/planos';

import { Botao, Texto, tocar, Toque } from '../base';
import { ArteDoCartaz } from '../cartaz';
import { depoisDeFechar, Folha, LARGURA_DA_FOLHA } from '../folha';
import { esp } from '../tema';
import { fecharPlano, useFolhaDoPlano } from './abrir';

/**
 * No app que não fala de planos (PLANOS_NO_APP), a pessoa tocou no que não abre na conta dela: a folha diz isso e mostra o que dá para
 * assistir. Fica na raiz, por cima de qualquer tela, com uma só para o app inteiro. No outro app, o toque leva à tela do plano.
 */
export function FolhaDoPlano() {
  const { aberta, titulo, oque, noPlayer } = useFolhaDoPlano();
  const caminho = usePathname();
  // Quem troca de tela não leva a folha junto (o toque numa notificação, um dos caminhos dela).
  useEffect(() => () => fecharPlano(true), [caminho]);

  /** A folha sai antes de a outra tela entrar. Do player, a outra tela entra no lugar dele. */
  const irPara = (rota: Href) => () => {
    tocar();
    fecharPlano(true);
    depoisDeFechar(() => (noPlayer ? router.replace(rota) : router.push(rota)));
  };

  // Num conteúdo de um vídeo só, a aula é o próprio conteúdo.
  const doQue = titulo && oque === 'aula' && umVideoSo(titulo) ? 'conteudo' : oque;
  return (
    <Folha aberta={aberta} titulo={oQueFechou(doQue)} aoFechar={() => fecharPlano()}>
      {titulo ? <OQueAssistir titulo={titulo} irPara={irPara} /> : null}
    </Folha>
  );
}

/** O cartaz dos parecidos não passa disto no tablet. */
const MAIOR_CARTAZ = 132;

/** Os parecidos que abrem. */
function OQueAssistir({ titulo: t, irPara }: { titulo: Titulo; irPara: (rota: Href) => () => void }) {
  const { titulos } = useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  const { width } = useWindowDimensions();
  const abertos = semelhantes(t, titulos, titulos.length).filter((x) => !x.bloqueado);
  const novos = abertos.filter((x) => !progresso[x.id]?.concluido);
  const parecidos = (novos.length ? novos : abertos).slice(0, 3);
  const miolo = Math.min(width, LARGURA_DA_FOLHA) - 2 * (esp.xs + esp.md);
  const largura = Math.min(MAIOR_CARTAZ, Math.floor((miolo - 2 * esp.sm) / 3));
  return (
    <>
      <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.conteudo} bounces={false}>
        {parecidos.length ? (
          <>
            <Texto variante="corpoForte" accessibilityRole="header">
              Assista agora
            </Texto>
            <View style={estilos.parecidos}>
              {parecidos.map((x) => (
                <Toque
                  key={x.id}
                  accessibilityRole="button"
                  accessibilityLabel={['Assistir', x.nome, duracao(x)].filter(Boolean).join(', ')}
                  onPress={irPara({ pathname: '/assistir/[id]', params: { id: x.id } })}
                >
                  <ArteDoCartaz titulo={x} largura={largura} semSinal />
                </Toque>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      <View style={estilos.pe}>
        <Botao rotulo="Ver o que está aberto" aoTocar={irPara('/gratuitos')} />
        <Botao rotulo="Fechar" tipo="secundario" aoTocar={() => fecharPlano()} />
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  rolagem: { flexGrow: 0, flexShrink: 1 },
  conteudo: { gap: esp.xs, paddingHorizontal: esp.md, paddingTop: esp.xs, paddingBottom: esp.md },
  parecidos: { flexDirection: 'row', gap: esp.sm },
  pe: { gap: esp.xs, paddingHorizontal: esp.md, paddingTop: esp.sm },
});
