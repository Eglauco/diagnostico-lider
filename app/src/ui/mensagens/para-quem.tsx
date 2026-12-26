import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ErroDaApi } from '@/api/cliente';
import { mandarJa } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { normalizar } from '@/dominio/catalogo';
import {
  comPonto,
  corpoDoTrecho,
  juntarNomes,
  nomesCurtos,
  PESSOAS_POR_VEZ,
  type ItemDaLista,
  type Trecho,
} from '@/dominio/mensagens';
import { tocar, Toque } from '@/ui/base';
import { LARGURA_DA_FOLHA } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

import { CampoDeBusca } from './campo-de-busca';
import { useChaveDoEnvio } from './chave-do-envio';
import { AvatarDe } from './quem';

/** Com mais conversas que isto, aparece a busca pelo nome. */
const SEM_BUSCA = 8;

/** As pessoas na ordem em que estavam ao abrir: uma mensagem que chega agora não troca os rostos de lugar embaixo do dedo. */
export function useNaOrdemDeAgora(itens: ItemDaLista[]): ItemDaLista[] {
  const [ordem, setOrdem] = useState<string[]>([]);
  const novas = itens.filter((i) => !ordem.includes(i.codigo));
  if (novas.length) setOrdem([...ordem, ...novas.map((i) => i.codigo)]);
  return ordem.flatMap((codigo) => itens.find((i) => i.codigo === codigo) ?? []);
}

/**
 * A mesma aula (ou conteúdo) para uma ou mais conversas, com um recado só: quem foi escolhido, o envio e o que não deu. Quem
 * já recebeu sai da escolha: tentar de novo é só para quem faltou.
 */
export function useMandarPara(pessoas: ItemDaLista[]) {
  const consultas = useQueryClient();
  const envio = useChaveDoEnvio();
  const [codigos, setCodigos] = useState<string[]>([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const nomes = nomesCurtos(pessoas);
  const nomeDe = (i: ItemDaLista) => nomes.get(i.codigo) ?? i.nome;
  const escolhidas = pessoas.filter((i) => codigos.includes(i.codigo));
  const uma = escolhidas.length === 1 ? nomeDe(escolhidas[0]) : null;

  function escolher(codigo: string) {
    if (!codigos.includes(codigo) && escolhidas.length >= PESSOAS_POR_VEZ) {
      setErro(`Dá para mandar para até ${PESSOAS_POR_VEZ} pessoas por vez.`);
      return;
    }
    tocar();
    setErro(null);
    // Sobre a escolha mais nova: dois toques seguidos, em rostos diferentes, valem os dois.
    setCodigos((atuais) => (atuais.includes(codigo) ? atuais.filter((c) => c !== codigo) : [...atuais, codigo]));
  }

  /** Foi para todos: devolve quem recebeu. Se faltou alguém, nulo, com o motivo em erro. */
  async function mandar(trecho: Trecho): Promise<ItemDaLista[] | null> {
    const recado = texto.trim();
    const corpo = { tipo: 'trecho' as const, ...corpoDoTrecho(trecho), ...(recado ? { texto: recado } : {}) };
    setEnviando(true);
    setErro(null);
    // Para quem também conta: cada conversa recebe a própria mensagem, com a própria chave.
    const respostas = await Promise.allSettled(
      escolhidas.map((i) =>
        mandarJa(consultas, i.codigo, { chave: envio.chave({ para: i.codigo, ...corpo }), ...corpo }),
      ),
    );
    const falha = respostas.find((r) => r.status === 'rejected');
    if (!falha) {
      tocar(true);
      return escolhidas;
    }
    const foram = escolhidas.filter((_, n) => respostas[n].status === 'fulfilled');
    const faltam = escolhidas.filter((_, n) => respostas[n].status === 'rejected');
    setCodigos(faltam.map((i) => i.codigo));
    if (foram.length) {
      const resto = `Para ${juntarNomes(faltam.map(nomeDe))} não deu agora. Confira a internet e tente de novo.`;
      // Sem internet, a frase de sempre não diria quem ficou sem receber.
      const semInternet = falha.reason instanceof ErroDaApi && falha.reason.status === 0;
      const motivo = semInternet ? resto : falhaDe(falha.reason, resto);
      setErro(`${comPonto(`Enviado para ${juntarNomes(foram.map(nomeDe))}`)} ${motivo}`);
    } else {
      setErro(falhaDe(falha.reason, 'Não deu para mandar agora. Confira a internet e tente de novo.'));
    }
    setEnviando(false);
    return null;
  }

  return {
    escolhidas,
    escolher,
    /** "Renata" ou "3 pessoas"; nulo enquanto ninguém foi escolhido. */
    quem: uma ?? (escolhidas.length ? `${escolhidas.length} pessoas` : null),
    texto,
    setTexto,
    dica:
      escolhidas.length > 1
        ? 'Se quiser: por que vale a pena ver?'
        : `Se quiser: por que você lembrou de ${uma ?? 'quem vai receber'}?`,
    enviando,
    erro,
    mandar,
  };
}

const LADO = 60;
/** De um rosto ao outro, quando todos cabem e no mínimo, quando não. */
const PASSO = 84;
const PASSO_MINIMO = 74;

/** De um rosto ao outro. Se nem todos cabem, o seguinte aparece cortado ao meio: dá para ver que há mais gente ali. */
function passoDosRostos(largura: number, recuo: number, quantos: number): number {
  if (recuo * 2 + LADO + (quantos - 1) * PASSO <= largura) return PASSO;
  const ateOMeio = largura - recuo - LADO / 2;
  return ateOMeio / Math.floor(ateOMeio / PASSO_MINIMO);
}

/** Os rostos de quem já conversa com a pessoa, numa fileira de ponta a ponta da folha: um toque escolhe, outro desfaz. */
export function ParaQuem({
  pessoas,
  escolhidas,
  rotulo,
  recuo,
  desligado,
  aoEscolher,
}: {
  pessoas: ItemDaLista[];
  escolhidas: ItemDaLista[];
  /** O nome da fileira para o leitor de tela. */
  rotulo: string;
  /** A margem de quem chama: a fileira passa por cima dela e vai até a borda. */
  recuo: number;
  desligado?: boolean;
  aoEscolher: (codigo: string) => void;
}) {
  const [procura, setProcura] = useState('');
  const nomes = nomesCurtos(pessoas);
  const passo = passoDosRostos(Math.min(useWindowDimensions().width, LARGURA_DA_FOLHA), recuo, pessoas.length);
  const termo = normalizar(procura);
  const achadas = termo ? pessoas.filter((i) => normalizar(i.nome).includes(termo)) : pessoas;
  return (
    <>
      {pessoas.length > SEM_BUSCA ? (
        <CampoDeBusca texto={procura} dica="Procurar pelo nome" aoMudar={setProcura} style={estilos.busca} />
      ) : null}
      {achadas.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={[estilos.fileira, { marginHorizontal: -recuo }]}
          contentContainerStyle={{ paddingHorizontal: recuo - (passo - LADO) / 2 }}
          accessibilityLabel={rotulo}
        >
          {achadas.map((i) => (
            <Rosto
              key={i.codigo}
              item={i}
              nome={nomes.get(i.codigo) ?? i.nome}
              largura={passo}
              escolhido={escolhidas.some((e) => e.codigo === i.codigo)}
              desligado={desligado}
              aoTocar={() => aoEscolher(i.codigo)}
            />
          ))}
        </ScrollView>
      ) : (
        <Text style={estilos.ninguem} accessibilityLiveRegion="polite">
          Nenhuma conversa com esse nome.
        </Text>
      )}
    </>
  );
}

/** O mesmo lugar dos rostos enquanto a lista chega: nada pula quando eles aparecem. */
export function EsqueletoDosRostos() {
  return (
    <View style={[estilos.fileira, estilos.esperando]} accessible accessibilityLabel="Abrindo as conversas">
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[estilos.rosto, { width: PASSO }]} aria-hidden>
          <View style={estilos.anel}>
            <View style={estilos.bola} />
          </View>
          <View style={estilos.traco} />
        </View>
      ))}
    </View>
  );
}

