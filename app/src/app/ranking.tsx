import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { api } from '@/api/cliente';
import { useRanking } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import type { Colocado, PosicaoDaPessoa, Proximo, Ranking } from '@/api/tipos';
import { contagem, numero } from '@/dominio/formatos';
import { COR_ANONIMA, corDe, letrasDoCirculo } from '@/dominio/iniciais';
import { LOJA_NO_APP } from '@/dominio/loja';
import { mentorDe, soMentor } from '@/dominio/perguntas';
import { extrato, NAO_VALE, nomeDoDia, REGRA, REGRAS } from '@/dominio/ranking';
import { Avatar } from '@/ui/avatar';
import { BarraDeProgresso, BotaoDeIcone, Botao, Chip, Falha, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { AvisoDeDemonstracao } from '@/ui/demonstracao';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useColuna, useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

type Periodo = 'mes' | 'ano';

interface Placar {
  top: Colocado[];
  voce: PosicaoDaPessoa | null;
  corte: number | null;
  proximo: Proximo | null;
  participantes: number | null;
}

const MEDALHAS = [cor.ouro, cor.prata, cor.bronze];
const capitalizar = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);

/**
 * O ranking do mês e do ano (um ranking só para todos os líderes): o Top 10, a sua posição, o que deu pontos no mês,
 * o que está perto de dar, e a chave do nome. Os pontos e as posições saem do servidor.
 */
export default function PaginaDoRanking() {
  const ranking = useRanking();
  const r = ranking.data;
  const { pessoa } = useSessao();
  // Os mentores não pontuam: veem o Top 10 como os líderes veem, sem a posição nem a chave do nome.
  const mentor = !!mentorDe(pessoa) && !pessoa?.papeis.includes('EQUIPE');
  const espacoDaBarra = useEspacoDaBarra();
  const coluna = useColuna();
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [comoFunciona, setComoFunciona] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ranking.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const placar: Placar | null = !r
    ? null
    : periodo === 'mes'
      ? { top: r.top, voce: r.voce, corte: r.corte, proximo: r.proximo, participantes: r.participantes }
      : r.anual;

  return (
    <View style={estilos.tela}>
      <Cabecalho
        titulo="Ranking"
        acao={<BotaoDeIcone icone="info" rotulo="Como o ranking funciona" aoTocar={() => setComoFunciona(true)} />}
      />
      {soMentor(pessoa) ? (
        <Vazio icone="ranking" titulo="O ranking é dos líderes" texto="Contas de mentor não pontuam nem têm posição." />
      ) : ranking.isError && !r ? (
        <Falha
          mensagem={(ranking.error as Error)?.message || 'Não deu para carregar o ranking. Confira a conexão.'}
          aoTentar={() => void ranking.refetch()}
        />
      ) : !r || !placar ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: espacoDaBarra }]}
          refreshControl={
            <RefreshControl
              refreshing={ranking.isRefetching}
              onRefresh={() => void ranking.refetch()}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        >
          <AvisoDeDemonstracao />
          <View style={estilos.periodos} accessibilityRole="tablist">
            <Chip rotulo={capitalizar(r.mes)} ativo={periodo === 'mes'} aoTocar={() => setPeriodo('mes')} />
            <Chip rotulo={String(r.anual.ano)} ativo={periodo === 'ano'} aoTocar={() => setPeriodo('ano')} />
          </View>
          {mentor ? (
            <View style={estilos.posicao}>
              <Texto>Os mentores não entram no ranking: aqui você vê o Top 10 como os líderes veem.</Texto>
            </View>
          ) : (
            <SuaPosicao r={r} placar={placar} periodo={periodo} />
          )}
          <Top r={r} placar={placar} periodo={periodo} />
          {periodo === 'mes' && !mentor ? <DoMes r={r} /> : null}
          {mentor ? null : <ChaveDoNome r={r} />}
          {LOJA_NO_APP ? (
            <>
              <View style={estilos.creditos}>
                <Icone nome="creditos" tamanho={22} cor={cor.ouro} />
                <Texto style={{ flex: 1 }}>
                  Cada {r.regras.pontosPorCredito} pontos viram 1 crédito da Loja. O ranking zera, os créditos não.
                </Texto>
              </View>
              <Botao rotulo="Ver a Loja" icone="loja" tipo="secundario" aoTocar={() => router.push('/loja')} cheio />
            </>
          ) : null}
        </ScrollView>
      )}
      {r ? <ComoFunciona r={r} aberta={comoFunciona} aoFechar={() => setComoFunciona(false)} /> : null}
    </View>
  );
}

