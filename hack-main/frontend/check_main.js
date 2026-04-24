import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  await page.goto('http://localhost:5174/demo', { waitUntil: 'networkidle0' });
  const mainContent = await page.evaluate(() => document.querySelector('main') ? document.querySelector('main').innerHTML : 'No main element');
  console.log("MAIN:", mainContent);
  await browser.close();
})();
