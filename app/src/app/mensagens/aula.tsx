import { useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { mandar } from '@/api/caixa-de-saida';
import { useCatalogo } from '@/api/consultas';
import { useConversa } from '@/api/mensagens';
import {
  aulasDe,
  buscar,
  buscarAulas,
  duracao,
  emAlta,
  fotoDaAula,
  nomeEmPartes,
  rotuloDaAula,
  umVideoSo,
  type Aula,
  type Titulo,
} from '@/dominio/catalogo';
import { primeiroNomeDe } from '@/dominio/comunidade';
import { contagem, formatarTempo } from '@/dominio/formatos';
import { corpoDoTrecho, LIMITE_DA_MENSAGEM, trechoDe } from '@/dominio/mensagens';
import { Falha, tocar } from '@/ui/base';
import { CampoDeBusca } from '@/ui/mensagens/campo-de-busca';
import { CartaoDaAula } from '@/ui/mensagens/cartoes';
import { AreaDeTexto, Formulario } from '@/ui/mensagens/formulario';
import { useLarguraDaConversa } from '@/ui/mensagens/larga';
import { EscolherMinuto } from '@/ui/mensagens/minuto';
import { voltarParaAsMensagens } from '@/ui/mensagens/na-frente';
import { aulaEscolhida } from '@/ui/mensagens/passar';
import {
  AsVistasHaPouco,
  LinhaDaEscolha,
  ondeParou,
  Secao,
  segundosDaAula,
  useVistasHaPouco,
} from '@/ui/mensagens/vistas-ha-pouco';
import { cor, esp, fonte } from '@/ui/tema';
import { useVoltarDoAndroid } from '@/ui/voltar-do-android';

type Passo =
  | { em: 'conteudo' }
  | { em: 'aulas'; titulo: Titulo }
  /** aula nula: o conteúdo inteiro. */
  | { em: 'trecho'; titulo: Titulo; aula: Aula | null; veioDasAulas: boolean };

const passoAnterior = (p: Passo): Passo =>
  p.em === 'trecho' && p.veioDasAulas ? { em: 'aulas', titulo: p.titulo } : { em: 'conteudo' };

/**
 * Escolher uma aula e o minuto dela: para mandar na conversa (também um conteúdo inteiro) ou, com para=escolher, para o
 * formulário que pediu. Com conteudo e aula, a escolha já foi feita e falta só o minuto.
 */
export default function UmaAula() {
  const { codigo, para, conteudo, aula } = useLocalSearchParams<{
    codigo: string;
    para?: string;
    conteudo?: string;
    aula?: string;
  }>();
  const mandando = para !== 'escolher';
  const { data: c } = useConversa(codigo);
  const primeiro = c ? primeiroNomeDe(c.nome) : '';
  const { titulo } = useCatalogo();
  const [passo, setPasso] = useState<Passo>(() => {
    const t = conteudo ? titulo(conteudo) : undefined;
    const a = t && aulasDe(t).find((x) => x.id === aula);
    return t && a ? { em: 'trecho', titulo: t, aula: a, veioDasAulas: false } : { em: 'conteudo' };
  });
  const [busca, setBusca] = useState('');

  const noComeco = passo.em === 'conteudo';
  const voltarUm = () => {
    if (noComeco) voltarParaAsMensagens();
    else setPasso(passoAnterior);
  };
  useVoltarDoAndroid(!noComeco, () => setPasso(passoAnterior));

  function escolherConteudo(titulo: Titulo) {
    tocar();
    const aulas = aulasDe(titulo);
    if (aulas.length > 1) setPasso({ em: 'aulas', titulo });
    else setPasso({ em: 'trecho', titulo, aula: aulas[0] ?? null, veioDasAulas: false });
  }
  function escolherAula(titulo: Titulo, aula: Aula | null, veioDasAulas: boolean) {
    tocar();
    setPasso({ em: 'trecho', titulo, aula, veioDasAulas });
  }

  if (passo.em === 'trecho')
    return (
      <OTrecho
        key={`${passo.titulo.id}-${passo.aula?.id ?? ''}`}
        codigo={codigo}
        primeiro={primeiro}
        mandando={mandando}
        titulo={passo.titulo}
        aula={passo.aula}
        aoVoltar={voltarUm}
      />
    );
  if (passo.em === 'aulas')
    return (
      <Formulario key="aulas" titulo={passo.titulo.nome} seta aoFechar={voltarUm}>
        <AsAulas
          titulo={passo.titulo}
          comInteiro={mandando}
          aoEscolher={(aula) => escolherAula(passo.titulo, aula, true)}
        />
      </Formulario>
    );
  return (
    <Formulario key="conteudo" titulo={mandando ? 'Mandar uma aula' : 'Escolher a aula'}>
      <CampoDeBusca texto={busca} dica="Buscar conteúdos e aulas" aoMudar={setBusca} style={estilos.busca} />
      <OsConteudos busca={busca} aoEscolherConteudo={escolherConteudo} aoEscolherAula={escolherAula} />
    </Formulario>
  );
}

// ------------------------------------------------------------------ o conteúdo

function OsConteudos({
  busca,
  aoEscolherConteudo,
  aoEscolherAula,
}: {
  busca: string;
  aoEscolherConteudo: (t: Titulo) => void;
  aoEscolherAula: (t: Titulo, a: Aula, veioDasAulas: boolean) => void;
}) {
  const { titulos, isPending, isError, error, refetch } = useCatalogo();
  const vistas = useVistasHaPouco(5);
  const termo = useDeferredValue(busca.trim());
  if (isPending) return <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} />;
  if (isError) return <Falha mensagem={error.message} aoTentar={() => void refetch()} />;
  // Só o que tem aula entra numa conversa.
  const comAulas = titulos.filter((t) => aulasDe(t).length > 0);

  if (termo.length >= 2) {
    const aulas = buscarAulas(termo, comAulas).slice(0, 12);
    const conteudos = buscar(termo, comAulas).slice(0, 12);
    if (!aulas.length && !conteudos.length)
      return (
        <Text style={estilos.nada} accessibilityLiveRegion="polite">
          Nada com “{termo}”. Tente outra palavra.
        </Text>
      );
    return (
      <View>
        {conteudos.length ? <Secao>Conteúdos</Secao> : null}
        {conteudos.map((t) => (
          <LinhaDaEscolha
            key={t.id}
            foto={`${t.foto}?ar=16:9`}
            nome={t.nome}
            detalhe={quantoTem(t)}
            aoTocar={() => aoEscolherConteudo(t)}
          />
        ))}
        {aulas.length ? <Secao>Aulas</Secao> : null}
        {aulas.map(({ titulo: t, aula: a }) => (
          <LinhaDaEscolha
            key={`${t.id}-${a.id}`}
            foto={fotoDaAula(t, a)}
            nome={a.nome}
            detalhe={`${nomeEmPartes(t.nome)[0]} · ${rotuloDaAula(t, a)}`}
            aoTocar={() => aoEscolherAula(t, a, false)}
          />
        ))}
      </View>
    );
  }

  return (
    <View>
      {vistas.length ? <Secao>Você viu há pouco</Secao> : null}
      <AsVistasHaPouco vistas={vistas} aoEscolher={(v) => aoEscolherAula(v.titulo, v.aula, false)} />
      <Secao>Os mais vistos</Secao>
      {emAlta(comAulas, 12).map((t) => (
        <LinhaDaEscolha
          key={t.id}
          foto={`${t.foto}?ar=16:9`}
          nome={t.nome}
          detalhe={quantoTem(t)}
          aoTocar={() => aoEscolherConteudo(t)}
        />
      ))}
    </View>
  );
}

