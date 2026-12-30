import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo, useCertificados, useContagemDeAvisos, useJornada, useLoja, useRanking } from '@/api/consultas';
import { useEsperandoOMentor } from '@/api/perguntas';
import { usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { nomeEmPartes, rotuloDaAula, umVideoSo, type Titulo } from '@/dominio/catalogo';
import {
  avaliacoesDaJornada,
  dataDe,
  dataDiasAtras,
  diaDaSemana,
  dataPorExtenso,
  diaEMes,
  diasDaJornada,
  faltaTempo,
  FAIXA_NO_ESCURO,
  fraseDoRitmo,
  horariosDaJornada,
  mesEAno,
  proximosPassos,
  semanasDaJornada,
  tempo,
  tempoPorExtenso,
  textoDaNota,
  type ProximoPasso,
} from '@/dominio/contas-da-jornada';
import { idsConcluidos, idsParaContinuar, useEstado } from '@/dominio/estado';
import type { Fileira } from '@/dominio/fileiras';
import { contagem, numero } from '@/dominio/formatos';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';
import { DIAGNOSTICO_NO_APP } from '@/dominio/diagnostico';
import { LOJA_NO_APP } from '@/dominio/loja';
import { mentorDe, soMentor } from '@/dominio/perguntas';
import { conviteDo, temMeuPlano } from '@/dominio/planos';
import { useSubirAoTocarNaAba } from '@/ui/abas';
import { Avatar } from '@/ui/avatar';
import { BarraDeProgresso, Botao, BotaoDeIcone, Esqueleto, Falha, Texto, Toque, useLetraGrande } from '@/ui/base';
import { TituloDaAba } from '@/ui/cabecalho';
import { FaleComAGente } from '@/ui/contato';
import { EtiquetaDeDemonstracao } from '@/ui/demonstracao';
import { FileiraDeCartazes } from '@/ui/fileira';
import { useTemConvite } from '@/ui/planos/convite-do-plano';
import { depoisDeFechar, Folha } from '@/ui/folha';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { LinhaDeTitulo } from '@/ui/linha-de-titulo';
import { useEspacoDaBarra, useMedidas } from '@/ui/medidas';
import { BotaoDasMensagens } from '@/ui/mensagens/icone';
import { useSairDoApp } from '@/ui/sair';
import { useSituacaoDoSuporte } from '@/ui/suporte/atalho';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';
import { LinksDosTermos } from '@/ui/termos';

/**
 * A Minha jornada, no lugar do "Minha Netflix": a pessoa no topo (foto, nome e o resumo), o próximo passo, os
 * atalhos (Ranking, Loja, Certificados, Avaliações), o ritmo das últimas semanas, a curva do diagnóstico (só com
 * DIAGNOSTICO_NO_APP) e as fileiras dela (Continuar assistindo, Minha lista). O menu (≡) leva ao perfil, aos avisos, aos Termos e ao sair.
 * As contas são as mesmas do site (dominio/contas-da-jornada.ts).
 */
export default function MinhaJornada() {
  const margens = useSafeAreaInsets();
  const { pessoa } = useSessao();
  const sair = useSairDoApp();
  const mentor = !!mentorDe(pessoa);
  const plano = usePlano();
  const convite = useTemConvite();
  const jornada = useJornada();
  const j = jornada.data;
  const { titulo, titulos, titulosDe, catalogo, top10 } = useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  const lista = useEstado((e) => e.dados.lista);
  const contagemDeAvisos = useContagemDeAvisos().data;
  const [menu, setMenu] = useState(false);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  useSubirAoTocarNaAba('jornada', rolagem);
  const espacoDaBarra = useEspacoDaBarra();

  // Ao voltar para a aba: o que a pessoa assistiu entra na conta (a consulta vale 15 segundos).
  useFocusEffect(
    useCallback(() => {
      void jornada.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const [agora] = useState(Date.now);
  const hoje = j?.hoje ?? dataDe(agora);
  const dias = useMemo(() => (j ? diasDaJornada(j) : []), [j]);
  // Sempre 8 semanas (as de antes da conta ficam vazias): a barra de quem chegou agora não ocupa a largura toda.
  const semanas = useMemo(() => {
    const doServidor = semanasDaJornada(dias, hoje);
    const segunda = diaDaSemana(0, hoje);
    return Array.from({ length: 8 }, (_, i) => {
      const k = 7 - i;
      return doServidor.find((x) => x.k === k) ?? { k, segunda: dataDiasAtras(hoje, segunda + 7 * k), minutos: 0 };
    });
  }, [dias, hoje]);
  const horarios = useMemo(() => (j ? horariosDaJornada(j, dias) : null), [j, dias]);
  const minutosTotais = dias.reduce((t, d) => t + d.minutos, 0);
  const minutosEm12Semanas = dias.slice(0, 84).reduce((t, d) => t + d.minutos, 0);
  const avaliacoes = useMemo(() => avaliacoesDaJornada(j?.notas ?? [], titulo, progresso), [j, titulo, progresso]);
  const continuar = titulosDe(idsParaContinuar(progresso));
  const concluidos = idsConcluidos(progresso).length;

  const passos = useMemo(() => {
    const indicacoes = (j?.indicacoes ?? [])
      .map((i) => ({ titulo: titulo(i.conteudo), em: i.em }))
      .filter((i): i is { titulo: Titulo; em: string } => !!i.titulo);
    const codigo = pessoa?.dimensaoFracaCodigo;
    const temas = codigo ? (catalogo?.temas ?? []).filter((t) => t.dimensao === codigo).map((t) => t.nome) : [];
    const daDimensao = temas.length ? titulos.filter((t) => t.temas.some((tema) => temas.includes(tema))) : [];
    return proximosPassos({
      continuar,
      progresso,
      avaliacoes,
      indicacoes,
      daDimensao,
      dimensao: pessoa?.dimensaoFraca ?? null,
      disponiveis: titulos,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [j, progresso, avaliacoes, titulos, catalogo, pessoa]);

  const resumo = (() => {
    if (!j) return '';
    if (minutosTotais < 0.5 && !concluidos) return 'Sua jornada começa agora.';
    const partes: string[] = [];
    if (j.desde) partes.push(`Desde ${mesEAno(dataDe(j.desde))}`);
    if (minutosTotais >= 0.5) partes.push(`${tempo(minutosTotais)} de estudo`);
    if (concluidos) partes.push(contagem(concluidos, 'conteúdo concluído', 'conteúdos concluídos'));
    return partes.join(' · ');
  })();

  const fileiraContinuar: Fileira = {
    chave: 'continuar',
    nome: 'Continuar assistindo',
    itens: continuar,
    variante: 'continuar',
  };
  const fileiraDaLista: Fileira = { chave: 'lista', nome: 'Minha lista', itens: titulosDe(lista), variante: 'padrao' };

  function abrirDoMenu(abrir: () => void) {
    setMenu(false);
    depoisDeFechar(abrir);
  }

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <View style={estilos.barra}>
        <TituloDaAba>Minha jornada</TituloDaAba>
        <BotaoDasMensagens tamanho={24} />
        <View>
          <BotaoDeIcone icone="sino" rotulo="Avisos" aoTocar={() => router.push('/avisos')} />
          {contagemDeAvisos?.naoLidos ? (
            <View style={estilos.contador} pointerEvents="none" aria-hidden>
              <Text style={estilos.textoDoContador} allowFontScaling={false}>
                {Math.min(99, contagemDeAvisos.naoLidos)}
              </Text>
            </View>
          ) : null}
        </View>
        <BotaoDeIcone icone="menu" rotulo="Mais opções" aoTocar={() => setMenu(true)} />
      </View>

      <ScrollView
        ref={rolagem}
        contentContainerStyle={{ paddingBottom: espacoDaBarra, gap: esp.lg }}
        refreshControl={
          <RefreshControl
            refreshing={jornada.isRefetching}
            onRefresh={() => {
              void jornada.refetch();
              void useEstado.getState().atualizar();
            }}
            tintColor={cor.texto}
            colors={[cor.destaque]}
            progressBackgroundColor={cor.camada2}
          />
        }
      >
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`${pessoa?.nome ?? ''}. Abre o Meu perfil`}
          onPress={() => router.push('/meu-perfil')}
          style={estilos.pessoa}
        >
          <Avatar foto={pessoa?.foto} inicial={pessoa?.inicial ?? '?'} tamanho={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={estilos.nome} numberOfLines={1}>
              {pessoa?.nome}
            </Text>
            {resumo ? (
              <Texto variante="legenda" numberOfLines={3}>
                {resumo}
              </Texto>
            ) : (
              <Esqueleto style={{ width: 180, height: 14, borderRadius: 4 }} />
            )}
          </View>
          <Icone nome="direita" tamanho={18} cor={cor.texto3} />
        </Toque>

        {jornada.isError && !j ? (
          <Falha
            mensagem="Não deu para carregar a sua jornada agora. Confira a conexão e tente de novo."
            aoTentar={() => void jornada.refetch()}
          />
        ) : null}

        {mentor ? <PerguntasEsperando /> : null}
        {passos[0] ? <ProximoPassoGrande passo={passos[0]} /> : null}
        {passos.length > 1 ? (
          <View style={estilos.secao}>
            <Texto variante="fileira" accessibilityRole="header">
              Depois
            </Texto>
            {passos.slice(1).map((p) => (
              <LinhaDeTitulo key={p.titulo.id} titulo={p.titulo} detalhe={detalheDoPasso(p)} />
            ))}
          </View>
        ) : null}

        <Atalhos passaram={avaliacoes.passaram} paraFazer={avaliacoes.semNota.length + avaliacoes.paraRever.length} />

        {j ? (
          <Ritmo semanas={semanas} minutos={minutosEm12Semanas} frase={horarios ? fraseDoRitmo(horarios) : null} />
        ) : (
          <Esqueleto style={[estilos.cartao, { height: 180, marginHorizontal: MARGEM }]} />
        )}

        {j?.diagnostico ? <SuaCurva hoje={hoje} /> : null}

        {fileiraContinuar.itens.length ? <FileiraDeCartazes fileira={fileiraContinuar} top10={top10} /> : null}
        {fileiraDaLista.itens.length ? (
          <FileiraDeCartazes fileira={fileiraDaLista} top10={top10} verTudo="/minha-lista" />
        ) : null}

        <QuemVe />
      </ScrollView>

      <Folha
        aberta={menu}
        noTitulo={
          <View style={{ gap: esp.xs }}>
            <EtiquetaDeDemonstracao />
            {convite && plano ? (
              <Botao
                rotulo={conviteDo(plano)}
                tipo="plano"
                icone="trancado"
                cheio
                aoTocar={() => abrirDoMenu(() => router.push('/planos'))}
              />
            ) : null}
          </View>
        }
        aoFechar={() => setMenu(false)}
        itens={[
          { chave: 'perfil', rotulo: 'Meu perfil', icone: 'perfil', aoTocar: () => router.push('/meu-perfil') },
          ...(temMeuPlano(plano)
            ? [
                {
                  chave: 'plano',
                  rotulo: 'Meu plano',
                  icone: 'cartao' as const,
                  detalhe: plano?.nome,
                  aoTocar: () => router.push('/meu-plano'),
                },
              ]
            : []),
          ...(mentor
            ? [
                {
                  chave: 'mentor',
                  rotulo: 'Perguntas das aulas',
                  icone: 'caderno' as const,
                  aoTocar: () => router.push('/mentor'),
                },
              ]
            : []),
          {
            chave: 'perguntas',
            rotulo: 'Minhas perguntas',
            icone: 'conversa',
            aoTocar: () => router.push('/minhas-perguntas'),
          },
          { chave: 'suporte', rotulo: 'Suporte', icone: 'suporte', aoTocar: () => router.push('/suporte') },
          { chave: 'avisos', rotulo: 'Avisos', icone: 'sino', aoTocar: () => router.push('/avisos') },
          { chave: 'lista', rotulo: 'Minha lista', icone: 'mais', aoTocar: () => router.push('/minha-lista') },
          {
            chave: 'bloqueadas',
            rotulo: 'Pessoas bloqueadas',
            icone: 'bloquear',
            aoTocar: () => router.push('/pessoas-bloqueadas'),
          },
          { chave: 'sair', rotulo: 'Sair', icone: 'sair', aoTocar: sair },
          {
            chave: 'excluir',
            rotulo: 'Excluir a conta',
            icone: 'lixeira',
            perigo: true,
            aoTocar: () => router.push('/excluir-conta'),
          },
        ]}
      >
        <View style={estilos.peDoMenu}>
          <LinksDosTermos aoAbrir={abrirDoMenu} />
          <FaleComAGente aoAbrir={abrirDoMenu} noMeio />
        </View>
      </Folha>
    </View>
  );
}

/** Só dos mentores: quantas perguntas das aulas dele esperam a resposta, com o caminho para responder. */
function PerguntasEsperando() {
  const consulta = useEsperandoOMentor(true);
  const n = consulta.data?.esperando;
  return (
    <View style={{ paddingHorizontal: MARGEM }}>
      <Toque accessibilityRole="link" onPress={() => router.push('/mentor')} style={estilos.doMentor}>
        <Icone nome="conversa" tamanho={26} cor={n ? cor.destaque : cor.texto2} cheio={!!n} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={estilos.rotuloDoAtalho}>Perguntas das aulas</Text>
          <Texto variante="legenda" style={n ? { color: cor.destaque } : undefined}>
            {n === undefined
              ? 'As dúvidas dos líderes nos seus conteúdos'
              : n
                ? `${contagem(n, 'pergunta espera', 'perguntas esperam')} a sua resposta`
                : 'Nenhuma esperando a sua resposta'}
          </Texto>
        </View>
        <Icone nome="direita" tamanho={18} cor={cor.texto3} />
      </Toque>
    </View>
  );
}

/** "Continuar · faltam 12 min", "Avaliação do módulo 2", "Indicado para você"… (a linha embaixo do nome). */
function detalheDoPasso(p: ProximoPasso): string {
  switch (p.tipo) {
    case 'continuar':
      return `${p.revendo ? 'Revendo' : 'Continuar'} · ${faltaTempo(p.faltam)}`;
    case 'avaliacao':
      return `Avaliação do módulo ${p.modulo.numero}`;
    case 'indicado':
      return 'Indicado para você';
    case 'diagnostico':
      return `Para o seu foco: ${p.dimensao}`;
    case 'sugestao':
      return 'O mais visto no app agora';
  }
}

/** O próximo passo, grande: a capa, o porquê, o nome e o botão que faz o passo. */
function ProximoPassoGrande({ passo: p }: { passo: ProximoPasso }) {
  const t = p.titulo;
  const { tablet } = useMedidas();
  const capa = fonteDaImagem(t.foto, 720, 16 / 9);
  const [chamada, linha, botao, destino]: [string, string, { rotulo: string; icone: NomeDoIcone }, Href] = (() => {
    const assistir: Href = { pathname: '/assistir/[id]', params: { id: t.id } };
    switch (p.tipo) {
      case 'continuar':
        return [
          p.revendo ? 'Você está revendo' : 'Continue de onde parou',
          p.aula && !umVideoSo(t)
            ? `${rotuloDaAula(t, p.aula)} · ${p.aula.nome} · ${faltaTempo(p.faltam)}`
            : faltaTempo(p.faltam, true),
          { rotulo: 'Continuar', icone: 'play' },
          assistir,
        ];
      case 'avaliacao':
        return [
          `Avaliação do módulo ${p.modulo.numero}`,
          p.melhor === null
            ? `Você assistiu ao módulo inteiro. São ${p.modulo.perguntas?.length ?? 0} perguntas; passa com 7,0.`
            : `A sua melhor nota é ${textoDaNota(p.melhor)}. Para passar, 7,0: vale a melhor tentativa.`,
          { rotulo: 'Fazer a avaliação', icone: 'avaliacoes' },
          { pathname: '/avaliacao/[id]/[modulo]', params: { id: t.id, modulo: String(p.modulo.numero) } },
        ];
      case 'indicado':
        return ['Indicado para você', t.resumo, { rotulo: 'Assistir', icone: 'play' }, assistir];
      case 'diagnostico':
        return [
          'Porque o seu diagnóstico mostrou',
          `${p.dimensao}: ${t.resumo}`,
          { rotulo: 'Assistir', icone: 'play' },
          assistir,
        ];
      case 'sugestao':
        return ['Para começar', t.resumo, { rotulo: 'Assistir', icone: 'play' }, assistir];
    }
  })();
  return (
    <View style={estilos.secao}>
      <Texto variante="fileira" accessibilityRole="header">
        Seu próximo passo
      </Texto>
      <View style={[estilos.cartao, tablet && estilos.cartaoLado]}>
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`${chamada}: ${t.nome}`}
          accessibilityHint="Abre a página do conteúdo"
          onPress={() => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } })}
          style={[estilos.capaDoPasso, tablet && estilos.capaAoLado]}
        >
          {capa ? (
            <Image
              source={capa}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition={focoDa(t.foto)}
              accessible={false}
            />
          ) : null}
          <LinearGradient
            colors={['rgba(11,26,22,0)', 'rgba(11,26,22,0.95)']}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={estilos.textoDaCapa}>
            <Texto variante="mini" style={{ color: cor.destaque, textTransform: 'uppercase' }}>
              {chamada}
            </Texto>
            <Text style={estilos.nomeDoPasso} numberOfLines={2}>
              {nomeEmPartes(t.nome)[0]}
            </Text>
          </View>
        </Toque>
        <View style={[estilos.corpoDoPasso, tablet && estilos.corpoAoLado]}>
          {p.tipo === 'continuar' ? <BarraDeProgresso fracao={p.fracao} /> : null}
          <Texto numberOfLines={3}>{linha}</Texto>
          <Botao rotulo={botao.rotulo} icone={botao.icone} aoTocar={() => router.push(destino)} cheio />
        </View>
      </View>
    </View>
  );
}

/** Os atalhos da Minha jornada (como "Downloads" e "Minha lista" no app de vídeo): Ranking, Loja, Certificados e Avaliações. */
function Atalhos({ passaram, paraFazer }: { passaram: number; paraFazer: number }) {
  const { pessoa } = useSessao();
  // O ranking e a Loja são dos líderes: quem é só mentor não tem posição nem saldo.
  const doMentor = soMentor(pessoa);
  const ranking = useRanking(!doMentor).data;
  const loja = useLoja(!doMentor).data;
  const certificados = useCertificados().data;
  const voce = ranking?.voce;
  const nCertificados = certificados?.certificados.length ?? 0;
  const doSuporte = useSituacaoDoSuporte() ?? 'Acesso, vídeo, certificado: converse com a nossa equipe';
  const { tablet } = useMedidas();
  const letraGrande = useLetraGrande() && !tablet;
  const itens: { chave: string; rotulo: string; valor: string; icone: NomeDoIcone; destino: Href }[] = [
    {
      chave: 'ranking',
      rotulo: 'Ranking',
      valor: ranking ? (voce?.posicao && voce.pontos ? `${numero(voce.posicao)}º no mês` : 'Sem pontos no mês') : '…',
      icone: 'ranking',
      destino: '/ranking',
    },
    ...(LOJA_NO_APP
      ? [
          {
            chave: 'loja',
            rotulo: 'Loja',
            valor: loja ? contagem(loja.saldo, 'crédito', 'créditos') : '…',
            icone: 'loja' as const,
            destino: '/loja' as const,
          },
        ]
      : []),
    {
      chave: 'certificados',
      rotulo: 'Certificados',
      valor: certificados
        ? nCertificados
          ? contagem(nCertificados, 'certificado', 'certificados')
          : certificados.pendentes.length
            ? `Falta pouco em ${numero(certificados.pendentes.length)}`
            : 'Nenhum ainda'
        : '…',
      icone: 'certificado',
      destino: '/certificados',
    },
    {
      chave: 'avaliacoes',
      rotulo: 'Avaliações',
      valor: paraFazer
        ? contagem(paraFazer, 'para fazer', 'para fazer')
        : passaram
          ? contagem(passaram, 'aprovada', 'aprovadas')
          : 'Nenhuma ainda',
      icone: 'avaliacoes',
      destino: '/avaliacoes',
    },
  ];
  const daPessoa = doMentor ? itens.filter((i) => i.chave !== 'ranking' && i.chave !== 'loja') : itens;
  return (
    <View style={estilos.grade}>
      {daPessoa.map((i) => (
        <Toque
          key={i.chave}
          accessibilityRole="button"
          accessibilityLabel={`${i.rotulo}: ${i.valor}`}
          onPress={() => router.push(i.destino)}
          style={[estilos.atalho, letraGrande && estilos.inteiro]}
        >
          <Icone nome={i.icone} tamanho={24} cor={cor.destaque} />
          <View style={{ flexShrink: 1, gap: 2 }}>
            <Text style={estilos.rotuloDoAtalho}>{i.rotulo}</Text>
            <Texto variante="legenda" numberOfLines={1}>
              {i.valor}
            </Texto>
          </View>
        </Toque>
      ))}
      {/* Quem precisa de ajuda não procura num menu. */}
      <Toque
        accessibilityRole="button"
        accessibilityLabel={`Suporte: ${doSuporte}`}
        onPress={() => router.push('/suporte')}
        style={[estilos.atalho, estilos.inteiro]}
      >
        <Icone nome="suporte" tamanho={24} cor={cor.destaque} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={estilos.rotuloDoAtalho}>Suporte</Text>
          <Texto variante="legenda">{doSuporte}</Texto>
        </View>
        <Icone nome="direita" tamanho={18} cor={cor.texto3} />
      </Toque>
    </View>
  );
}

/** O ritmo: o tempo de estudo das últimas 8 semanas (de segunda a domingo), em barras, e a frase do ritmo. */
function Ritmo({
  semanas,
  minutos,
  frase,
}: {
  semanas: { k: number; segunda: string; minutos: number }[];
  minutos: number;
  frase: string | null;
}) {
  const maior = Math.max(30, ...semanas.map((s) => s.minutos));
  const descricao = semanas
    .map((s) => `${s.k === 0 ? 'esta semana' : `semana de ${diaEMes(s.segunda)}`}: ${tempoPorExtenso(s.minutos)}`)
    .join('; ');
  return (
    <View style={estilos.secao}>
      <Texto variante="fileira" accessibilityRole="header">
        Seu ritmo
      </Texto>
      <View style={[estilos.cartao, { padding: esp.md, gap: esp.md }]}>
        <View>
          <Text style={estilos.numeroGrande}>{tempo(minutos)}</Text>
          <Texto variante="legenda">de estudo nas últimas 12 semanas</Texto>
        </View>
        <View style={estilos.barras} accessible accessibilityLabel={`Tempo de estudo por semana. ${descricao}.`}>
          {semanas.map((s) => (
            <View key={s.k} style={estilos.colunaDaBarra}>
              <View style={estilos.trilhoDaBarra}>
                <View
                  style={[
                    estilos.barraDoGrafico,
                    {
                      height: `${Math.max(s.minutos >= 0.5 ? 6 : 2, (s.minutos / maior) * 100)}%`,
                      backgroundColor: s.k === 0 ? cor.destaque : s.minutos >= 0.5 ? cor.texto3 : cor.linhaForte,
                    },
                  ]}
                />
              </View>
              <Text style={[estilos.dataDaBarra, s.k === 0 && { color: cor.texto }]}>
                {s.k === 0 ? 'Esta' : diaEMes(s.segunda)}
              </Text>
            </View>
          ))}
        </View>
        <Texto>
          {frase
            ? `${frase}.`
            : 'Assista a algumas aulas e o seu ritmo aparece aqui: os dias e as horas em que você mais estuda.'}
        </Texto>
      </View>
    </View>
  );
}

/** A curva do diagnóstico: a faixa, o índice e quando foi. */
function SuaCurva({ hoje }: { hoje: string }) {
  const d = useJornada().data?.diagnostico;
  const { pessoa } = useSessao();
  if (!d) return null;
  const faixa = FAIXA_NO_ESCURO[d.faixa];
  return (
    <View style={estilos.secao}>
      <Texto variante="fileira" accessibilityRole="header">
        Sua curva
      </Texto>
      <View style={[estilos.cartao, { padding: esp.md, gap: esp.xs }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: esp.sm }}>
          <Text style={[estilos.numeroGrande, { color: faixa?.cor ?? cor.texto }]}>{numero(d.pontuacao)}</Text>
          <Texto variante="legenda">de 100 no índice de movimento</Texto>
        </View>
        <Text style={[estilos.faixa, { color: faixa?.cor ?? cor.texto }]}>{d.faixaTitulo}</Text>
        <Texto>
          Diagnóstico de {dataPorExtenso(d.concluidoEm.slice(0, 10), hoje)}.
          {pessoa?.dimensaoFraca ? ` O ponto para trabalhar agora: ${pessoa.dimensaoFraca}.` : ''}
        </Texto>
      </View>
    </View>
  );
}

/** Quem vê o quê (o mesmo do site): a jornada é da pessoa. */
function QuemVe() {
  const grupos: { titulo: string; icone: NomeDoIcone; itens: string[] }[] = [
    {
      titulo: 'Só você',
      icone: 'trancado',
      itens: ['Seu horário de estudo', 'A sua Minha lista', 'Seus avisos e o resumo semanal por e-mail'],
    },
    {
      titulo: 'Você e com quem você conversa',
      icone: 'conversa',
      itens: ['As suas mensagens. A equipe só lê as que alguém escolher ao denunciar.'],
    },
    {
      titulo: 'Os outros líderes e os mentores',
      icone: 'comunidade',
      itens: [
        'O que você escreve na comunidade e o seu perfil de lá',
        'Seu nome no Top 10 do ranking. Dá para mostrar só as iniciais',
        'As perguntas que você faz nas aulas, com o seu nome só se você escolher',
      ],
    },
    {
      titulo: 'Você e a equipe da plataforma',
      icone: 'privacidade',
      itens: [
        'O seu uso do app: conteúdos, tempo, dias e horários',
        ...(DIAGNOSTICO_NO_APP ? ['O resultado do seu diagnóstico'] : []),
        'As notas e as respostas das avaliações',
        'Suas conversas com o Suporte',
      ],
    },
  ];
  return (
    <View style={[estilos.secao, { gap: esp.md }]}>
      <View style={{ gap: esp.xxs }}>
        <Texto variante="fileira" accessibilityRole="header">
          Quem vê o quê
        </Texto>
        <Texto>Sua jornada é sua: nenhuma empresa vê o seu uso do app.</Texto>
      </View>
      {grupos.map((g) => (
        <View key={g.titulo} style={{ gap: esp.xxs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp.xs }}>
            <Icone nome={g.icone} tamanho={18} cor={cor.texto2} />
            <Texto variante="corpoForte">{g.titulo}</Texto>
          </View>
          {g.itens.map((item) => (
            <Texto key={item} variante="legenda" style={{ paddingLeft: 26 }}>
              {item}
            </Texto>
          ))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', paddingLeft: MARGEM, paddingRight: esp.xxs, minHeight: 56 },
  contador: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: cor.destaque,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoDoContador: { fontFamily: fonte.textoNegrito, fontSize: 11, color: cor.sobreDestaque },
  pessoa: { flexDirection: 'row', alignItems: 'center', gap: esp.md, paddingHorizontal: MARGEM, minHeight: 72 },
  nome: { fontFamily: fonte.titulo, fontSize: 20, color: cor.texto },
  secao: { paddingHorizontal: MARGEM, gap: esp.sm },
  cartao: { backgroundColor: cor.camada, borderRadius: raio.folha, overflow: 'hidden' },
  capaDoPasso: { width: '100%', aspectRatio: 16 / 9, justifyContent: 'flex-end', backgroundColor: cor.camada2 },
  // No tablet, a capa ao lado do texto: na largura inteira ela tomava a tela toda.
  cartaoLado: { flexDirection: 'row' },
  capaAoLado: { width: '46%' },
  corpoDoPasso: { padding: esp.md, gap: esp.sm },
  corpoAoLado: { flex: 1, justifyContent: 'center', padding: esp.lg, gap: esp.md },
  textoDaCapa: { padding: esp.md, gap: esp.xxs },
  nomeDoPasso: { fontFamily: fonte.display, fontSize: 24, lineHeight: 27, color: cor.texto, letterSpacing: -0.4 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs, paddingHorizontal: MARGEM },
  // Embaixo das opções, que rolam: os Termos e o contato ficam sempre à vista.
  peDoMenu: { paddingTop: esp.xxs, borderTopWidth: 1, borderTopColor: cor.linha },
  atalho: {
    flexBasis: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 72,
    paddingHorizontal: esp.md,
    paddingVertical: esp.xs,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  inteiro: { flexBasis: '100%' },
  doMentor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.md,
    minHeight: 72,
    paddingHorizontal: esp.md,
    paddingVertical: esp.xs,
    borderRadius: raio.campo,
    backgroundColor: cor.abeto,
  },
  rotuloDoAtalho: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  numeroGrande: { fontFamily: fonte.display, fontSize: 30, lineHeight: 34, color: cor.texto, letterSpacing: -0.5 },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: esp.xs, height: 120 },
  colunaDaBarra: { flex: 1, alignItems: 'center', gap: esp.xxs, height: '100%' },
  trilhoDaBarra: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  barraDoGrafico: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  dataDaBarra: { fontFamily: fonte.textoMedio, fontSize: 11, color: cor.texto3 },
  faixa: { fontFamily: fonte.titulo, fontSize: 18, letterSpacing: -0.2 },
});
