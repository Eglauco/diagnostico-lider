// No iPad, um app de iPhone abre numa janela, e os botões dela ficam por cima do canto de cima, à esquerda, onde está o
// "Voltar". No estilo mínimo, eles vão para uma faixa acima do app, que já conta na área segura.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const CLASSE = 'class SceneDelegate: ExpoAppSceneDelegate {';

// O @objc com o nome por extenso é obrigatório: sem ele, o sistema não enxerga o método numa subclasse.
const METODO = `
  @available(iOS 26.0, *)
  @objc(preferredWindowingControlStyleForScene:)
  func preferredWindowingControlStyle(for windowScene: UIWindowScene) -> UIWindowScene.WindowingControlStyle {
    .minimal
  }
`;

module.exports = (config) =>
  withDangerousMod(config, [
    'ios',
    (mod) => {
      const arquivo = join(mod.modRequest.platformProjectRoot, mod.modRequest.projectName, 'SceneDelegate.swift');
      const antes = readFileSync(arquivo, 'utf8');
      if (antes.includes('preferredWindowingControlStyle')) return mod;
      if (!antes.includes(CLASSE))
        throw new Error('O SceneDelegate.swift do Expo mudou: confira plugins/janela-no-ipad.js.');
      const comMetodo = antes.replace(CLASSE, () => CLASSE + METODO);
      writeFileSync(arquivo, comMetodo.includes('import UIKit') ? comMetodo : `import UIKit\n${comMetodo}`);
      return mod;
    },
  ]);
