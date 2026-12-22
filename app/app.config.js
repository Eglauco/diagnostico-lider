const { existsSync } = require('node:fs');
const { withAndroidManifest } = require('expo/config-plugins');

/**
 * O app.json com o que depende do build:
 * - o google-services.json do Firebase (sem ele, o Android não recebe push, mas o app abre e funciona). Fica em
 *   app/google-services.json ou, no EAS, na variável de ambiente do tipo arquivo GOOGLE_SERVICES_JSON;
 * - o endereço sem https, que o Android só aceita com permissão: vale só no perfil "cabo" do eas.json, que fala com o
 *   servidor deste computador. Nos builds das lojas, a API é https e nada muda.
 */
module.exports = ({ config }) => {
  const doFirebase =
    process.env.GOOGLE_SERVICES_JSON ?? (existsSync('./google-services.json') ? './google-services.json' : null);
  const completa = doFirebase ? { ...config, android: { ...config.android, googleServicesFile: doFirebase } } : config;
  if (!process.env.EXPO_PUBLIC_API_URL?.startsWith('http://')) return completa;
  return withAndroidManifest(completa, (comManifesto) => {
    comManifesto.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
    return comManifesto;
  });
};
