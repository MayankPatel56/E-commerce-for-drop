import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const PAGES = [
  { name: 'shop', url: 'http://localhost:3000/shop' },
  { name: 'product', url: 'http://localhost:3000/shop/products/catchblitz-duo' },
];

async function auditPage(page, pageConfig) {
  const name = pageConfig.name;
  await page.goto(pageConfig.url, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);

  // Screenshot
  const screenshotPath = `./mobile-audit/${name}.png`;
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log(`Saved screenshot: ${screenshotPath}`);

  // Get viewport and scroll dimensions
  const dims = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  console.log(`${name}: innerWidth=${dims.innerWidth}, scrollWidth=${dims.scrollWidth}, scrollHeight=${dims.scrollHeight}`);

  // Find elements overflowing viewport
  const overflowElements = await page.evaluate((viewportWidth) => {
    const results = [];
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      const rect = el.getBoundingClientRect();
      if (rect.right > viewportWidth + 1) { // 1px tolerance
        const style = window.getComputedStyle(el);
        results.push({
          tag: el.tagName.toLowerCase(),
          className: el.className || '',
          id: el.id || '',
          width: rect.width,
          right: rect.right,
          left: rect.left,
          fontSize: style.fontSize,
        });
      }
    }
    return results;
  }, dims.innerWidth);

  if (overflowElements.length > 0) {
    console.log(`${name} - OVERFLOW ELEMENTS:`);
    for (const el of overflowElements.slice(0, 20)) {
      console.log(`  ${el.tag}.${el.className}#${el.id} width=${el.width} right=${el.right} left=${el.left}`);
    }
  } else {
    console.log(`${name} - No horizontal overflow elements found`);
  }

  // Small text (< 12px)
  const smallText = await page.evaluate(() => {
    const results = [];
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      const style = window.getComputedStyle(el);
      const fs = parseFloat(style.fontSize);
      if (fs > 0 && fs < 12 && el.textContent?.trim()) {
        results.push({
          tag: el.tagName.toLowerCase(),
          className: el.className || '',
          text: el.textContent.trim().slice(0, 50),
          fontSize: fs,
        });
      }
    }
    return results;
  });

  console.log(`${name} - SMALL TEXT (<12px):`);
  for (const el of smallText.slice(0, 30)) {
    console.log(`  ${el.tag}.${el.className} "${el.text}" fontSize=${el.fontSize}px`);
  }

  // Small tap targets (< 40x40)
  const smallTargets = await page.evaluate(() => {
    const results = [];
    const allElements = document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]');
    for (const el of allElements) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < 40 || rect.height < 40)) {
        const style = window.getComputedStyle(el);
        results.push({
          tag: el.tagName.toLowerCase(),
          className: el.className || '',
          text: el.textContent?.trim().slice(0, 30) || el.value || el.getAttribute('aria-label') || '',
          width: rect.width,
          height: rect.height,
          fontSize: style.fontSize,
        });
      }
    }
    return results;
  });

  console.log(`${name} - SMALL TAP TARGETS (<40x40):`);
  for (const el of smallTargets.slice(0, 30)) {
    console.log(`  ${el.tag}.${el.className} "${el.text}" ${el.width}x${el.height} fontSize=${el.fontSize}px`);
  }

  return { dims, overflowElements, smallText, smallTargets };
}

async function auditCheckout(page) {
  // First add an item to cart by going to product page
  await page.goto('http://localhost:3000/shop/products/catchblitz-duo', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);

  // Click Add to Cart (first button)
  const addToCartBtn = await page.locator('button:has-text("Add to Cart")').first();
  if (await addToCartBtn.isVisible({ timeout: 5000 })) {
    await addToCartBtn.click();
    await page.waitForTimeout(1000);
  }

  // Now go to checkout
  await page.goto('http://localhost:3000/checkout', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);

  const screenshotPath = './mobile-audit/checkout.png';
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log(`Saved screenshot: ${screenshotPath}`);

  const dims = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  console.log(`checkout: innerWidth=${dims.innerWidth}, scrollWidth=${dims.scrollWidth}, scrollHeight=${dims.scrollHeight}`);

  const overflowElements = await page.evaluate((viewportWidth) => {
    const results = [];
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      const rect = el.getBoundingClientRect();
      if (rect.right > viewportWidth + 1) {
        const style = window.getComputedStyle(el);
        results.push({
          tag: el.tagName.toLowerCase(),
          className: el.className || '',
          id: el.id || '',
          width: rect.width,
          right: rect.right,
          left: rect.left,
          fontSize: style.fontSize,
        });
      }
    }
    return results;
  }, dims.innerWidth);

  if (overflowElements.length > 0) {
    console.log(`checkout - OVERFLOW ELEMENTS:`);
    for (const el of overflowElements.slice(0, 20)) {
      console.log(`  ${el.tag}.${el.className}#${el.id} width=${el.width} right=${el.right} left=${el.left}`);
    }
  } else {
    console.log(`checkout - No horizontal overflow elements found`);
  }

  const smallText = await page.evaluate(() => {
    const results = [];
    const allElements = document.querySelectorAll('*');
    for (const el of allElements) {
      const style = window.getComputedStyle(el);
      const fs = parseFloat(style.fontSize);
      if (fs > 0 && fs < 12 && el.textContent?.trim()) {
        results.push({
          tag: el.tagName.toLowerCase(),
          className: el.className || '',
          text: el.textContent.trim().slice(0, 50),
          fontSize: fs,
        });
      }
    }
    return results;
  });

  console.log(`checkout - SMALL TEXT (<12px):`);
  for (const el of smallText.slice(0, 30)) {
    console.log(`  ${el.tag}.${el.className} "${el.text}" fontSize=${el.fontSize}px`);
  }

  const smallTargets = await page.evaluate(() => {
    const results = [];
    const allElements = document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]');
    for (const el of allElements) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < 40 || rect.height < 40)) {
        const style = window.getComputedStyle(el);
        results.push({
          tag: el.tagName.toLowerCase(),
          className: el.className || '',
          text: el.textContent?.trim().slice(0, 30) || el.value || el.getAttribute('aria-label') || '',
          width: rect.width,
          height: rect.height,
          fontSize: style.fontSize,
        });
      }
    }
    return results;
  });

  console.log(`checkout - SMALL TAP TARGETS (<40x40):`);
  for (const el of smallTargets.slice(0, 30)) {
    console.log(`  ${el.tag}.${el.className} "${el.text}" ${el.width}x${el.height} fontSize=${el.fontSize}px`);
  }

  return { dims, overflowElements, smallText, smallTargets };
}

async function main() {
  // Ensure output directory exists
  fs.mkdirSync('./mobile-audit', { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1'
  });
  const page = await context.newPage();

  console.log('=== MOBILE AUDIT @ 375x812 (iPhone SE) ===\n');

  for (const p of PAGES) {
    console.log(`--- ${p.name.toUpperCase()} ---`);
    await auditPage(page, p);
    console.log('');
  }

  console.log('--- CHECKOUT ---');
  await auditCheckout(page);
  console.log('');

  await browser.close();
  console.log('=== AUDIT COMPLETE ===');
}

main().catch(console.error);