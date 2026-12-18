// Run against a locally served dist: node tests/conversion.mjs http://localhost:38762
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({baseURL:process.argv[2], viewport:{width:390,height:570}});
  page.setDefaultTimeout(10000);
  const events = [];
  await page.route('**/api/_site/events', route => {
    events.push(JSON.parse(route.request().postData()));
    return route.fulfill({status:204});
  });
  const check = async (...names) => {
    await page.waitForTimeout(1250);
    assert.deepEqual(events.filter(e=>e.name!=='file_selected').map(e=>e.name),names);
  };
  const generate = page.getByText('Generate two edits',{exact:true});
  const feedback = page.locator('main .ss-tool a[href*="contact"]');
  await page.goto('/');
  await check('page_view');
  assert.equal(events[0].props.entrance,true);
  assert.equal(await feedback.count(),0);
  await page.getByText('Use sample audio',{exact:true}).click();
  await generate.click();
  await page.locator('a[download]').first().waitFor();
  await check('page_view');
  await page.locator('input[type=file]').first().setInputFiles('public/carefree.wav');
  await check('page_view');
  assert.equal(await feedback.count(),0);
  await generate.click();
  await feedback.waitFor();
  await check('page_view','task_start','task_complete');
  await Promise.all([page.waitForEvent('download'),page.locator('a[download]').first().click()]);
  await check('page_view','task_start','task_complete','export');
  assert.equal(events.at(-1).props.format,'wav');
  events.length=0;
  await page.goto('/pricing/');
  await check('page_view');
  assert.equal(await page.locator('[data-shipsite-checkout],[data-shipsite-google-login]').count(),0);
  for(let i=0;i<2;i++) {
    await page.locator('.plansGrid > div').nth(1).scrollIntoViewIfNeeded();
    await check('page_view','paywall_shown');
    await page.locator('h1').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
  }
  await page.locator('#example a[href="/#extend"]').waitFor();
  console.log('Conversion checks passed');
} finally { await browser.close(); }
