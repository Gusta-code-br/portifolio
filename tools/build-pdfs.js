// Gera assets/cv-gustavo-cruz-pt.pdf e -en.pdf a partir de cv.html.
// Uso: node tools/build-pdfs.js   (precisa do Playwright instalado)
const { chromium } = require('playwright');
const path = require('path');
const root = path.resolve(__dirname, '..');
(async () => {
  const b = await chromium.launch();
  for (const l of ['pt', 'en']) {
    const pg = await (await b.newContext()).newPage();
    await pg.goto('file://' + path.join(root, 'cv.html') + '?lang=' + l);
    await pg.waitForTimeout(300);
    await pg.pdf({ path: path.join(root, `assets/cv-gustavo-cruz-${l}.pdf`), format: 'A4', printBackground: true, preferCSSPageSize: true });
  }
  await b.close();
})();