function Rosto({
  item: i,
  nome,
  largura,
  escolhido,
  desligado,
  aoTocar,
}: {
  item: ItemDaLista;
  nome: string;
  largura: number;
  escolhido: boolean;
  desligado?: boolean;
  aoTocar: () => void;
}) {
  return (
    <Toque
      accessibilityRole="checkbox"
      accessibilityLabel={i.nome}
      accessibilityState={{ checked: escolhido, disabled: !!desligado }}
      aria-checked={escolhido}
      disabled={desligado}
      onPress={aoTocar}
      style={[estilos.rosto, { width: largura }]}
    >
      <View style={[estilos.anel, escolhido && { borderColor: cor.destaque }]}>
        <AvatarDe pessoa={i.pessoa} tamanho={LADO} />
        {escolhido ? (
          <View style={estilos.marca}>
            <Icone nome="check" tamanho={15} cor={cor.sobreDestaque} negrito />
          </View>
        ) : null}
      </View>
      {/* Uma palavra por linha: numa só, "Carlos Mota" e "Carlos Mendes" seriam cortados iguais. */}
      <Text
        style={[estilos.nome, escolhido && { color: cor.texto, fontFamily: fonte.textoForte }]}
        numberOfLines={nome.includes(' ') ? 2 : 1}
      >
        {nome.replace(' ', '\n')}
      </Text>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  // Dentro da folha, que é mais clara que a tela.
  busca: { marginTop: 10, backgroundColor: cor.camada },
  fileira: { marginTop: 10 },
  rosto: { alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 2 },
  esperando: { flexDirection: 'row', marginLeft: (LADO - PASSO) / 2, overflow: 'hidden' },
  anel: { padding: 3, borderRadius: 36, borderWidth: 2, borderColor: 'transparent' },
  marca: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: cor.camada2,
    backgroundColor: cor.destaque,
  },
  nome: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2, textAlign: 'center' },
  ninguem: { marginTop: 14, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  bola: { width: LADO, height: LADO, borderRadius: LADO / 2, backgroundColor: cor.camada3 },
  traco: { width: 44, height: 10, marginVertical: 4, borderRadius: 5, backgroundColor: cor.camada3 },
});
