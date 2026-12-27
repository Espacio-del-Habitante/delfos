import { chromium } from 'playwright-core';
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome-stable'});
const page=await browser.newPage({viewport:{width:600,height:400}});
for (const [name,brand,weight,price] of [['coffee-a','Marca A','425 g','$22.400'],['coffee-b','Marca B','500 g','$24.000'],['coffee-no-price','','500 g','']]) {
 await page.setContent(`<body style="margin:0;background:#fff;font-family:sans-serif;padding:40px"><div style="font-size:28px">${brand}</div><div style="font-size:64px;font-weight:bold">Café</div><div style="font-size:40px">${weight}</div><div style="font-size:72px;margin-top:30px;color:#a00">${price}</div></body>`);
 await page.screenshot({path:`/agent/repos/delfos/demeter/fixtures/evolution/${name}.png`});
}
await browser.close();
