import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mudarAjustes, useAjustesDasMensagens, useInicioDasMensagens } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { convidarParaOPush } from '@/api/push';
import { useSessao } from '@/api/sessao';
import { primeiroNomeDe } from '@/dominio/comunidade';
import { juntarNomes, pedidosRecebidos, type PessoaDaConversa } from '@/dominio/mensagens';
import { soMentor } from '@/dominio/perguntas';
import { Botao, BotaoDeIcone, tocar, Toque } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { AvisoDeDemonstracao } from '@/ui/demonstracao';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { avisarNoApp } from '@/ui/recado-do-app';
import { AtalhoDoSuporte, useSituacaoDoSuporte } from '@/ui/suporte/atalho';
import { cor, esp, fonte } from '@/ui/tema';

import { useTelaAlta } from './larga';
import { AvatarDe } from './quem';
import { AceiteDasRegras } from './regras';
import { tom } from './tons';

const COMO_E: { icone: NomeDoIcone; nome: string; explica: string }[] = [
  {
    icone: 'acenar',
    nome: 'Você decide com quem conversa',
    explica: 'Quem ainda não fala com você manda um pedido, e você aceita ou não.',
  },
  {
    icone: 'trancado',
    nome: 'A conversa é só de vocês dois',
    explica:
      'A nossa equipe não lê as suas conversas. Se alguém denunciar, vê só as mensagens que a pessoa escolher. Nenhuma empresa vê nada.',
  },
  { icone: 'interruptor', nome: 'Desligue quando quiser', explica: 'O que você já conversou continua guardado.' },
];

/**
 * A primeira vez nas mensagens: o que são, quem lê e as duas escolhas. Só voltar não escolhe nada. para: com quem a pessoa
 * ia falar (de um perfil ou de um pedido); depois de ativar, ela segue para lá.
 */
export function PrimeiraVez({ para }: { para?: { nome: string; pessoa: PessoaDaConversa | null } }) {
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  // No tablet em pé, tudo junto no meio: os botões não ficam longe do que explicam.
  const noMeio = useTelaAlta();
  const { pessoa } = useSessao();
  const { data: ajustes } = useAjustesDasMensagens();
  const { data: inicio } = useInicioDasMensagens(false);
  // Com um atendimento aberto, o caminho dele fica no alto: a barra que acompanha a pessoa cobriria o "Agora não".
  const noSuporte = useSituacaoDoSuporte() !== null;
  const [fazendo, setFazendo] = useState<'ativar' | 'deixar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const pedidos = pedidosRecebidos(inicio?.conversas ?? []);
  const esperam = pedidos.length > 0;
  const frase = esperam
    ? `${juntarNomes(pedidos.map((p) => p.nome))} ${pedidos.length === 1 ? 'quer' : 'querem'} falar com você.`
    : para
      ? `Ative para escrever para ${primeiroNomeDe(para.nome)}.`
      : null;
  const rostos: (PessoaDaConversa | null)[] = esperam
    ? pedidos.slice(0, 3).map((p) => p.pessoa)
    : para
      ? [para.pessoa]
      : [];

  async function escolher(ligadas: boolean) {
    setFazendo(ligadas ? 'ativar' : 'deixar');
    setErro(null);
    try {
      await mudarAjustes(consultas, ligadas ? { ligadas, aceitoAsRegras: true } : { ligadas });
      tocar(true);
      if (ligadas) {
        convidarParaOPush('mensagens', 1_500);
        // A tela troca sozinha quando a conversa (ou a lista) chega; se ela não chegar, o botão volta.
        setTimeout(() => setFazendo(null), 6_000);
      } else {
        avisarNoApp({ texto: 'Você liga quando quiser, no ícone de mensagens.' });
        voltar();
      }
    } catch (e) {
      setErro(falhaDe(e, 'Não deu agora. Confira a internet e tente de novo.'));
      setFazendo(null);
    }
  }

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }, noMeio && { justifyContent: 'center' }]}>
      <View style={[estilos.barra, noMeio && { position: 'absolute', top: margens.top, left: 0, right: 0 }]}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
        {noSuporte ? <AtalhoDoSuporte style={estilos.suporte} /> : null}
      </View>
      <ScrollView style={noMeio ? estilos.noMeio : { flex: 1 }} contentContainerStyle={estilos.conteudo}>
        <AvisoDeDemonstracao style={{ marginBottom: 20 }} />
        {frase ? (
          <View style={estilos.esperam}>
            <View style={estilos.rostos}>
              {rostos.map((p, i) => (
                <View key={p?.codigo ?? i} style={[estilos.rosto, i > 0 && { marginLeft: -18 }]}>
                  <AvatarDe pessoa={p} tamanho={60} />
                </View>
              ))}
            </View>
            <Text style={estilos.frase}>{frase}</Text>
          </View>
        ) : (
          <View style={estilos.exemplo} aria-hidden importantForAccessibility="no-hide-descendants">
            <View style={[estilos.bolha, estilos.dela]}>
              <Text style={estilos.texto}>Como você começa uma conversa difícil?</Text>
            </View>
            <View style={[estilos.bolha, estilos.minha]}>
              <Text style={estilos.texto}>Pelos fatos. Te mando a aula que me destravou.</Text>
            </View>
          </View>
        )}
        <Text style={estilos.titulo} accessibilityRole="header">
          {soMentor(pessoa) ? 'Fale direto com os líderes.' : 'Fale direto com quem lidera como você.'}
        </Text>
        <View style={{ marginTop: esp.md }}>
          {COMO_E.map((c) => (
            <View key={c.nome} style={estilos.linha} accessible>
              <View style={estilos.quadrado}>
                <Icone nome={c.icone} tamanho={23} cor={cor.destaque} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={estilos.nome}>{c.nome}</Text>
                <Text style={estilos.explica}>{c.explica}</Text>
              </View>
            </View>
          ))}
        </View>
        <Toque accessibilityRole="link" onPress={() => router.push('/mensagens/cuidados')} style={estilos.saber}>
          <Text style={estilos.link}>Como cuidamos das suas mensagens</Text>
          <Icone nome="direita" tamanho={16} cor={cor.texto3} />
        </Toque>
      </ScrollView>
      <View style={[estilos.pe, { paddingBottom: margens.bottom + esp.xs }]}>
        {ajustes && !ajustes.aceitouRegras ? (
          <AceiteDasRegras ao="ativar" style={{ paddingHorizontal: esp.xs }} texto={{ textAlign: 'center' }} />
        ) : null}
        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        <Botao
          rotulo="Ativar mensagens"
          tipo="destaque"
          carregando={fazendo === 'ativar'}
          desligado={fazendo === 'deixar'}
          aoTocar={() => void escolher(true)}
          cheio
        />
        <Toque
          accessibilityRole="button"
          accessibilityState={{ disabled: !!fazendo, busy: fazendo === 'deixar' }}
          disabled={!!fazendo}
          onPress={() => void escolher(false)}
          style={estilos.agoraNao}
        >
          <Text style={estilos.textoDoAgoraNao}>Agora não</Text>
        </Toque>
      </View>
    </View>
  );
}

