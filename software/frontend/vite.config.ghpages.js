import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
    base: '/Hydroponics_monitor/app/',
    build: {
        outDir: '../../docs/app',
        emptyOutDir: true,
    },
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
            manifest: {
                name: 'Kalaa Smart Hydroponics',
                short_name: 'Kalaa',
                description: 'Kalaa (كلأ) — Automated smart home hydroponics system',
                theme_color: '#0f172a',
                icons: []
            }
        })
    ],
})
