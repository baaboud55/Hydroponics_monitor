import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

import viteCompression from 'vite-plugin-compression';

// https://vitejs.dev/config/
export default defineConfig({
    base: '', // Relative paths for ESP32
    publicDir: false, // Exclude heavy marketing images from ESP32 LittleFS partition (kept in vite.config.ghpages.js)
    build: {
        outDir: '../../firmware/data',  // Output to PlatformIO LittleFS data dir
        emptyOutDir: true,
        rollupOptions: {
            output: {
                entryFileNames: 'a/[hash:8].js',
                chunkFileNames: 'a/[hash:8].js',
                assetFileNames: 'a/[hash:8].[ext]'
            }
        }
    },
    plugins: [
        react(),
        viteCompression({ algorithm: 'gzip', deleteOriginFile: true, filter: /\.(js|mjs|json|css)$/i }), // Keep index.html uncompressed for ESP32 WebServer & Auto-Recovery
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: [],
            manifest: {
                name: 'Kalaa Smart Hydroponics',
                short_name: 'Kalaa',
                description: 'Kalaa (كلأ) — Automated smart home hydroponics system',
                theme_color: '#060B08',
                icons: []
            }
        })
    ],
})