const LARGURA = 480;

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: esp.xxs },
  suporte: { flex: 1, marginLeft: esp.xxs, marginRight: esp.xs, marginBottom: 0 },
  noMeio: { flexGrow: 0, flexShrink: 1, marginTop: 56 },
  conteudo: {
    width: '100%',
    maxWidth: LARGURA,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingBottom: esp.md,
  },
  exemplo: { gap: 8, marginBottom: 20 },
  bolha: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  dela: { alignSelf: 'flex-start', maxWidth: 290, borderBottomLeftRadius: 4, backgroundColor: cor.camada2 },
  minha: { alignSelf: 'flex-end', maxWidth: 252, borderBottomRightRadius: 4, backgroundColor: tom.minha },
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 22, color: cor.texto },
  esperam: { gap: 10, marginBottom: 20 },
  // O anel que separa os rostos sai da margem: o primeiro fica na linha do texto.
  rostos: { flexDirection: 'row', marginLeft: -3 },
  rosto: { borderRadius: 33, borderWidth: 3, borderColor: cor.fundo },
  frase: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.destaque },
  titulo: { fontFamily: fonte.display, fontSize: 31, lineHeight: 35, letterSpacing: -0.7, color: cor.texto },
  linha: { flexDirection: 'row', gap: 16, paddingVertical: 11 },
  quadrado: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada2,
  },
  nome: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  explica: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  saber: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 48, marginLeft: 60 },
  link: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  pe: {
    width: '100%',
    // Com folga dos lados, o botão fica na mesma linha do texto.
    maxWidth: LARGURA - 16,
    alignSelf: 'center',
    gap: esp.xs,
    paddingHorizontal: 12,
    paddingTop: esp.xs,
  },
  erro: { paddingHorizontal: esp.xs, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  agoraNao: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  textoDoAgoraNao: { fontFamily: fonte.textoNegrito, fontSize: 16, lineHeight: 20, color: cor.texto2 },
});
