/// Harness local da cópia UI351. Compila em memória a entrada real da Revisão
/// e o tradutor real. Não grava dist, cache de produto nem árvore compartilhada.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import less from 'less';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COPY = path.resolve(HERE, '../..');
const UI_ROOT = path.resolve(COPY, '..');
const HOST = '127.0.0.1';
const PORT = 43152;
const REVIEW_REL = 'l2/newRelease/widgets/review/review.ts';
const I18N_REL = 'l2/newRelease/helpers/i18n.ts';
const LESS_REL = 'l2/newRelease/widgets/review/review.less';
const COPY_MARKER = 'nr-review__sealed-request';

const ENTRY = `
import '/_102035_/${REVIEW_REL}';
export {
  createNewReleaseTranslator,
  loadNewReleaseMessages,
  currentNewReleaseLanguage,
  observeNewReleaseLanguage,
} from '/_102035_/${I18N_REL}';
`;

function resolveProjectFile(spec) {
  const match = spec.match(/^\/_(\d+)_\/(.+)$/);
  if (!match) return null;
  const base = path.join(UI_ROOT, `mls-${match[1]}`, match[2].replace(/\.js$/, ''));
  const candidates = [`${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, base];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const aliasPlugin = {
  name: 'ui351-absolute-alias',
  setup(build) {
    build.onResolve({ filter: /^\/_\d+_\// }, args => {
      const resolved = resolveProjectFile(args.path);
      if (!resolved) return { errors: [{ text: `alias sem arquivo: ${args.path}` }] };
      return { path: resolved };
    });
  },
};

function assertCopySource(bundle, css) {
  const reviewPath = path.join(COPY, REVIEW_REL);
  const real = fs.realpathSync(reviewPath);
  const source = fs.readFileSync(real, 'utf8');
  if (!real.startsWith(`${COPY}${path.sep}`) || !source.includes(COPY_MARKER)) {
    throw new Error(`entrada não é a fonte da cópia UI351: ${real}`);
  }
  if (!bundle.includes(COPY_MARKER) || !bundle.includes('new-release--widgets--review-102035')) {
    throw new Error('bundle não contém a fonte compilada da cópia UI351');
  }
  if (!css.includes(COPY_MARKER)) {
    throw new Error('css não contém nr-review__sealed-request da cópia UI351');
  }
  return real;
}

const reviewReal = fs.realpathSync(path.join(COPY, REVIEW_REL));
const i18nReal = fs.realpathSync(path.join(COPY, I18N_REL));
const lessReal = fs.realpathSync(path.join(COPY, LESS_REL));
const built = await esbuild.build({
  stdin: {
    contents: ENTRY,
    resolveDir: COPY,
    sourcefile: 'ui351-review-visual-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
  absWorkingDir: COPY,
  nodePaths: [path.join(UI_ROOT, 'node_modules')],
  plugins: [aliasPlugin],
  tsconfigRaw: {
    compilerOptions: {
      experimentalDecorators: true,
      useDefineForClassFields: false,
    },
  },
});
const bundle = Buffer.from(built.outputFiles[0].contents);

const lessSource = fs.readFileSync(lessReal, 'utf8');
const cssResult = await less.render(lessSource, { filename: lessReal });
const css = Buffer.from(cssResult.css);
const entryReal = assertCopySource(bundle.toString('utf8'), css.toString('utf8'));
const sha256 = crypto.createHash('sha256').update(bundle).digest('hex');

const indexHtml = fs.readFileSync(path.join(HERE, 'index.html'));
const fixture = fs.readFileSync(path.join(HERE, 'fixture.json'));

const routes = new Map([
  ['/', { body: indexHtml, type: 'text/html; charset=utf-8' }],
  ['/index.html', { body: indexHtml, type: 'text/html; charset=utf-8' }],
  ['/fixture.json', { body: fixture, type: 'application/json; charset=utf-8' }],
  ['/bundle.js', { body: bundle, type: 'text/javascript; charset=utf-8' }],
  ['/review.css', { body: css, type: 'text/css; charset=utf-8' }],
]);

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}`);
  const hit = routes.get(url.pathname);
  if (!hit) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': hit.type, 'cache-control': 'no-store' });
  res.end(hit.body);
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`ui351-review-visual porta ${PORT} ocupada em ${HOST}; encerrando sem servir outro processo`);
  } else {
    console.error(`ui351-review-visual falha ao escutar: ${error.message}`);
  }
  process.exit(1);
});

await new Promise((resolve, reject) => {
  server.listen(PORT, HOST, () => resolve());
  server.once('error', reject);
});

function get(pathname) {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://${HOST}:${PORT}${pathname}`, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
  });
}

const bundleRes = await get('/bundle.js');
const cssRes = await get('/review.css');
const htmlRes = await get('/index.html');
const fixtureRes = await get('/fixture.json');
const statuses = [bundleRes, cssRes, htmlRes, fixtureRes].map(item => item.status);
if (statuses.some(status => status !== 200)) {
  console.error(`ui351-review-visual resposta inesperada bundle=${bundleRes.status} css=${cssRes.status} html=${htmlRes.status} fixture=${fixtureRes.status}`);
  process.exit(1);
}
if (!bundleRes.body.includes(Buffer.from(COPY_MARKER)) || !cssRes.body.includes(Buffer.from(COPY_MARKER))) {
  console.error('ui351-review-visual corpo servido não confere com a cópia');
  process.exit(1);
}

console.log(`ui351-review-visual review=${reviewReal}`);
console.log(`ui351-review-visual i18n=${i18nReal}`);
console.log(`ui351-review-visual less=${lessReal}`);
console.log(`ui351-review-visual entry=${entryReal}`);
console.log(`ui351-review-visual bundle sha256=${sha256}`);
console.log(`ui351-review-visual GET /bundle.js ${bundleRes.status} bytes=${bundleRes.body.length}`);
console.log(`ui351-review-visual GET /review.css ${cssRes.status} bytes=${cssRes.body.length}`);
console.log(`ui351-review-visual GET /index.html ${htmlRes.status} bytes=${htmlRes.body.length}`);
console.log(`ui351-review-visual GET /fixture.json ${fixtureRes.status} bytes=${fixtureRes.body.length}`);
console.log(`ui351-review-visual listening http://${HOST}:${PORT}/`);
console.log('ui351-review-visual fixture controlada; sem store, sem veredito, sem nove abas, sem F5, sem piloto');
