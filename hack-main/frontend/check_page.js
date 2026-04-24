import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
  page.on('requestfailed', request => console.log('REQUEST FAILED:', request.url(), request.failure().errorText));
  
  await page.goto('http://localhost:5174/demo', { waitUntil: 'networkidle0' });
  const content = await page.content();
  console.log("HTML length:", content.length);
  if (content.length < 1000) {
     console.log(content);
  } else {
     console.log("Body:", await page.evaluate(() => document.body.innerHTML.substring(0, 500)));
  }
  await browser.close();
})();
