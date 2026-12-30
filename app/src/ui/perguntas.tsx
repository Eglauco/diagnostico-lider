import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { denunciaDe, useDenunciados } from '@/api/comunidade';
import { useMentoresComPagina } from '@/api/consultas';
import {
  alternarEuTambem,
  alternarResolveu,
  deixarRecado,
  excluirPergunta,
  falhaDe,
  mudarQuemVeONome,
} from '@/api/perguntas';
import { usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import type { Assinatura, PerguntaAoMentor, PerguntaNaFila, QuemVeONome, RespostaDaAula } from '@/api/tipos';
import type { Titulo } from '@/dominio/catalogo';
import { inicialDe, quando } from '@/dominio/comunidade';
import { contagem, numero } from '@/dominio/formatos';
import { rotaDaPaginaDoMentor } from '@/dominio/mentores';
import {
  diaDaResposta,
  esperaDesde,
  mentorDe,
  PERGUNTAS_POR_CONVERSA,
  podePerguntar,
  pontoDoVideo,
  QUEM_VE_O_NOME,
  quemVaiResponder,
  SUA_PERGUNTA,
} from '@/dominio/perguntas';
import { oQueNaoAbre } from '@/dominio/planos';

import { useAbrirPerfil } from './abrir-perfil';
import { Avatar } from './avatar';
import { Texto, tocar, Toque } from './base';
import { Dialogo } from './dialogo';
import { Folha } from './folha';
import { Icone, type NomeDoIcone } from './icones';
import { MaisDaPergunta, type PerguntaTocada } from './menu-da-pergunta';
import { Opcoes } from './opcoes';
import { mostrarPlano } from './planos/abrir';
import { RecadoDeDenuncia } from './post';
import { cor, esp, fonte, raio } from './tema';

const SEM_CONEXAO = 'Não deu para marcar agora. Confira a internet e tente de novo.';

/** Quem assina uma resposta: o mentor (a foto do cadastro dele; com aoTocar, leva à página) ou a equipe da plataforma. */
export function QuemRespondeu({
  autor,
  detalhe,
  aoTocar,
}: {
  autor: Assinatura;
  detalhe: string;
  aoTocar?: () => void;
}) {
  const conteudo = (
    <>
      {autor.tipo === 'MENTOR' ? (
        <Avatar foto={autor.foto} foco={autor.foco} inicial={inicialDe(autor.nome)} tamanho={36} fundo={cor.camada3} />
      ) : (
        <View style={estilos.daEquipe}>
          <Icone nome="comunidade" tamanho={20} cor={cor.texto2} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={estilos.nome} numberOfLines={1}>
          {autor.nome}
        </Text>
        <Text style={estilos.detalhe}>{detalhe}</Text>
      </View>
    </>
  );
  const nome = `${autor.nome}. ${detalhe}`;
  return aoTocar ? (
    <Toque
      accessibilityRole="link"
      accessibilityLabel={nome}
      accessibilityHint="Abre a página do mentor"
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={aoTocar}
      style={estilos.quem}
    >
      {conteudo}
    </Toque>
  ) : (
    <View style={estilos.quem} accessible accessibilityLabel={nome}>
      {conteudo}
    </View>
  );
}

/** Um botão pequeno das perguntas (Eu também, Resolveu minha dúvida, aos 02:14), com 48 de alvo. */
export function Pilula({
  rotulo,
  icone,
  total,
  ativa,
  desligada,
  perigo,
  doPlano,
  nomeInteiro,
  aoTocar,
}: {
  rotulo: string;
  icone: NomeDoIcone;
  total?: number;
  /** Marcada ou não (sem isto, é um botão comum). */
  ativa?: boolean;
  desligada?: boolean;
  perigo?: boolean;
  /** Leva à tela do plano pago: o cadeado vai no dourado dele. */
  doPlano?: boolean;
  nomeInteiro?: string;
  aoTocar: () => void;
}) {
  const c = perigo ? cor.erro : ativa ? cor.destaque : desligada ? cor.texto3 : cor.texto;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityState={{ selected: ativa, disabled: !!desligada }}
      accessibilityLabel={`${nomeInteiro ?? rotulo}${total ? `, ${total}` : ''}`}
      disabled={desligada}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => {
        tocar();
        aoTocar();
      }}
      style={[estilos.pilula, ativa && estilos.pilulaAtiva]}
    >
      <Icone nome={icone} tamanho={16} cor={doPlano ? cor.plano : c} negrito={ativa} cheio={doPlano} />
      <Text style={[estilos.rotuloDaPilula, { color: c }]}>
        {rotulo}
        {total ? ` ${numero(total)}` : ''}
      </Text>
    </Toque>
  );
}

/**
 * Uma pergunta da aula com a conversa inteira (o do site: pergunta-ao-mentor.ts): o texto, o ponto do vídeo, o "Eu
 * também" de quem tem a mesma dúvida, a resposta assinada com o "Resolveu minha dúvida" e o que veio no "Perguntar de
 * novo". Na sua: quem vê o seu nome (dá para mudar), "Excluir" enquanto não há resposta e "Perguntar de novo" depois
 * dela (se a aula é do plano pago e a pessoa não o tem mais, ele leva à tela do plano). Na dos outros, o ⋯ com o "Denunciar": a pergunta some para quem denunciou, com o recado no lugar. O nome de quem
 * perguntou só aparece quando a pessoa escolheu mostrar a todos.
 */
export function CartaoDaPergunta({
  pergunta: p,
  titulo,
  agora,
  mentorResponde = true,
  suaAula = false,
  marcada = false,
  onde,
  aoPonto,
  aoMenu,
}: {
  pergunta: PerguntaAoMentor;
  /** O conteúdo da aula (sem ele: a pergunta não é sobre uma, ou o catálogo ainda não chegou). */
  titulo?: Titulo | null;
  agora: number;
  /** Um mentor do conteúdo entra na plataforma; sem isso, quem responde é a equipe. */
  mentorResponde?: boolean;
  /** Quem ensina o conteúdo vê as contagens, sem marcar nada na própria aula. */
  suaAula?: boolean;
  /** A que o aviso pediu: com a borda acesa. */
  marcada?: boolean;
  /** De qual aula ela é (em Minhas perguntas). */
  onde?: ReactNode;
  /** Leva ao ponto do vídeo onde a dúvida surgiu. */
  aoPonto?: (segundos: number) => void;
  /** O ⋯ da pergunta de outra pessoa (sem isto, ele não aparece). */
  aoMenu?: (pergunta: PerguntaTocada) => void;
}) {
  const consultas = useQueryClient();
  const { pessoa } = useSessao();
  const plano = usePlano();
  const abrirPerfil = useAbrirPerfil();
  const denunciados = useDenunciados((s) => s.itens);
  const comPagina = useMentoresComPagina();
  const [falha, setFalha] = useState<string | null>(null);
  const [mudando, setMudando] = useState(false);
  const [salvando, setSalvando] = useState<QuemVeONome | null>(null);
  const [erroDoNome, setErroDoNome] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroDaExclusao, setErroDaExclusao] = useState<string | null>(null);

  const escreve = podePerguntar(pessoa);
  // Denunciada, a primeira leva junto o nome de quem perguntou e as que a continuam.
  const oculta = !!denunciaDe(denunciados, 'pergunta', p.id);
  const conversa = oculta ? [p] : [p, ...p.continuacoes];
  const podeContinuar = p.sua && escreve && conversa.length < PERGUNTAS_POR_CONVERSA;
  // Quem pergunta é quem assiste.
  const fechado = titulo?.bloqueado ? titulo : null;
  // Uma conversa particular com a equipe, de antes do Suporte: é nele que ela continua.
  const comAEquipe = p.sua && escreve && p.particular && conversa.at(-1)!.para === 'EQUIPE';
  const respostaMinha = (r: RespostaDaAula) => r.autor.tipo === 'MENTOR' && r.autor.mentor === mentorDe(pessoa)?.id;

  async function marcar(tarefa: Promise<void>) {
    setFalha(null);
    try {
      await tarefa;
    } catch (e) {
      setFalha(falhaDe(e, SEM_CONEXAO));
    }
  }

  async function mudarNome(quem: QuemVeONome) {
    if (quem === p.quemVeONome) return setMudando(false);
    setSalvando(quem);
    setErroDoNome(null);
    try {
      await mudarQuemVeONome(consultas, p.id, quem);
      setMudando(false);
    } catch (e) {
      setErroDoNome(falhaDe(e, 'Não deu para mudar agora. Confira a internet e tente de novo.'));
    } finally {
      setSalvando(null);
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setExcluindo(true);
    setErroDaExclusao(null);
    try {
      await excluirPergunta(consultas, excluir);
      // O "Pergunta enviada" no alto pode ser dela.
      deixarRecado(null);
      // A pergunta saiu da lista: este cartão já não existe (a do "de novo" sai da conversa).
      setExcluir(null);
    } catch (e) {
      setErroDaExclusao(falhaDe(e, 'Não deu para excluir agora. Confira a internet e tente de novo.'));
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <View style={[estilos.cartao, p.sua && estilos.minha, marcada && estilos.marcada]}>
      {onde}
      {p.sua ? (
        <View style={estilos.sua}>
          <Icone nome={p.quemVeONome === 'TODOS' ? 'pessoa' : 'trancado'} tamanho={16} cor={cor.texto2} />
          <Text style={estilos.textoDaSua}>
            {p.particular
              ? `Sua pergunta ${p.para === 'MENTOR' ? 'ao mentor' : 'à equipe'} · só vocês veem`
              : SUA_PERGUNTA[p.quemVeONome ?? 'NINGUEM']}
          </Text>
          {!p.particular && escreve ? (
            <Toque
              accessibilityRole="button"
              accessibilityLabel="Mudar quem vê o seu nome"
              hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
              onPress={() => {
                setErroDoNome(null);
                setMudando(true);
              }}
              style={estilos.mudar}
            >
              <Text style={estilos.textoDoMudar}>Mudar</Text>
            </Toque>
          ) : null}
        </View>
      ) : p.autor && !oculta ? (
        <Toque
          accessibilityRole="link"
          accessibilityLabel={`${p.autor.nome}. Abre o perfil`}
          onPress={() => abrirPerfil(p.autor!)}
          style={estilos.autor}
        >
          <Avatar
            foto={p.autor.foto}
            foco={p.autor.foco}
            inicial={inicialDe(p.autor.nome)}
            tamanho={28}
            fundo={p.autor.cor}
          />
          <Text style={[estilos.nome, { flexShrink: 1 }]} numberOfLines={1}>
            {p.autor.nome}
          </Text>
        </Toque>
      ) : null}

      {conversa.map((v, i) => {
        const primeira = i === 0;
        const ultima = i === conversa.length - 1;
        const r = v.resposta;
        const mentor = r?.autor.mentor;
        if (denunciaDe(denunciados, 'pergunta', v.id))
          return <RecadoDeDenuncia key={v.id} alvo="pergunta" id={v.id} style={estilos.denunciada} />;
        return (
          <View key={v.id} style={[{ gap: esp.xs }, !primeira && estilos.vez]}>
            {primeira ? null : (
              <Text style={estilos.tituloDaVez}>{p.sua ? 'Você perguntou de novo' : 'Perguntou de novo'}</Text>
            )}
            <Text style={estilos.texto} selectable>
              {v.texto}
            </Text>
            <View style={estilos.linhaDasAcoes}>
              <View style={[estilos.acoes, estilos.antesDoMenu]}>
                {v.noVideo !== null && aoPonto ? (
                  <Pilula
                    rotulo={`aos ${pontoDoVideo(v.noVideo)}`}
                    nomeInteiro={`Ver no vídeo, aos ${pontoDoVideo(v.noVideo)}`}
                    icone="play"
                    aoTocar={() => aoPonto(v.noVideo!)}
                  />
                ) : null}
                {!p.sua && primeira ? (
                  <Pilula
                    rotulo="Eu também"
                    icone={v.marquei ? 'check' : 'mais'}
                    total={v.euTambem}
                    ativa={v.marquei}
                    desligada={!escreve || suaAula}
                    aoTocar={() => void marcar(alternarEuTambem(consultas, v))}
                  />
                ) : p.sua && !r && escreve ? (
                  <Pilula
                    rotulo="Excluir"
                    icone="lixeira"
                    aoTocar={() => {
                      setErroDaExclusao(null);
                      setExcluir(v.id);
                    }}
                  />
                ) : null}
                <Text style={estilos.detalhe}>{quando(v.criadoEm, agora)}</Text>
              </View>
              {!p.sua && escreve && aoMenu ? (
                <MaisDaPergunta aoTocar={() => aoMenu({ id: v.id, autor: p.autor })} />
              ) : null}
            </View>
            {r ? (
              <View style={estilos.resposta}>
                <QuemRespondeu
                  autor={r.autor}
                  detalhe={`${r.autor.tipo === 'MENTOR' ? 'Mentor · respondeu' : 'Respondeu'} ${diaDaResposta(r.respondidaEm, agora)}`}
                  aoTocar={
                    mentor && comPagina?.has(mentor) ? () => router.push(rotaDaPaginaDoMentor(mentor)) : undefined
                  }
                />
                <Text style={estilos.texto} selectable>
                  {r.texto}
                </Text>
                <View style={estilos.acoes}>
                  {respostaMinha(r) ? null : (
                    <Pilula
                      rotulo="Resolveu minha dúvida"
                      icone={r.marquei ? 'check' : 'curtir'}
                      total={r.resolveu}
                      ativa={r.marquei}
                      desligada={!escreve || suaAula}
                      aoTocar={() => void marcar(alternarResolveu(consultas, r))}
                    />
                  )}
                  {ultima && comAEquipe ? (
                    <Pilula rotulo="Falar com o Suporte" icone="suporte" aoTocar={() => router.push('/suporte')} />
                  ) : ultima && podeContinuar ? (
                    <Pilula
                      rotulo="Perguntar de novo"
                      nomeInteiro={fechado ? `Perguntar de novo, ${oQueNaoAbre(plano)}` : undefined}
                      icone={fechado ? 'trancado' : 'conversa'}
                      doPlano={!!fechado && !!plano}
                      aoTocar={() =>
                        fechado
                          ? mostrarPlano(fechado, 'aula')
                          : router.push({ pathname: '/perguntar', params: { continua: p.id } })
                      }
                    />
                  ) : null}
                </View>
              </View>
            ) : (
              <View style={estilos.espera}>
                <Icone nome="relogio" tamanho={16} cor={cor.texto3} />
                <Text style={estilos.detalhe}>{quemVaiResponder(v, mentorResponde)}</Text>
              </View>
            )}
          </View>
        );
      })}

      {falha ? (
        <Text style={estilos.falha} role="alert">
          {falha}
        </Text>
      ) : null}

      <Folha aberta={mudando} titulo="Quem vê o seu nome?" aoFechar={() => (salvando ? undefined : setMudando(false))}>
        <View style={{ gap: esp.sm, paddingHorizontal: esp.md, paddingTop: esp.xs }}>
          <Opcoes
            rotulo="Quem vê o seu nome?"
            opcoes={QUEM_VE_O_NOME}
            escolha={p.quemVeONome ?? 'NINGUEM'}
            salvando={salvando}
            aoEscolher={(quem) => void mudarNome(quem)}
          />
          {erroDoNome ? (
            <Text style={estilos.falha} role="alert">
              {erroDoNome}
            </Text>
          ) : null}
        </View>
      </Folha>
      <Dialogo
        aberto={!!excluir}
        titulo="Excluir a sua pergunta?"
        texto={`${p.particular ? 'Ela some daqui' : 'Ela some desta aula'} e não dá para desfazer.`}
        sim="Excluir a pergunta"
        nao="Manter"
        perigo
        carregando={excluindo}
        erro={erroDaExclusao}
        aoConfirmar={() => void confirmarExclusao()}
        aoFechar={() => setExcluir(null)}
      />
    </View>
  );
}

/** Uma pergunta como o mentor vê: o texto, de quem (só se a pessoa mostra), há quanto tempo espera e a conversa antes dela. */
export function PerguntaDoLider({
  pergunta: p,
  agora,
  respondida,
}: {
  pergunta: PerguntaNaFila;
  agora: number;
  respondida: boolean;
}) {
  const [conversa, setConversa] = useState(false);
  const fatos = [
    p.autor ? `De ${p.autor.nome}` : null,
    respondida ? quando(p.criadoEm, agora) : esperaDesde(p.chegouEm, agora),
    p.euTambem ? `${contagem(p.euTambem, 'pessoa tem', 'pessoas têm')} a mesma dúvida` : null,
    p.passadaPor ? `Passada por ${p.passadaPor}` : null,
  ].filter(Boolean);
  return (
    <View style={{ gap: esp.xs }}>
      {p.antes.length ? (
        <>
          <Toque
            accessibilityRole="button"
            accessibilityState={{ expanded: conversa }}
            onPress={() => setConversa((v) => !v)}
            style={estilos.antes}
          >
            <Icone nome="conversa" tamanho={16} cor={cor.destaque} />
            <Text style={estilos.textoDoAntes}>
              {conversa ? 'Fechar a conversa' : 'A dúvida continua: ver a conversa'}
            </Text>
          </Toque>
          {conversa
            ? p.antes.map((a) => (
                <View key={a.criadoEm} style={estilos.trecho}>
                  <Texto>{a.pergunta}</Texto>
                  {a.resposta ? (
                    <Texto style={{ color: cor.texto }}>
                      <Text style={{ fontFamily: fonte.textoNegrito }}>{a.autor?.nome ?? 'Resposta'}: </Text>
                      {a.resposta}
                    </Texto>
                  ) : null}
                </View>
              ))
            : null}
        </>
      ) : null}
      <Text style={estilos.texto} selectable>
        {p.texto}
      </Text>
      <Texto variante="legenda">{fatos.join(' · ')}</Texto>
    </View>
  );
}

/** O recado no alto de uma lista ("Pergunta enviada…"), com o X. */
export function Recado({ texto, neutro, aoFechar }: { texto: string; neutro?: boolean; aoFechar: () => void }) {
  return (
    <View style={[estilos.recado, neutro && estilos.recadoNeutro]} role="status" accessibilityLiveRegion="polite">
      <Icone nome={neutro ? 'info' : 'check'} tamanho={20} cor={neutro ? cor.texto2 : cor.sucesso} negrito={!neutro} />
      <Text style={estilos.textoDoRecado}>{texto}</Text>
      <Toque accessibilityRole="button" accessibilityLabel="Fechar o recado" onPress={aoFechar} style={estilos.fechar}>
        <Icone nome="fechar" tamanho={18} cor={cor.texto2} />
      </Toque>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    gap: esp.sm,
    padding: esp.md,
    borderRadius: raio.folha,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: cor.camada,
  },
  minha: { backgroundColor: cor.camada2 },
  marcada: { borderColor: cor.destaque },
  sua: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24 },
  textoDaSua: { flex: 1, fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  mudar: { minHeight: 40, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end', marginVertical: -esp.xs },
  textoDoMudar: { fontFamily: fonte.textoForte, fontSize: 14, color: cor.destaque },
  autor: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, minHeight: 48, marginVertical: -esp.xs },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  detalhe: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto3, flexShrink: 1 },
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 24, color: cor.texto },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp.xs },
  // O ⋯ fica sempre à direita, na altura da primeira linha de botões, mesmo quando eles quebram.
  linhaDasAcoes: { flexDirection: 'row', gap: esp.xs },
  antesDoMenu: { flex: 1, minHeight: 40, alignContent: 'center' },
  /** O cartão já tem o fundo e o respiro. */
  denunciada: { padding: 0, backgroundColor: 'transparent' },
  pilula: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: esp.sm,
    borderRadius: raio.pilula,
    borderWidth: 1,
    borderColor: cor.linhaForte,
  },
  pilulaAtiva: { borderColor: cor.destaque, backgroundColor: 'rgba(63, 208, 201, 0.1)' },
  rotuloDaPilula: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18 },
  resposta: {
    gap: esp.sm,
    marginTop: esp.xxs,
    paddingLeft: esp.sm,
    borderLeftWidth: 2,
    borderLeftColor: cor.destaque,
  },
  quem: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  daEquipe: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada3,
  },
  espera: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  antes: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, marginVertical: -esp.sm },
  textoDoAntes: { fontFamily: fonte.textoForte, fontSize: 14, color: cor.destaque },
  trecho: { gap: esp.xs, paddingLeft: esp.sm, borderLeftWidth: 2, borderLeftColor: cor.linhaForte },
  vez: { paddingTop: esp.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cor.linhaForte },
  tituloDaVez: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  falha: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  recado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    paddingLeft: esp.md,
    borderRadius: raio.campo,
    backgroundColor: 'rgba(91, 227, 160, 0.12)',
  },
  recadoNeutro: { backgroundColor: cor.camada2 },
  textoDoRecado: {
    flex: 1,
    paddingVertical: esp.sm,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 20,
    color: cor.texto,
  },
  fechar: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
