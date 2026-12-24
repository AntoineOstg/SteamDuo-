// Rend l'icône aux tailles utiles. Usage : node outils/icone.cjs [dossier]
const { chromium } = require('playwright'); const { execFileSync } = require('child_process'); const path = require('path');
const sortie = process.argv[2] ?? path.join(__dirname, '../application/icones');
(async () => {
  const svg = execFileSync('python3', [path.join(__dirname, 'icone.py')], { encoding: 'utf8' });
  const b = await chromium.launch();
  for (const t of [180, 192, 512]) {
    const p = await b.newPage({ viewport: { width: t, height: t } });
    await p.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
    await p.screenshot({ path: path.join(sortie, `duo-${t}.png`) }); await p.close();
  }
  await b.close();
})();
