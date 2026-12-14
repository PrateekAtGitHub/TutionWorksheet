import { chromium, type Browser } from "playwright";
import { footerTemplate } from "./render";
import type { Branding } from "./schema";

/**
 * HTML -> A4 PDF via headless Chromium.
 * In production this runs in its own container (not on Vercel serverless);
 * locally it is used by the scripts and the dev server.
 */

let browserPromise: Promise<Browser> | null = null;
const getBrowser = () => (browserPromise ??= chromium.launch());

export async function htmlToPdf(html: string, brand: Branding): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate: footerTemplate(brand),
    });
    return Buffer.from(pdf);
  } finally {
    await page.close();
  }
}

export async function closePdfBrowser() {
  if (browserPromise) {
    const b = await browserPromise;
    browserPromise = null;
    await b.close();
  }
}
