import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ErroDaApi } from '@/api/cliente';
import { usePerfil } from '@/api/consultas';
import { useAjustesDasMensagens } from '@/api/mensagens';
import { usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import type { Perfil, PerfilSalvo } from '@/api/tipos';
import { escolherFoto, prepararFoto, type OrigemDaFoto } from '@/dominio/foto-do-perfil';
import { cadastroDeMentor } from '@/dominio/perguntas';
import { temMeuPlano } from '@/dominio/planos';
import { formatarTelefone, problemaTelefone } from '@/dominio/telefone';
import { Avatar } from '@/ui/avatar';
import { Botao, Falha, Texto, tocar, Toque } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Campo } from '@/ui/campo';
import { FaleComAGente } from '@/ui/contato';
import { EtiquetaDeDemonstracao } from '@/ui/demonstracao';
import { Folha, type ItemDaFolha } from '@/ui/folha';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { useMensagensNoAr } from '@/ui/mensagens/icone';
import { RolagemDeCampos } from '@/ui/rolagem';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';
import { LinksDosTermos } from '@/ui/termos';

const NOME_MAXIMO = 120;
const SENHA_MINIMA = 8;
const SEM_CONEXAO = 'Não deu para salvar agora. Confira a conexão e tente de novo.';

/**
 * Meu perfil: a foto (a câmera ou a galeria, recortada no aparelho e enviada em 128 e 480 px), o nome e o WhatsApp,
 * e a troca de senha. O mesmo do site, com o teclado certo em cada campo.
 */
export default function MeuPerfil() {
  const perfil = usePerfil();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Meu perfil" />
      {perfil.isError && !perfil.data ? (
        <Falha
          mensagem="Não deu para carregar o seu perfil agora. Confira a conexão e tente de novo."
          aoTentar={() => void perfil.refetch()}
        />
      ) : !perfil.data ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <RolagemDeCampos
          contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xxl }]}
        >
          <FotoDoPerfil perfil={perfil.data} />
          {/* A chave refaz o formulário quando o salvo muda (salvou aqui ou recarregou). */}
          <DadosDoPerfil key={`${perfil.data.nome}|${perfil.data.whatsapp}`} perfil={perfil.data} />
          <SenhaDoPerfil />
          <View style={estilos.leva}>
            <PlanoDoPerfil />
            <MensagensDoPerfil />
            <LevaA
              icone="sino"
              nome="Avisos no celular"
              dica="Escolha o que o app avisa neste celular"
              aoTocar={() => router.push('/avisos-no-celular')}
            />
          </View>
          <View>
            <FaleComAGente noMeio />
            <LinksDosTermos />
            <Toque
              accessibilityRole="link"
              accessibilityHint="Abre a tela para excluir a sua conta e os seus dados"
              onPress={() => router.push('/excluir-conta')}
              style={estilos.excluir}
            >
              <Icone nome="lixeira" tamanho={18} cor={cor.erro} />
              <Text style={estilos.textoDoExcluir}>Excluir a conta</Text>
            </Toque>
          </View>
        </RolagemDeCampos>
      )}
    </View>
  );
}

/** O plano da pessoa, com o caminho para a tela dele. */
function PlanoDoPerfil() {
  const plano = usePlano();
  if (!plano || !temMeuPlano(plano)) return null;
  return (
    <LevaA
      icone="cartao"
      nome="Meu plano"
      frase={plano.nome}
      dica="Abre o que o seu plano inclui, as cobranças e o cancelamento"
      aoTocar={() => router.push('/meu-plano')}
    />
  );
}

/** Uma linha que leva a outra tela de ajustes. */
function LevaA({
  icone,
  nome,
  frase,
  dica,
  aoTocar,
}: {
  icone: NomeDoIcone;
  nome: string;
  frase?: string;
  dica: string;
  aoTocar: () => void;
}) {
  return (
    <Toque accessibilityRole="link" accessibilityHint={dica} onPress={aoTocar} style={estilos.avisos}>
      <Icone nome={icone} tamanho={22} cor={cor.texto2} />
      <View style={{ flex: 1 }}>
        <Text style={estilos.textoDosAvisos}>{nome}</Text>
        {frase ? <Texto variante="legenda">{frase}</Texto> : null}
      </View>
      <Icone nome="direita" tamanho={18} cor={cor.texto3} />
    </Toque>
  );
}

