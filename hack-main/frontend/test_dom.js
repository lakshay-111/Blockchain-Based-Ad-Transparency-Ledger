import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  // Expose function to log React errors if any
  page.on('console', msg => {
    if (msg.type() === 'error') console.error('JS_ERROR:', msg.text());
  });

  await page.goto('http://localhost:5174/demo', { waitUntil: 'networkidle0' });
  const html = await page.content();
  if (html.includes('Connect your wallet')) {
    console.log("PAGE IS ALIVE, waiting for wallet connection");
  } else {
    console.log("PAGE CONTENT:", html.slice(0, 500));
  }
  await browser.close();
})();
