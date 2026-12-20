import { chromium } from 'playwright';
const b = await chromium.launch();
for (const [url, w, h] of [['https://aimusicextender.tools/contact/', 1440, 900], ['https://aimusicextender.tools/contact/', 375, 812], ['https://aimusicextender.tools/contact/', 768, 1024]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(url, { waitUntil: 'networkidle' });
  const rows = await p.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('main article > *, main article section > section')) {
      const cs = getComputedStyle(el);
      const prev = el.previousElementSibling;
      const fc = el.firstElementChild;
      out.push({
        el: el.tagName + '.' + el.className,
        mt: cs.marginTop, pt: cs.paddingTop,
        top: Math.round(el.getBoundingClientRect().top),
        prevBottom: prev ? Math.round(prev.getBoundingClientRect().bottom) : null,
        prevMt: prev ? getComputedStyle(prev).marginBottom : null,
        firstChild: fc ? fc.tagName : null,
        firstTop: fc ? Math.round(fc.getBoundingClientRect().top) : null,
        firstMt: fc ? getComputedStyle(fc).marginTop : null,
      });
    }
    const ih = document.querySelector('.innerHead');
    out.push({ innerHeadBottom: ih ? Math.round(ih.getBoundingClientRect().bottom) : null });
    return out;
  });
  console.log(`==== ${url} @${w}x${h}`);
  console.log(JSON.stringify(rows));
  await p.close();
}
await b.close();