/** As mensagens no Meu perfil: como estão e o caminho para os ajustes. Quem não tem mensagens não vê. */
function MensagensDoPerfil() {
  const noAr = useMensagensNoAr();
  const { data: ajustes } = useAjustesDasMensagens(noAr);
  if (!noAr) return null;
  const { ligadas } = ajustes ?? {};
  return (
    <LevaA
      icone="conversa"
      nome="Mensagens"
      frase={
        ligadas === true
          ? 'Ligadas: os outros líderes podem falar com você.'
          : ligadas === false
            ? 'Desligadas: ninguém manda mensagem para você.'
            : 'Converse em particular com outros líderes.'
      }
      dica="Abre os ajustes das mensagens"
      aoTocar={() => router.push(ligadas === null ? '/mensagens' : '/mensagens/ajustes')}
    />
  );
}

/** Depois de salvar: o perfil novo no cache e a pessoa da sessão (o nome e a foto do topo e da barra). */
function useGuardarPerfil() {
  const consultas = useQueryClient();
  const { atualizar } = useSessao();
  return (salvo: PerfilSalvo) => {
    consultas.setQueryData(['perfil'], salvo.perfil);
    void atualizar().catch(() => undefined);
  };
}

function FotoDoPerfil({ perfil }: { perfil: Perfil }) {
  const { pessoa } = useSessao();
  const guardar = useGuardarPerfil();
  const [menu, setMenu] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [status, setStatus] = useState<{ texto: string; erro: boolean } | null>(null);

  async function trocar(origem: OrigemDaFoto) {
    setMenu(false);
    setStatus(null);
    try {
      const foto = await escolherFoto(origem);
      if (!foto) return;
      setEnviando(true);
      const formulario = await prepararFoto(foto);
      guardar(await api<PerfilSalvo>('/api/portal/perfil/foto', { metodo: 'PUT', formulario }));
      tocar(true);
      setStatus({ texto: 'Foto nova salva.', erro: false });
    } catch (e) {
      setStatus({ texto: e instanceof Error && e.message ? e.message : SEM_CONEXAO, erro: true });
    } finally {
      setEnviando(false);
    }
  }

  async function tirar() {
    setMenu(false);
    setStatus(null);
    setEnviando(true);
    try {
      guardar(await api<PerfilSalvo>('/api/portal/perfil/foto', { metodo: 'DELETE' }));
      setStatus({ texto: 'A foto saiu. No lugar dela fica a sua inicial.', erro: false });
    } catch (e) {
      setStatus({ texto: e instanceof Error && e.message ? e.message : SEM_CONEXAO, erro: true });
    } finally {
      setEnviando(false);
    }
  }

  const itens: ItemDaFolha[] = [
    ...(Platform.OS === 'web'
      ? []
      : [
          { chave: 'camera', rotulo: 'Tirar uma foto', icone: 'camera' as const, aoTocar: () => void trocar('camera') },
        ]),
    { chave: 'galeria', rotulo: 'Escolher da galeria', icone: 'imagem', aoTocar: () => void trocar('galeria') },
    ...(perfil.foto
      ? [
          {
            chave: 'tirar',
            rotulo: 'Tirar a foto',
            icone: 'lixeira' as const,
            aoTocar: () => void tirar(),
            perigo: true,
          },
        ]
      : []),
  ];

  return (
    <View style={estilos.foto}>
      <EtiquetaDeDemonstracao style={{ alignSelf: 'center' }} />
      <Toque
        accessibilityRole="button"
        accessibilityLabel={perfil.foto ? 'Trocar a foto' : 'Pôr uma foto'}
        accessibilityState={{ busy: enviando }}
        disabled={enviando}
        onPress={() => setMenu(true)}
        style={estilos.areaDaFoto}
      >
        <Avatar foto={perfil.foto?.grande} inicial={pessoa?.inicial ?? perfil.nome} tamanho={112} />
        {enviando ? (
          <View style={estilos.enviando}>
            <ActivityIndicator color="#fff" />
          </View>
        ) : (
          <View style={estilos.lapis}>
            <Icone nome="camera" tamanho={18} cor={cor.sobreDestaque} />
          </View>
        )}
      </Toque>
      <Botao
        rotulo={perfil.foto ? 'Trocar a foto' : 'Pôr uma foto'}
        tipo="fantasma"
        aoTocar={() => setMenu(true)}
        desligado={enviando}
      />
      {status ? (
        <Text
          style={[estilos.status, { color: status.erro ? cor.erro : cor.sucesso }]}
          accessibilityLiveRegion="polite"
          role={status.erro ? 'alert' : 'status'}
        >
          {status.texto}
        </Text>
      ) : (
        <Texto variante="legenda" style={{ textAlign: 'center' }}>
          {cadastroDeMentor(pessoa)
            ? 'Ela aparece só para você, no app. Nas respostas e na comunidade fica a foto do seu cadastro de mentor: para mudar, fale com o Suporte.'
            : 'A foto aparece no seu perfil da comunidade e no ranking.'}
        </Texto>
      )}
      <Folha aberta={menu} titulo="Foto do perfil" itens={itens} aoFechar={() => setMenu(false)} />
    </View>
  );
}

