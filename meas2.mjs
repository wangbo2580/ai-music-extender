import {chromium} from 'playwright';
const b = await chromium.launch();
const pg = await b.newPage({viewport:{width:1440,height:900}});
for (const route of ['/pricing/','/contact/','/acceptable-use/']) {
  await pg.goto('https://aimusicextender.tools'+route,{waitUntil:'networkidle'});
  const data = await pg.evaluate(() => {
    const out = [];
    document.querySelectorAll('section').forEach(sec => {
      const r = sec.getBoundingClientRect();
      const cs = getComputedStyle(sec);
      const kids = [...sec.children].filter(el=>{const s=getComputedStyle(el);return s.position!=='absolute'&&s.display!=='none';});
      const first = kids[0];
      const fr = first ? first.getBoundingClientRect() : null;
      const fcs = first ? getComputedStyle(first) : null;
      out.push({
        sel: (sec.id?'#'+sec.id:sec.className.toString().slice(0,30)) + ' in ' + sec.parentElement.tagName + '.'+sec.parentElement.className.toString().slice(0,20),
        mt: cs.marginTop, pt: cs.paddingTop,
        edge: Math.round(r.top+scrollY),
        firstTop: fr?Math.round(fr.top+scrollY):null,
        firstMt: fcs?fcs.marginTop:null,
        room: fr?Math.round(fr.top-r.top):null
      });
    });
    return out;
  });
  console.log('==== '+route);
  data.forEach(d=>console.log(JSON.stringify(d)));
}
await b.close();
