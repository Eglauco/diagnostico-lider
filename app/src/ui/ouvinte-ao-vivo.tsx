import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

import { tentarAgora, tentarComRedeNova } from '@/api/caixa-de-saida';
import { usePush } from '@/api/push';
import { quandoARedeVoltar } from '@/api/rede';
import { useSessao } from '@/api/sessao';
import {
  entrouNoSuporte,
  estouNoSuporte,
  saiuDoSuporte,
  suporteComRedeNova,
  suporteFoiParaTras,
  suporteVoltou,
  useSuporte,
  type Novidade,
} from '@/api/suporte';
import { desligarTempoReal, ligarTempoReal, trocarALinha } from '@/api/tempo-real';

import { tocar } from './base';
import { avisarNoApp, esvaziarORecado } from './recado-do-app';
import { abrirAtendimento } from './suporte/abrir';

/**
 * A linha com o servidor enquanto o app está na frente, sem nada na tela: uma só para as Mensagens e para o Suporte, de quem
 * entrou na conta até ela sair. O que chega do Suporte também se sente (o toque no aparelho) e se ouve (o leitor de tela).
 */
export function OuvinteAoVivo() {
  const { situacao, pessoa } = useSessao();
  const consultas = useQueryClient();
  const email = situacao === 'dentro' ? pessoa?.email : undefined;
  const caminho = usePathname();
  const novidade = useSuporte((s) => s.novidade);

  useEffect(() => estouNoSuporte(caminho), [caminho]);

  useEffect(() => {
    if (!email) return;
    entrouNoSuporte(email);
    if (AppState.currentState !== 'background') ligarTempoReal(consultas);
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'background') {
        suporteFoiParaTras();
        desligarTempoReal();
      } else if (estado === 'active') {
        ligarTempoReal(consultas);
        tentarAgora();
        suporteVoltou();
      }
    });
    const pararDeOuvirARede = quandoARedeVoltar(() => {
      trocarALinha();
      tentarComRedeNova();
      suporteComRedeNova();
    });
    return () => {
      assinatura.remove();
      pararDeOuvirARede();
      desligarTempoReal();
      saiuDoSuporte();
      esvaziarORecado();
    };
  }, [email, consultas]);

  const chegou = useEffectEvent((n: Novidade) => {
    const noSuporte = useSuporte.getState().aqui;
    // Fora do Suporte, quem toca é a notificação do celular; sem ela, só a barra mudaria de cor.
    if (noSuporte || !usePush.getState().ligado) tocar(n.entrou);
    AccessibilityInfo.announceForAccessibility(n.texto);
    // Numa outra tela do Suporte (a lista, um atendimento antigo), a notificação não vem: a equipe vê que a pessoa está aqui.
    if (noSuporte && !n.aqui)
      avisarNoApp({
        texto: n.entrou ? `${n.quem} entrou na sua conversa.` : n.recado,
        acao: { rotulo: 'Ver', aoTocar: () => abrirAtendimento(n.id) },
      });
  });
  useEffect(() => {
    if (novidade) chegou(novidade);
  }, [novidade]);

  return null;
}
