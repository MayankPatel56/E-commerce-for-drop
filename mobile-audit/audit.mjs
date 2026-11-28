import { chromium } from 'playwright';

const VIEWPORT = { width: 375, height: 812 };
const BASE_URL = 'http://localhost:3000';
const PAGES = [
  { name: 'SHOP', path: '/shop' },
  { name: 'PRODUCT', path: '/shop/products/catchblitz-duo' },
  { name: 'CHECKOUT', path: '/checkout' },
];

async function auditPage(page, name, url) {
  console.log(`\n--- ${name} ---`);
  console.log(`URL: ${url}`);
  
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(1000);
    
    await page.screenshot({ path: `mobile-audit/${name.toLowerCase()}-full.png`, fullPage: true });
    console.log(`✅ Screenshot saved: ${name.toLowerCase()}-full.png`);
    
    await page.screenshot({ path: `mobile-audit/${name.toLowerCase()}-viewport.png` });
    console.log(`✅ Viewport screenshot saved: ${name.toLowerCase()}-viewport.png`);
    
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        hasHorizontalOverflow: doc.scrollWidth > doc.clientWidth,
        bodyScrollWidth: document.body.scrollWidth,
        bodyClientWidth: document.body.clientWidth,
      };
    });
    console.log(`📐 Overflow check:`, overflow);
    if (overflow.hasHorizontalOverflow) {
      console.log(`⚠️  HORIZONTAL OVERFLOW DETECTED: ${overflow.scrollWidth}px > ${overflow.clientWidth}px`);
    }
    
    const smallText = await page.evaluate(() => {
      const elements = document.querySelectorAll('p, span, a, button, label, input, textarea, select, h1, h2, h3, h4, h5, h6, li, td, th');
      const results = [];
      elements.forEach(el => {
        const style = window.getComputedStyle(el);
        const fontSize = parseFloat(style.fontSize);
        if (fontSize < 16 && el.textContent?.trim()) {
          results.push({
            tag: el.tagName,
            class: el.className,
            text: el.textContent.trim().slice(0, 50),
            fontSize: fontSize,
            selector: el.tagName.toLowerCase() + (el.className ? '.' + el.className.split(' ').join('.') : '')
          });
        }
      });
      return results;
    });
    if (smallText.length > 0) {
      console.log(`🔤 Small text (<16px) found: ${smallText.length} elements`);
      smallText.slice(0, 10).forEach(t => console.log(`   ${t.fontSize}px - ${t.tag}.${t.class} - "${t.text}"`));
    } else {
      console.log(`✅ No text smaller than 16px`);
    }
    
    const smallTapTargets = await page.evaluate(() => {
      const elements = document.querySelectorAll('a, button, input, select, textarea, [role="button"], [tabindex="0"]');
      const results = [];
      elements.forEach(el => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden') {
          if (rect.width < 44 || rect.height < 44) {
            results.push({
              tag: el.tagName,
              class: el.className,
              text: el.textContent?.trim().slice(0, 50) || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '',
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              selector: el.tagName.toLowerCase() + (el.className ? '.' + el.className.split(' ').join('.') : '')
            });
          }
        }
      });
      return results;
    });
    if (smallTapTargets.length > 0) {
      console.log(`👆 Small tap targets (<44x44px) found: ${smallTapTargets.length} elements`);
      smallTapTargets.slice(0, 10).forEach(t => console.log(`   ${t.width}x${t.height}px - ${t.tag}.${t.class} - "${t.text}"`));
    } else {
      console.log(`✅ All tap targets >= 44x44px`);
    }
    
    const fixedElements = await page.evaluate(() => {
      const elements = document.querySelectorAll('*');
      const results = [];
      elements.forEach(el => {
        const style = window.getComputedStyle(el);
        if (style.position === 'fixed' || style.position === 'sticky') {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            results.push({
              tag: el.tagName,
              class: el.className,
              position: style.position,
              top: style.top,
              bottom: style.bottom,
              left: style.left,
              right: style.right,
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            });
          }
        }
      });
      return results;
    });
    if (fixedElements.length > 0) {
      console.log(`📌 Fixed/Sticky elements: ${fixedElements.length}`);
      fixedElements.forEach(f => console.log(`   ${f.position} - ${f.tag}.${f.class} - ${f.width}x${f.height} @ top:${f.top} bottom:${f.bottom}`));
    }
    
    return { overflow, smallText, smallTapTargets, fixedElements };
    
  } catch (err) {
    console.error(`❌ Error auditing ${name}:`, err.message);
    return null;
  }
}

async function main() {
  const fs = await import('fs');
  if (!fs.existsSync('mobile-audit')) {
    fs.mkdirSync('mobile-audit', { recursive: true });
  }
  
  console.log('=== MOBILE AUDIT @ 375x812 (iPhone SE) ===');
  console.log(`Base URL: ${BASE_URL}`);
  
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1'
  });
  const page = await context.newPage();
  
  const results = {};
  
  for (const { name, path } of PAGES) {
    const url = `${BASE_URL}${path}`;
    results[name] = await auditPage(page, name, url);
  }
  
  await browser.close();
  
  console.log('\n=== SUMMARY ===');
  for (const [name, result] of Object.entries(results)) {
    if (!result) {
      console.log(`${name}: ❌ FAILED TO LOAD`);
      continue;
    }
    const issues = [];
    if (result.overflow.hasHorizontalOverflow) issues.push('Horizontal overflow');
    if (result.smallText.length > 0) issues.push(`${result.smallText.length} small text elements`);
    if (result.smallTapTargets.length > 0) issues.push(`${result.smallTapTargets.length} small tap targets`);
    if (result.fixedElements.length > 0) issues.push(`${result.fixedElements.length} fixed/sticky elements`);
    
    if (issues.length === 0) {
      console.log(`${name}: ✅ PASS`);
    } else {
      console.log(`${name}: ⚠️  ${issues.join(', ')}`);
    }
  }
  
  console.log('\n=== AUDIT COMPLETE ===');
}

main().catch(console.error);
