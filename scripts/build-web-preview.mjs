// Builds a single self-contained HTML file of the app for trying it in a phone browser.
// Usage: npx expo export --platform web --output-dir <dir> && node scripts/build-web-preview.mjs <dir> <out.html>
// The web preview stores data in the browser and has no bill reading or PDF sharing (see src/**/*.web.ts).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
  console.error('Usage: node scripts/build-web-preview.mjs <expo web export dir> <out.html>');
  process.exit(1);
}

const jsDir = join(dir, '_expo/static/js/web');
const bundles = readdirSync(jsDir).filter((f) => f.endsWith('.js'));
if (bundles.length !== 1) throw new Error(`Expected one web bundle, found ${bundles.length}. Is asyncRoutes off?`);
let js = readFileSync(join(jsDir, bundles[0]), 'utf8');

// Inline image assets as data URIs: the preview can't load files by absolute path.
const mime = { '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.xml': 'image/svg+xml' };
js = js.replace(/"(\/assets\/[^"]+)"/g, (m, p) => {
  try {
    const data = readFileSync(join(dir, p.replace(/^\//, ''))).toString('base64');
    return JSON.stringify(`data:${mime[extname(p)] ?? 'application/octet-stream'};base64,${data}`);
  } catch {
    return m;
  }
});
js = js.replace(/<\/script/gi, '<\\/script');

const html = `<title>BillSplit</title>
<meta name="description" content="BillSplit web preview">
<style>
  :root { --bg: #f4f6f8; color-scheme: light; box-sizing: border-box; height: 100%; }
  body { height: 100%; overflow: hidden; background: var(--bg); }
  #root { display: flex; height: 100%; flex: 1; }
</style>
<div id="root"></div>
<script>
  // The app's router expects to start at "/". Inside the preview frame the page has its own path.
  try { if (location.pathname !== '/') history.replaceState(null, '', '/'); } catch (e) {}
</script>
<script>
${js}
</script>
`;
writeFileSync(out, html);
console.log(`Wrote ${out} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);
