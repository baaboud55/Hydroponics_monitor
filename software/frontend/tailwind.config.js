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
                linen: '#F6F4EF',
                sand: '#F2EFE9',
                stone: {
                    border: '#E6E2D8',
                },
                forest: {
                    900: '#1B4332',
                    700: '#2D6A4F',
                },
                sage: {
                    50: '#EAF3ED',
                },
                oak: {
                    500: '#B86B35',
                    50: '#FEF6EE',
                },
                ink: {
                    DEFAULT: '#1A241E',
                    muted: '#5C6B61',
                },
            },
        },
    },
    plugins: [],
}
