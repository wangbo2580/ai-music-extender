import {chromium} from 'playwright';
const b = await chromium.launch();
const pg = await b.newPage({viewport:{width:1440,height:900}});
for (const route of ['/pricing/','/contact/']) {
  await pg.goto('https://aimusicextender.tools'+route,{waitUntil:'networkidle'});
  const data = await pg.evaluate(() => {
    const arts = document.querySelectorAll('main article');
    const out = [];
    arts.forEach(art => {
      art.querySelectorAll(':scope > section').forEach(sec => {
        const cs = getComputedStyle(sec);
        const rect = sec.getBoundingClientRect();
        const prev = sec.previousElementSibling;
        const pr = prev ? prev.getBoundingClientRect() : null;
        const prevCs = prev ? getComputedStyle(prev) : null;
        out.push({
          id: sec.id || sec.className,
          marginTop: cs.marginTop, paddingTop: cs.paddingTop,
          top: Math.round(rect.top + scrollY),
          prevBottom: pr ? Math.round(pr.bottom + scrollY) : null,
          prevTag: prev ? prev.tagName + '.' + prev.className : null,
          prevMarginBottom: prevCs ? prevCs.marginBottom : null,
          gap: pr ? Math.round(rect.top - pr.bottom) : null,
          h2top: (()=>{const h = sec.querySelector('h2,h3'); return h?Math.round(h.getBoundingClientRect().top+scrollY):null})()
        });
      });
    });
    return out;
  });
  console.log('==== '+route);
  data.forEach(d=>console.log(JSON.stringify(d)));
  // measure paragraph line widths on pricing
  if (route==='/pricing/') {
    const paras = await pg.evaluate(() => {
      const res = [];
      document.querySelectorAll('main article p').forEach(p=>{
        const r = p.getBoundingClientRect();
        const cs = getComputedStyle(p);
        if (r.width > 10 && p.textContent.trim().length>40) res.push({w:Math.round(r.width), maxw:cs.maxWidth, cls:p.className, parent:p.parentElement.tagName+'.'+p.parentElement.className, chars:Math.round(p.textContent.trim().length/ Math.max(1,Math.round(r.height/(parseFloat(cs.lineHeight)||24)))) , txt:p.textContent.trim().slice(0,50)});
      });
      return res;
    });
    paras.slice(0,30).forEach(p=>console.log('P '+JSON.stringify(p)));
  }
}
await b.close();
