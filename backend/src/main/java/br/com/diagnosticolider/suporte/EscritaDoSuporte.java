package br.com.diagnosticolider.suporte;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.mensagens.CifraDasMensagens;
import br.com.diagnosticolider.portal.MensagensNoCelular.Origem;
import br.com.diagnosticolider.portal.PushDasConversas;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Aviso;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Imagem;
import br.com.diagnosticolider.suporte.MensagemDoSuporte.Tipo;

/**
 * Grava uma mensagem num atendimento travado: dá o número dela, cifra o texto e anota no registro. Quem chama termina com
 * {@link #concluir}, que grava o atendimento inteiro de uma vez e avisa os dois lados.
 */
@Component
class EscritaDoSuporte {

	/** Quem escreve. Do líder e do sistema, sem usuário. nome: o que o líder vê. */
	record Autor(Quem quem, Long usuario, String nome) {

		static final Autor LIDER = new Autor(Quem.LIDER, null, null);

		static final Autor SISTEMA = new Autor(Quem.SISTEMA, null, null);

		static Autor equipe(EquipeDoSuporte.Atendente a) {
			return new Autor(Quem.EQUIPE, a.id(), a.nome());
		}

	}

	/** O tempo de quem está com a conversa aberta ler antes de o celular tocar. */
	private static final Duration ESPERA_DO_PUSH = Duration.ofSeconds(4);

	private final BancoDoSuporte banco;

	private final RegistroDoSuporte registro;

	private final CifraDasMensagens cifra;

	private final EventosDoSuporte eventos;

	private final PushDasConversas push;

	private final FilaDoSuporte fila;

	EscritaDoSuporte(BancoDoSuporte banco, RegistroDoSuporte registro, CifraDasMensagens cifra, EventosDoSuporte eventos, PushDasConversas push,
			FilaDoSuporte fila) {
		this.banco = banco;
		this.registro = registro;
		this.cifra = cifra;
		this.eventos = eventos;
		this.push = push;
		this.fila = fila;
	}

	MensagemDoSuporte texto(Atendimento a, Autor autor, UUID chave, String texto, Instant agora) {
		long seq = ++a.ultimaSeq;
		var m = new MensagemDoSuporte(a.id, seq, chave, autor.quem(), autor.usuario(), autor.nome(), Tipo.TEXTO,
				cifra.fechar(texto, MensagemDoSuporte.contexto(a.id, seq)), null, null, agora);
		banco.inserir(m);
		registro.anotarMensagem(a, m, texto);
		return m;
	}

	/** O arquivo já está na S3. */
	MensagemDoSuporte imagem(Atendimento a, Autor autor, UUID chave, Imagem imagem, Instant agora) {
		var m = new MensagemDoSuporte(a.id, ++a.ultimaSeq, chave, autor.quem(), autor.usuario(), autor.nome(), Tipo.IMAGEM, null, imagem, null, agora);
		banco.inserir(m);
		registro.anotarMensagem(a, m, imagem.chave());
		return m;
	}

	/** Uma linha no meio da conversa. nome: o que entra na frase (de quem atende, ou a hora). */
	MensagemDoSuporte aviso(Atendimento a, Aviso aviso, Autor autor, String nome, Instant agora) {
		var m = new MensagemDoSuporte(a.id, ++a.ultimaSeq, UUID.randomUUID(), autor.quem(), autor.usuario(), nome, Tipo.AVISO, null, null, aviso, agora);
		banco.inserir(m);
		return m;
	}

	/** Quem atendia não está mais: a conversa volta para o começo da fila, e o líder lê isso nela. porque: para o registro. */
	MensagemDoSuporte paraAFila(Atendimento a, Autor autor, String porque, Instant agora) {
		a.voltarParaAFila(agora);
		// A conta da espera recomeça com o lugar de agora: a hora de antes já passou, e a tela diria que está demorando.
		FilaDoSuporte.Retrato r = fila.agora();
		a.prometidoAte = r.promessa(r.lugarDeQuemVolta(a)).orElse(null);
		registro.anotar(a, autor.quem() == Quem.EQUIPE ? "DEVOLVEU" : "VOLTOU", autor.quem(), autor.usuario(), porque, agora);
		return aviso(a, Aviso.VOLTOU, autor, autor.nome(), agora);
	}

	/**
	 * O fim de todo passo: a versão sobe, o banco grava tudo de uma vez e os dois lados ficam sabendo depois do commit. O celular do líder
	 * toca daqui a pouco, se até lá ele não abrir a conversa.
	 */
	void concluir(Atendimento a, List<MensagemDoSuporte> novas) {
		a.versao++;
		banco.salvar(a);
		eventos.mudou(a, novas);
		if (a.contaId != null && novas.stream().anyMatch(MensagemDoSuporte::chamaOLider)) {
			if (a.encerraEm == null) {
				push.pedir(Origem.SUPORTE, a.contaId, a.id, a.ultimaSeq, a.lidaPeloLider, ESPERA_DO_PUSH);
			}
			else {
				push.pedirJa(Origem.SUPORTE, a.contaId, a.id, a.ultimaSeq, a.lidaPeloLider);
			}
		}
	}

	/** O mesmo, para o que é só da equipe (uma nota, o assunto): o líder não fica sabendo de nada. */
	void concluirNaMesa(Atendimento a) {
		a.versao++;
		banco.salvar(a);
		eventos.mudouNaMesa(a);
	}

}