function SuaPosicao({ r, placar, periodo }: { r: Ranking; placar: Placar; periodo: Periodo }) {
  const doPeriodo = periodo === 'mes' ? 'do mês' : 'do ano';
  const voce = placar.voce;
  if (voce && voce.posicao === null) {
    return (
      <View style={estilos.posicao}>
        <Texto>Contas da equipe não entram no ranking: aqui você vê o que os líderes veem.</Texto>
      </View>
    );
  }
  if (!voce || !voce.posicao || !voce.pontos) {
    return (
      <View style={estilos.posicao}>
        <Text style={estilos.tituloDaPosicao}>Você aparece aqui com o primeiro ponto {doPeriodo}.</Text>
        <Texto>
          Uma aula assistida até o fim vale {r.regras.aula} pontos; um conteúdo concluído, {r.regras.conteudo}.
        </Texto>
      </View>
    );
  }
  const frase = placar.proximo
    ? `Faltam ${contagem(placar.proximo.faltam, 'ponto', 'pontos')} para passar o ${placar.proximo.posicao}º lugar.`
    : voce.posicao === 1
      ? `Você lidera o ranking ${doPeriodo}.`
      : null;
  return (
    <View
      style={estilos.posicao}
      accessible
      accessibilityLabel={`Você está em ${voce.posicao}º lugar, com ${voce.pontos} pontos. ${frase ?? ''}`}
    >
      <View style={estilos.linhaDaPosicao}>
        <Text style={estilos.lugar}>{numero(voce.posicao)}º</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto variante="corpoForte">{contagem(voce.pontos, 'ponto', 'pontos')}</Texto>
          {placar.participantes ? (
            <Texto variante="legenda">entre {contagem(placar.participantes, 'líder', 'líderes')}</Texto>
          ) : null}
        </View>
      </View>
      {frase ? <Texto>{frase}</Texto> : null}
    </View>
  );
}

function Top({ r, placar, periodo }: { r: Ranking; placar: Placar; periodo: Periodo }) {
  const { pessoa } = useSessao();
  const voce = placar.voce;
  const foraDoTop = !!voce?.posicao && voce.posicao > 10 && voce.pontos > 0;
  return (
    <View style={estilos.secao}>
      <Texto variante="fileira" accessibilityRole="header">
        Top 10 {periodo === 'mes' ? `de ${r.mes}` : `de ${r.anual.ano}`}
      </Texto>
      {placar.top.length ? (
        <View style={estilos.lista}>
          {placar.top.map((c) => (
            <Linha key={`${c.posicao}-${c.nome}`} colocado={c} />
          ))}
          {foraDoTop ? (
            <>
              <Text style={estilos.reticencias} aria-hidden>
                ⋯
              </Text>
              <Linha
                colocado={{
                  posicao: voce!.posicao!,
                  nome: 'Você',
                  comNome: true,
                  pontos: voce!.pontos,
                  voce: true,
                  perfil: null,
                  foto: pessoa?.foto ?? null,
                }}
                inicial={pessoa?.inicial}
              />
              {placar.corte !== null ? (
                <Texto variante="legenda">
                  Para entrar no Top 10 faltam{' '}
                  {contagem(placar.corte - voce!.pontos + r.regras.aula, 'ponto', 'pontos')}.
                </Texto>
              ) : null}
            </>
          ) : null}
        </View>
      ) : (
        <Texto>
          Ninguém pontuou ainda {periodo === 'mes' ? 'neste mês' : 'neste ano'}. O primeiro ponto já põe você aqui.
        </Texto>
      )}
    </View>
  );
}

function Linha({ colocado: c, inicial }: { colocado: Colocado; inicial?: string }) {
  const medalha = c.posicao <= 3 ? MEDALHAS[c.posicao - 1] : null;
  const conteudo = (
    <>
      <View style={estilos.colunaDaPosicao}>
        {medalha ? (
          <Icone nome="medalha" tamanho={22} cor={medalha} cheio />
        ) : (
          <Text style={estilos.numeroDaPosicao}>{c.posicao}º</Text>
        )}
      </View>
      <Avatar
        foto={c.foto}
        inicial={inicial ?? letrasDoCirculo(c.nome)}
        tamanho={40}
        fundo={c.voce && inicial ? undefined : c.comNome ? corDe(c.nome) : COR_ANONIMA}
      />
      <View style={{ flex: 1 }}>
        <Text style={[estilos.nome, c.voce && { color: cor.destaque }]} numberOfLines={1}>
          {c.nome}
          {c.voce && c.nome !== 'Você' ? ' (você)' : ''}
        </Text>
      </View>
      <Text style={estilos.pontos}>{numero(c.pontos)}</Text>
      {c.perfil ? <Icone nome="direita" tamanho={16} cor={cor.texto3} /> : null}
    </>
  );
  const rotulo = `${c.posicao}º lugar: ${c.voce ? 'você' : c.nome}, ${c.pontos} pontos`;
  if (c.perfil) {
    return (
      <Toque
        accessibilityRole="link"
        accessibilityLabel={rotulo}
        accessibilityHint="Abre o perfil na comunidade"
        onPress={() => router.push({ pathname: '/lider/[codigo]', params: { codigo: c.perfil! } })}
        style={[estilos.linha, c.voce && estilos.linhaSua]}
      >
        {conteudo}
      </Toque>
    );
  }
  return (
    <View style={[estilos.linha, c.voce && estilos.linhaSua]} accessible accessibilityLabel={rotulo}>
      {conteudo}
    </View>
  );
}

