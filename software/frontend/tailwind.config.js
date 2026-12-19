/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Plus Jakarta Sans"', '"Cairo"', 'system-ui', '-apple-system', 'sans-serif'],
                arabic: ['"Cairo"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
            },
            colors: {
                obsidian: {
                    950: '#060B08',
                    900: '#09110D',
                    850: '#0D1712',
                    800: '#122019',
                },
            },
        },
    },
    plugins: [],
}
