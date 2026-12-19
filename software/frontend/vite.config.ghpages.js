import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
    base: '/Hydroponics_monitor/app/',
    build: {
        outDir: '../../docs/app',
        emptyOutDir: true,
    },
    plugins: [
        react(),
    ],
})
