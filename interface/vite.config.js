// O servidor do AdStudio lê a montagem de produção em dist/, na raiz do projeto.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

// O CSS é um só para o programa inteiro. O que a entrada (main.jsx) carrega é de todos; qualquer outro arquivo de src/estilo
// só vale dentro da classe e-<arquivo> associada à tela em src/telas/indice.js.
const COMUNS = new Set([...readFileSync(new URL('./src/main.jsx', import.meta.url), 'utf8').matchAll(/estilo\/([\w-]+)\.css/g)].map(m => m[1]));

function cercarCss() {
  return {
    name: 'pandora-cerca-css',
    enforce: 'pre',
    transform(css, id) {
      const m = /\/src\/estilo\/([\w-]+)\.css(?:$|\?)/.exec(id.replace(/\\/g, '/'));
      if (!m) return null;
      // o compactador de CSS, ao ver "backdrop-filter" seguido de "-webkit-backdrop-filter", ficava só com o segundo, que o
      // Chrome não entende: o vidro fosco sumia. Sem o prefixo na fonte, ele mesmo põe os dois na saída.
      css = css.replace(/-webkit-backdrop-filter\s*:[^;}]+;?/g, '');
      if (COMUNS.has(m[1])) return { code: css, map: null };
      // @keyframes não pode ficar dentro de @scope: vai para fora
      let fora = '', dentro = '', i = 0;
      const quadros = /@(?:-webkit-)?keyframes\s+[\w-]+\s*\{/g;
      for (let q; (q = quadros.exec(css));) {
        let j = quadros.lastIndex;
        for (let n = 1; n && j < css.length; j++) n += (css[j] === '{') - (css[j] === '}');
        dentro += css.slice(i, q.index);
        fora += css.slice(q.index, j) + '\n';
        i = quadros.lastIndex = j;
      }
      return { code: `${fora}@scope (.e-${m[1]}) {\n${dentro}${css.slice(i)}\n}\n`, map: null };
    },
  };
}

export default defineConfig({
  root: ROOT,
  plugins: [cercarCss(), react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }, dedupe: ['react', 'react-dom'] },
  base: '/',
  define: {
    'import.meta.env.VITE_SO_NOVA': JSON.stringify(process.env.VITE_SO_NOVA ?? '1'),
  },
  server: {
    port: 3000,
    hmr: false,
    ws: false,
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: { index: ROOT + "index.html", quadro: ROOT + "quadro.html" },
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
        codeSplitting: {
          groups: [{ name: 'react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ }],
        },
      },
    },
  },
});
