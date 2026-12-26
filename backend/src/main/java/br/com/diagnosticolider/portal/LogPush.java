package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** O push de desenvolvimento: nada sai, o console conta o que sairia (sem o token inteiro). */
class LogPush implements ServicoDePush {

	private static final Logger log = LoggerFactory.getLogger(LogPush.class);

	@Override
	public List<Resposta> enviar(List<Envio> envios) {
		return envios.stream().map(e -> {
			if (e.conversa() != null) {
				// O que duas pessoas conversam não vai para o log, nem em desenvolvimento.
				log.info("Push (só no console) [{}] uma conversa", e.mensagem().canal());
				return Resposta.aceito(null);
			}
			log.info("Push (só no console) [{}] {}: {} -> {}", e.mensagem().canal(), e.mensagem().titulo(), e.mensagem().texto(),
					e.mensagem().url());
			return Resposta.aceito(null);
		}).toList();
	}

	@Override
	public Map<String, Resposta> recibos(Collection<String> tickets) {
		return Map.of();
	}

	@Override
	public boolean deVerdade() {
		return false;
	}

}
