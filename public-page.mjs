// For client-rendered public pages. Never retry an HTTP denial in a browser.

const [, , mode, address] = process.argv;
const url = new URL(address);
const allowed = u => {
  if (u.username || u.password || u.hash || u.protocol !== 'https:' || u.port) return false;
  if (mode === 'logo') return !u.search && (
    u.hostname === 'jobvision.ir' && u.pathname.startsWith('/company/logo/') ||
    u.hostname.endsWith('.jobinjacdn.com') && u.pathname.includes('/fit-in/') ||
    u.hostname === 'quera.org' && u.pathname.startsWith('/media/') ||
    u.hostname.endsWith('.irtalent.cloud') && u.pathname.startsWith('/employer-logo') ||
    u.hostname === 'iranestekhdam.ir' && u.pathname.startsWith('/storage/profile/logos/') ||
    u.hostname === 'karboom.io' && u.pathname.startsWith('/uploads/'));
  if (u.hostname === 'jobinja.ir') return true;
  if (u.hostname === 'karboom.io')
    return /^\/jobs(?:\?page=[1-9]\d{0,4})?$/.test(u.pathname+u.search) ||
      (!u.search && /^\/jobs\/(?!sokan_academy)[\w-]+\/[^/]+\/?$/.test(u.pathname));
  if (u.search) return false;
  switch (u.hostname) {
    case 'jobvision.ir': return true;
    case 'quera.org': return u.pathname === '/sitemap_careers.xml' || u.pathname.startsWith('/magnet/jobs/');
    case 'iranestekhdam.ir': return /^\/[^/]+$/.test(u.pathname);
    case 'www.irantalent.com': return /^\/en\/(job-filter\/sitemap\.xml|jobs(?:\/[^/]+)?|job\/[^/]+\/\d+)$/i.test(u.pathname) &&
      !/utm_|result|job-fair/i.test(u.pathname);
    default: return false;
  }
};
if (!allowed(url))
  throw Error('Invalid origin');
let browser;
try {
  if (mode === 'get' || mode === 'logo') {
    let current = url;
    let r;
    for (let hop = 0; hop <= 3; hop++) {
      r = await fetch(current, {headers: {'User-Agent':'JobSweepr/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(45000)});
      if (mode === 'logo' || ![301,302,307,308].includes(r.status) || !r.headers.has('location')) break;
      // HTTP header bytes may contain a raw UTF-8 Persian slug.
      const header = r.headers.get('location');
      const decoded = Buffer.from(header, 'latin1').toString('utf8');
      const next = new URL(decoded.includes('\uFFFD') ? header : decoded,current);
      const id = url.pathname.split('/jobs/')[1]?.split('/')[0];
      if (next.origin !== url.origin || !allowed(next) ||
        (url.pathname.startsWith('/en/job/') && (!next.pathname.startsWith('/en/job/') || url.pathname.split('/').at(-1) !== next.pathname.split('/').at(-1))) ||
        (id && next.pathname.split('/jobs/')[1]?.split('/')[0] !== id)) break;
      current = next;
    }
    if (!r.ok) throw Error(String(r.status));
    if (mode === 'logo' && Number(r.headers.get('content-length'))>1048576) throw Error('Logo too large');
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length > 33554432) throw Error('Response too large');
    process.stdout.write(bytes);
  } else if (mode === 'render') {
    const { chromium } = await import('playwright-core');
    browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined), headless: true});
    const page = await browser.newPage({serviceWorkers: 'block'});
    await page.route('**/*', route => {
      const req = route.request(), to = new URL(req.url());
      if (to.protocol !== 'https:' || !(to.hostname === url.hostname || to.hostname.endsWith('.'+url.hostname))
        || req.isNavigationRequest() && (to.origin !== url.origin || !allowed(to))
        || ['image','media','font'].includes(req.resourceType())) return route.abort();
      return route.continue();
    });
    const response = await page.goto(address, {waitUntil:'domcontentloaded', timeout:30000});
    if (!response.ok()) throw Error(String(response.status()));
    await page.waitForSelector('script[type="application/ld+json"], h1, a[href*="/jobs/"]', {state:'attached',timeout:10000});
    process.stdout.write(await page.content());
  } else throw Error('Invalid mode');
} catch (e) { console.error(e.message); process.exitCode = 1; }
finally { await browser?.close(); }
