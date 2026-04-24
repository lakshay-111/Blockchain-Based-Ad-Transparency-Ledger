import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  page.on('console', msg => console.log('LOG:', msg.text()));
  page.on('pageerror', err => console.log('ERROR:', err));
  await page.goto('http://localhost:5174/demo', { waitUntil: 'networkidle0' });
  
  // mock contract globally? No, the react component has its own state.
  // Wait, I can't mock contract inside React from outside easily.
  await browser.close();
})();
