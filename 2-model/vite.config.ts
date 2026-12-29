import { defineConfig, type Plugin } from 'vite'

/** Three's DRACOLoader references its own decoder copies by URL; we serve the small one from public/draco instead. */
const dropBundledDraco: Plugin = {
  name: 'drop-bundled-draco',
  generateBundle(_o, bundle) {
    for (const f of Object.keys(bundle)) if (/draco_(decoder|wasm_wrapper)/.test(f)) delete bundle[f]
  },
}

export default defineConfig({
  base: './',
  plugins: [dropBundledDraco],
  server: { port: 5172, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 5172, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
})