/** O mês: o que deu pontos (as aulas do mesmo dia juntas) e o que está perto de dar. */
function DoMes({ r }: { r: Ranking }) {
  const [todas, setTodas] = useState(false);
  const linhas = useMemo(() => [...extrato(r.lancamentos)].reverse(), [r.lancamentos]);
  const mostradas = todas ? linhas : linhas.slice(0, 6);
  return (
    <>
      {r.oportunidades.length ? (
        <View style={estilos.secao}>
          <Texto variante="fileira" accessibilityRole="header">
            Perto de pontuar
          </Texto>
          {r.oportunidades.map((o) => (
            <View key={`${o.tipo}-${o.titulo}`} style={estilos.cartao}>
              <View style={estilos.linhaDoCartao}>
                <Icone nome={REGRA[o.tipo].icone} tamanho={20} cor={cor.texto2} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={estilos.nome} numberOfLines={2}>
                    {o.titulo}
                  </Text>
                  <Texto variante="legenda">{o.detalhe}</Texto>
                </View>
                <Text style={estilos.ganho}>+{numero(o.pontos)}</Text>
              </View>
              {o.progresso !== null ? <BarraDeProgresso fracao={o.progresso} /> : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={estilos.secao}>
        <Texto variante="fileira" accessibilityRole="header">
          Seus pontos em {r.mes}
        </Texto>
        {linhas.length ? (
          <View style={estilos.lista}>
            {mostradas.map((l, i) => (
              <View
                key={`${l.dia}-${l.tipo}-${l.texto}-${i}`}
                style={estilos.linha}
                accessible
                accessibilityLabel={`${nomeDoDia(l.dia, r)}: ${REGRA[l.tipo].nome}, ${l.texto}. Mais ${l.pontos} pontos`}
              >
                <Icone nome={REGRA[l.tipo].icone} tamanho={20} cor={cor.texto2} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={estilos.nome} numberOfLines={1}>
                    {l.texto}
                  </Text>
                  <Texto variante="legenda" numberOfLines={1}>
                    {[nomeDoDia(l.dia, r), l.detalhe].filter(Boolean).join(' · ')}
                  </Texto>
                </View>
                <Text style={estilos.ganho}>+{numero(l.pontos)}</Text>
              </View>
            ))}
            {linhas.length > 6 ? (
              <Botao
                rotulo={todas ? 'Mostrar menos' : `Ver tudo (${linhas.length})`}
                tipo="fantasma"
                aoTocar={() => setTodas((t) => !t)}
                cheio
              />
            ) : null}
          </View>
        ) : (
          <Texto>Nenhum ponto em {r.mes} ainda. Assista a uma aula até o fim e ela aparece aqui.</Texto>
        )}
      </View>
    </>
  );
}

/** A chave do nome: ligada, "Clara S." com o link para o perfil; desligada, só as iniciais. */
function ChaveDoNome({ r }: { r: Ranking }) {
  const consultas = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function trocar(mostrar: boolean) {
    setErro(null);
    setSalvando(true);
    tocar();
    consultas.setQueryData<Ranking>(['ranking'], (atual) => (atual ? { ...atual, mostrarNome: mostrar } : atual));
    try {
      await api('/api/portal/ranking/nome', { metodo: 'PUT', corpo: { mostrar } });
      void consultas.invalidateQueries({ queryKey: ['ranking'] });
    } catch {
      consultas.setQueryData<Ranking>(['ranking'], (atual) => (atual ? { ...atual, mostrarNome: !mostrar } : atual));
      setErro('Não deu para guardar agora. Confira a conexão e tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={estilos.cartao}>
      <View style={estilos.linhaDoCartao}>
        <Text style={[estilos.nome, { flex: 1 }]} nativeID="rotulo-nome-no-ranking">
          Mostrar meu nome no ranking
        </Text>
        <Switch
          value={r.mostrarNome}
          onValueChange={(v) => void trocar(v)}
          disabled={salvando}
          accessibilityLabel="Mostrar meu nome no ranking"
          trackColor={{ false: cor.camada3, true: cor.destaque }}
          thumbColor="#fff"
        />
      </View>
      <Texto variante="legenda">
        Ligado, aparece &quot;Clara S.&quot;, com o link para o seu perfil na comunidade. Desligado, você continua no
        ranking, mas só com as iniciais: &quot;C. S.&quot;.
      </Texto>
      {erro ? (
        <Text style={estilos.erro} role="alert">
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

function ComoFunciona({ r, aberta, aoFechar }: { r: Ranking; aberta: boolean; aoFechar: () => void }) {
  return (
    <Folha aberta={aberta} titulo="Como o ranking funciona" aoFechar={aoFechar}>
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={estilos.como}>
        <Texto>Os pontos premiam o que você conclui, não o tempo de tela. Tudo é calculado pelo app.</Texto>
        <Texto variante="corpoForte" accessibilityRole="header">
          O que vale pontos
        </Texto>
        {REGRAS.map((regra) => (
          <View key={regra.tipo} style={estilos.linhaDoCartao}>
            <Icone nome={regra.icone} tamanho={20} cor={cor.texto2} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={estilos.nome}>{regra.nome}</Text>
              <Texto variante="legenda">
                {regra.como}
                {regra.tipo === 'aula'
                  ? ` Até ${r.regras.aulasPorDia} aulas por dia.`
                  : regra.limite
                    ? ` ${regra.limite}`
                    : ''}
              </Texto>
            </View>
            <Text style={estilos.ganho}>+{r.regras[regra.tipo]}</Text>
          </View>
        ))}
        <Texto variante="corpoForte" accessibilityRole="header">
          O que não vale
        </Texto>
        {NAO_VALE.map((t) => (
          <Texto key={t} variante="legenda">
            • {t}
          </Texto>
        ))}
        <Texto variante="corpoForte" accessibilityRole="header">
          Quando recomeça
        </Texto>
        <Texto variante="legenda">
          O ranking do mês fecha no último dia, às 23h59 de Brasília, e todos começam do zero. O do ano vai de 1º de
          janeiro a 31 de dezembro.
        </Texto>
        <Texto variante="legenda">Empate: com os mesmos pontos, fica na frente quem chegou a eles primeiro.</Texto>
        {LOJA_NO_APP ? (
          <>
            <Texto variante="corpoForte" accessibilityRole="header">
              E os créditos?
            </Texto>
            <Texto variante="legenda">
              Cada {r.regras.pontosPorCredito} pontos viram 1 crédito da Loja. O ranking zera, os créditos não.
            </Texto>
          </>
        ) : null}
        <Botao rotulo="Entendi" aoTocar={aoFechar} cheio />
      </ScrollView>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { paddingHorizontal: MARGEM, gap: esp.lg },
  periodos: { flexDirection: 'row', gap: esp.xs },
  posicao: { gap: esp.sm, padding: esp.md, borderRadius: raio.campo, backgroundColor: cor.camada2 },
  tituloDaPosicao: { fontFamily: fonte.titulo, fontSize: 18, lineHeight: 23, color: cor.texto },
  linhaDaPosicao: { flexDirection: 'row', alignItems: 'center', gap: esp.md },
  lugar: { fontFamily: fonte.display, fontSize: 48, lineHeight: 52, color: cor.destaque, letterSpacing: -1 },
  secao: { gap: esp.sm },
  lista: { gap: 2 },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    paddingHorizontal: esp.sm,
    paddingVertical: esp.xs,
    borderRadius: raio.campo,
  },
  linhaSua: { backgroundColor: cor.camada2 },
  colunaDaPosicao: { width: 28, alignItems: 'center' },
  numeroDaPosicao: { fontFamily: fonte.textoNegrito, fontSize: 15, color: cor.texto2 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  pontos: { fontFamily: fonte.textoNegrito, fontSize: 15, color: cor.texto, fontVariant: ['tabular-nums'] },
  reticencias: { textAlign: 'center', color: cor.texto3, fontSize: 18, lineHeight: 20 },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.campo, backgroundColor: cor.camada },
  linhaDoCartao: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  ganho: { fontFamily: fonte.textoNegrito, fontSize: 15, color: cor.sucesso, fontVariant: ['tabular-nums'] },
  creditos: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro },
  como: { gap: esp.sm, paddingBottom: esp.md },
});