type CampoDosDados = 'nome' | 'whatsapp';

function DadosDoPerfil({ perfil }: { perfil: Perfil }) {
  const guardar = useGuardarPerfil();
  const mentor = cadastroDeMentor(useSessao().pessoa);
  const [nome, setNome] = useState(perfil.nome);
  const [whatsapp, setWhatsapp] = useState(formatarTelefone(perfil.whatsapp ?? ''));
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [doServidor, setDoServidor] = useState<Partial<Record<CampoDosDados, string>>>({});
  const [status, setStatus] = useState<{ texto: string; erro: boolean } | null>(null);
  const campoDoWhatsapp = useRef<ComponentRef<typeof TextInput>>(null);

  const nomeLimpo = nome.trim().replace(/\s+/g, ' ');
  const erros: Record<CampoDosDados, string | null> = {
    nome:
      doServidor.nome ??
      (tentou
        ? nomeLimpo.length < 2
          ? 'Digite o seu nome.'
          : nomeLimpo.length > NOME_MAXIMO
            ? `O nome pode ter até ${NOME_MAXIMO} letras.`
            : null
        : null),
    whatsapp: doServidor.whatsapp ?? problemaTelefone(whatsapp, !tentou),
  };
  const ajudaDoWhatsapp =
    perfil.whatsappSugerido && formatarTelefone(perfil.whatsapp ?? '') === whatsapp
      ? 'O número que você informou no diagnóstico. Confira e salve.'
      : 'Com DDD, como (11) 98765-4321.';

  function editou(campo: CampoDosDados) {
    if (doServidor[campo]) setDoServidor(({ [campo]: _, ...resto }) => resto);
    setStatus(null);
  }

  async function salvar() {
    if (salvando) return;
    setTentou(true);
    setStatus(null);
    const problemaDoNome = nomeLimpo.length < 2 || nomeLimpo.length > NOME_MAXIMO;
    if (problemaDoNome || problemaTelefone(whatsapp)) return;
    setSalvando(true);
    try {
      guardar(await api<PerfilSalvo>('/api/portal/perfil', { metodo: 'PUT', corpo: { nome: nomeLimpo, whatsapp } }));
      setTentou(false);
      tocar(true);
      setStatus({ texto: 'Dados salvos.', erro: false });
    } catch (e) {
      const campo = e instanceof ErroDaApi ? e.campo : undefined;
      if (campo === 'nome' || campo === 'whatsapp') {
        setDoServidor({ [campo]: (e as Error).message });
      } else {
        setStatus({ texto: e instanceof ErroDaApi && e.status ? e.message : SEM_CONEXAO, erro: true });
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={estilos.cartao}>
      <Texto variante="fileira" accessibilityRole="header">
        Seus dados
      </Texto>
      <Campo
        rotulo="Nome"
        value={nome}
        onChangeText={(v) => {
          setNome(v);
          editou('nome');
        }}
        erro={erros.nome}
        ajuda={
          mentor
            ? `É como o app chama você. Nas respostas e na comunidade aparece ${mentor.nome}, do seu cadastro de mentor: para mudar, fale com o Suporte.`
            : 'É como o app chama você. O nome dos certificados fica em Certificados.'
        }
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={NOME_MAXIMO + 20}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => campoDoWhatsapp.current?.focus()}
      />
      <Campo
        ref={campoDoWhatsapp}
        rotulo="WhatsApp"
        value={whatsapp}
        onChangeText={(v) => {
          setWhatsapp(formatarTelefone(v));
          editou('whatsapp');
        }}
        erro={erros.whatsapp}
        ajuda={ajudaDoWhatsapp}
        placeholder="(11) 98765-4321"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={16}
        returnKeyType="done"
        onSubmitEditing={() => void salvar()}
      />
      <View style={estilos.linhaDoEmail}>
        <Texto variante="mini">E-mail de entrar</Texto>
        <Text style={estilos.email} selectable>
          {perfil.email}
        </Text>
      </View>
      <Botao rotulo="Salvar os dados" aoTocar={() => void salvar()} carregando={salvando} cheio />
      {status ? (
        <Text
          style={[estilos.status, { color: status.erro ? cor.erro : cor.sucesso }]}
          accessibilityLiveRegion="polite"
          role={status.erro ? 'alert' : 'status'}
        >
          {status.texto}
        </Text>
      ) : null}
      <View style={estilos.quem}>
        <Icone nome="trancado" tamanho={16} cor={cor.texto3} />
        <Texto variante="legenda" style={{ flex: 1 }}>
          Seu WhatsApp não aparece para os outros líderes.
        </Texto>
      </View>
    </View>
  );
}

type CampoDaSenha = 'senhaAtual' | 'novaSenha';

function SenhaDoPerfil() {
  const { atualizar } = useSessao();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [tentou, setTentou] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [doServidor, setDoServidor] = useState<Partial<Record<CampoDaSenha, string>>>({});
  const [status, setStatus] = useState<{ texto: string; erro: boolean } | null>(null);
  const campoDaNova = useRef<ComponentRef<typeof TextInput>>(null);

  const erros: Record<CampoDaSenha, string | null> = {
    senhaAtual: doServidor.senhaAtual ?? (tentou && !atual ? 'Digite a sua senha atual.' : null),
    novaSenha:
      doServidor.novaSenha ??
      (!tentou
        ? null
        : !nova
          ? `Crie a senha nova, com pelo menos ${SENHA_MINIMA} caracteres.`
          : nova.length < SENHA_MINIMA
            ? `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`
            : nova === atual
              ? 'A senha nova precisa ser diferente da atual.'
              : null),
  };

  function editou(campo: CampoDaSenha) {
    if (doServidor[campo]) setDoServidor(({ [campo]: _, ...resto }) => resto);
    setStatus(null);
  }

  async function trocar() {
    if (trocando) return;
    setTentou(true);
    setStatus(null);
    if (!atual || nova.length < SENHA_MINIMA || nova === atual) return;
    setTrocando(true);
    try {
      // O servidor devolve um acesso novo para este aparelho (no cabeçalho, que o cliente guarda no cofre).
      await api('/api/portal/perfil/senha', { metodo: 'PUT', corpo: { senhaAtual: atual, novaSenha: nova } });
      setAtual('');
      setNova('');
      setTentou(false);
      tocar(true);
      setStatus({
        texto: 'Senha trocada. Os outros aparelhos saíram da sua conta; este continua conectado.',
        erro: false,
      });
      void atualizar().catch(() => undefined);
    } catch (e) {
      const campo = e instanceof ErroDaApi ? e.campo : undefined;
      if (campo === 'senhaAtual' || campo === 'novaSenha') {
        setDoServidor({ [campo]: (e as Error).message });
      } else {
        setStatus({
          texto:
            e instanceof ErroDaApi && e.status
              ? e.message
              : 'Não deu para trocar a senha agora. Confira a conexão e tente de novo.',
          erro: true,
        });
      }
    } finally {
      setTrocando(false);
    }
  }

  return (
    <View style={estilos.cartao}>
      <Texto variante="fileira" accessibilityRole="header">
        Senha
      </Texto>
      <Campo
        rotulo="Senha atual"
        senha
        value={atual}
        onChangeText={(v) => {
          setAtual(v);
          editou('senhaAtual');
        }}
        erro={erros.senhaAtual}
        autoComplete="current-password"
        textContentType="password"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => campoDaNova.current?.focus()}
      />
      <Campo
        ref={campoDaNova}
        rotulo="Senha nova"
        senha
        value={nova}
        onChangeText={(v) => {
          setNova(v);
          editou('novaSenha');
        }}
        erro={erros.novaSenha}
        ajuda={`Pelo menos ${SENHA_MINIMA} caracteres. Os outros aparelhos saem da sua conta.`}
        autoComplete="new-password"
        textContentType="newPassword"
        passwordRules={`minlength: ${SENHA_MINIMA};`}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={() => void trocar()}
      />
      <Botao rotulo="Trocar a senha" tipo="secundario" aoTocar={() => void trocar()} carregando={trocando} cheio />
      {status ? (
        <Text
          style={[estilos.status, { color: status.erro ? cor.erro : cor.sucesso }]}
          accessibilityLiveRegion="polite"
          role={status.erro ? 'alert' : 'status'}
        >
          {status.texto}
        </Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: {
    paddingHorizontal: MARGEM,
    gap: esp.lg,
  },
  foto: { alignItems: 'center', gap: esp.xs, paddingTop: esp.sm },
  areaDaFoto: { width: 112, height: 112, borderRadius: 56 },
  enviando: {
    ...StyleSheet.absoluteFill,
    borderRadius: 56,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lapis: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: cor.destaque,
    borderWidth: 3,
    borderColor: cor.fundo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartao: { gap: esp.md, padding: esp.md, borderRadius: raio.campo, backgroundColor: cor.camada },
  linhaDoEmail: { gap: 2 },
  email: { fontFamily: fonte.textoMedio, fontSize: 15, color: cor.texto2 },
  status: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  quem: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  leva: { gap: esp.xs },
  avisos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    paddingHorizontal: esp.md,
    paddingVertical: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  textoDosAvisos: { fontFamily: fonte.textoForte, fontSize: 16, color: cor.texto },
  excluir: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: esp.xs,
    minHeight: 48,
    alignSelf: 'center',
    paddingHorizontal: esp.md,
  },
  textoDoExcluir: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.erro },
});
