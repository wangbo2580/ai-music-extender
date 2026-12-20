import { chromium } from 'playwright';
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1440, height: 900 } });
for (const url of ['https://aimusicextender.tools/pricing/', 'https://aimusicextender.tools/contact/']) {
  console.log('====', url);
  await pg.goto(url, { waitUntil: 'networkidle' });
  const r = await pg.evaluate(() => {
    const out = [];
    const art = document.querySelector('main article');
    for (const el of art.children) {
      const cs = getComputedStyle(el);
      const pr = el.previousElementSibling;
      const first = el.querySelector('h2,h3,p,form,label,input,button,div');
      out.push({
        el: el.tagName + '.' + (el.className || ''),
        mt: cs.marginTop, pt: cs.paddingTop,
        top: Math.round(el.getBoundingClientRect().top),
        prevBottom: pr ? Math.round(pr.getBoundingClientRect().bottom) : null,
        prevMt: pr ? getComputedStyle(pr).marginBottom : null,
        firstChild: first ? first.tagName : null,
        firstTop: first ? Math.round(first.getBoundingClientRect().top) : null,
        firstMt: first ? getComputedStyle(first).marginTop : null
      });
    }
    const head = document.querySelector('.innerHead');
    out.push({ innerHeadBottom: head ? Math.round(head.getBoundingClientRect().bottom) : null });
    return out;
  });
  console.log(JSON.stringify(r));
}
await b.close();
