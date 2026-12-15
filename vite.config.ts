import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function createBuildVersion(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function ridingZeroDowntimeBuildPlugin(buildVersion: string): Plugin {
  let outDir = 'dist';
  let isBuild = false;

  return {
    name: 'riding-zero-downtime-build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
      isBuild = config.command === 'build';
    },
    closeBundle() {
      if (!isBuild) return;
      const distPath = path.resolve(__dirname, outDir);
      if (!fs.existsSync(distPath)) return;

      // 1. Collect critical entry assets from built index.html for instant millisecond boot
      const precacheSet = new Set<string>([
        '/',
        '/index.html',
        '/manifest.json',
        '/icon.svg',
      ]);

      const indexHtmlPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtmlPath)) {
        const html = fs.readFileSync(indexHtmlPath, 'utf-8');
        const assetRegex = /(?:src|href)="(\/assets\/[^"]+)"/g;
        let match: RegExpExecArray | null;
        while ((match = assetRegex.exec(html)) !== null) {
          precacheSet.add(match[1]);
        }
      }

      const precacheAssets = Array.from(precacheSet);

      // 2. Write /dist/version.json for silent background deploy detection
      const versionPayload = {
        version: buildVersion,
        builtAt: new Date().toISOString(),
      };
      fs.writeFileSync(
        path.join(distPath, 'version.json'),
        JSON.stringify(versionPayload),
        'utf-8'
      );

      // 3. Stamp /dist/sw.js with build version and critical entry precache list
      const swPath = path.join(distPath, 'sw.js');
      if (fs.existsSync(swPath)) {
        let swContent = fs.readFileSync(swPath, 'utf-8');
        swContent = swContent
          .replace(/__RIDING_BUILD_VERSION__/g, buildVersion)
          .replace(/__RIDING_PRECACHE_ASSETS__/g, JSON.stringify(precacheAssets));
        fs.writeFileSync(swPath, swContent, 'utf-8');
      }
    },
  };
}

export default defineConfig(({command}) => {
  const buildVersion = command === 'build' ? createBuildVersion() : 'dev';

  return {
    base: '/',
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildVersion),
    },
    plugins: [react(), tailwindcss(), ridingZeroDowntimeBuildPlugin(buildVersion)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      sourcemap: false,
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]',
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('react-dom')) {
                return 'vendor-react';
              }
              if (id.includes('firebase')) {
                return 'vendor-firebase';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              if (id.includes('motion')) {
                return 'vendor-motion';
              }
              return 'vendor-libs';
            }
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
