import { chromium } from 'playwright';
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
for (const url of ['https://aimusicextender.tools/pricing/', 'https://aimusicextender.tools/contact/']) {
  console.log('====', url);
  await pg.goto(url, { waitUntil: 'networkidle' });
  const r = await pg.evaluate(() => {
    const out = [];
    // plansGrid details on pricing
    const grid = document.querySelector('.plansGrid');
    if (grid) {
      const cs = getComputedStyle(grid);
      out.push({ grid: 'display:' + cs.display, gap: cs.gap, w: grid.getBoundingClientRect().width });
      for (const d of grid.querySelectorAll(':scope > div')) {
        const cs = getComputedStyle(d);
        const p = d.querySelector('p');
        const pcs = p ? getComputedStyle(p) : null;
        out.push({ card: 'w=' + d.getBoundingClientRect().width, pad: cs.padding, font: pcs ? pcs.fontSize : null, pw: p ? p.getBoundingClientRect().width : null });
      }
    }
    // contact: form and ancestors
    const form = document.querySelector('form.support');
    if (form) {
      let el = form, chain = [];
      for (let i = 0; i < 4 && el; i++, el = el.parentElement) {
        const cs = getComputedStyle(el);
        const pr = el.previousElementSibling;
        const prb = pr ? pr.getBoundingClientRect().bottom : null;
        chain.push({ tag: el.tagName + '.' + el.className, mt: cs.marginTop, pt: cs.paddingTop, mb: cs.marginBottom, top: Math.round(el.getBoundingClientRect().top), prevBottom: prb === null ? null : Math.round(prb) });
      }
      out.push({ formChain: chain });
      const fcs = getComputedStyle(form);
      out.push({ form: { mt: fcs.marginTop, pt: fcs.paddingTop, pb: fcs.paddingBottom, top: Math.round(form.getBoundingClientRect().top), prevBottom: Math.round(form.previousElementSibling.getBoundingClientRect().bottom) } });
    }
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
}
await b.close();