const quantoTem = (t: Titulo) => (umVideoSo(t) ? duracao(t) : contagem(aulasDe(t).length, 'aula', 'aulas'));

// ------------------------------------------------------------------ a aula

function AsAulas({
  titulo: t,
  comInteiro,
  aoEscolher,
}: {
  titulo: Titulo;
  comInteiro: boolean;
  aoEscolher: (a: Aula | null) => void;
}) {
  const modulos = (t.modulos ?? []).filter((m) => m.aulas.length);
  return (
    <View>
      {comInteiro ? (
        <LinhaDaEscolha
          foto={`${t.foto}?ar=16:9`}
          nome="O conteúdo inteiro"
          detalhe={contagem(aulasDe(t).length, 'aula', 'aulas')}
          aoTocar={() => aoEscolher(null)}
        />
      ) : null}
      {modulos.map((m) => (
        <View key={m.numero}>
          <Secao>{modulos.length > 1 ? `Módulo ${m.numero} · ${m.nome}` : 'As aulas'}</Secao>
          {m.aulas.map((a) => {
            const parou = ondeParou(t, a);
            return (
              <LinhaDaEscolha
                key={a.id}
                foto={fotoDaAula(t, a)}
                nome={a.nome}
                detalhe={[
                  modulos.length > 1 ? `Módulo ${m.numero}, aula ${a.numero}` : `Aula ${a.numero}`,
                  parou ? `parou em ${formatarTempo(parou)}` : a.minutos ? `${a.minutos} min` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                aoTocar={() => aoEscolher(a)}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ o minuto e o recado

function OTrecho({
  codigo,
  primeiro,
  mandando,
  titulo: t,
  aula: a,
  aoVoltar,
}: {
  codigo: string;
  primeiro: string;
  mandando: boolean;
  titulo: Titulo;
  aula: Aula | null;
  aoVoltar: () => void;
}) {
  const largura = Math.min(useLarguraDaConversa() - 40, 340);
  const { height } = useWindowDimensions();
  const [parou] = useState(() => (a ? ondeParou(t, a) : null));
  const [segundos, setSegundos] = useState(parou ?? 0);
  const [texto, setTexto] = useState('');
  const dura = a ? segundosDaAula(a) : 0;
  const trecho = trechoDe(t, a, segundos);
  const foi = useRef(false);

  function pronto() {
    // Dois toques seguidos: a tela ainda não fechou, e a aula iria duas vezes.
    if (foi.current) return;
    foi.current = true;
    if (mandando) {
      const recado = texto.trim();
      mandar(codigo, { tipo: 'trecho', ...corpoDoTrecho(trecho), ...(recado ? { texto: recado } : {}) }, { trecho });
      tocar(true);
    } else aulaEscolhida.deixar(trecho);
    voltarParaAsMensagens();
  }

  return (
    <Formulario
      titulo={mandando ? 'Mandar uma aula' : 'Escolher a aula'}
      seta
      aoFechar={aoVoltar}
      botao={{
        rotulo: mandando ? (primeiro ? `Mandar para ${primeiro}` : 'Mandar') : 'Usar esta aula',
        icone: mandando ? 'enviar' : 'check',
        aoTocar: pronto,
      }}
    >
      {/* Como vai aparecer na conversa: muda junto com o minuto. Numa tela baixa, a foto cede o lugar ao resto. */}
      <View style={estilos.previa} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <CartaoDaAula trecho={trecho} minha texto={null} largura={height < 640 ? Math.min(largura, 260) : largura} />
      </View>
      {a && dura > 1 ? (
        <View style={{ marginTop: 22 }}>
          <EscolherMinuto segundos={segundos} duracao={dura} parou={parou} aoMudar={setSegundos} />
        </View>
      ) : null}
      {mandando ? (
        <AreaDeTexto
          rotulo="Escreva algo"
          dica={`Se quiser: por que você lembrou de ${primeiro || 'quem vai receber'}?`}
          valor={texto}
          aoMudar={setTexto}
          limite={LIMITE_DA_MENSAGEM}
          minima={72}
          style={{ marginTop: 22 }}
        />
      ) : null}
    </Formulario>
  );
}

const estilos = StyleSheet.create({
  busca: { marginBottom: 4 },
  nada: { marginTop: 24, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  previa: { alignSelf: 'center', borderRadius: 18, overflow: 'hidden' },
});
