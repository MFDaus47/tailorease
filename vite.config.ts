import inertia from '@inertiajs/vite';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig } from 'vite';

const designerFonts = [
    bunny('Inter', { weights: [400, 700], styles: ['normal', 'italic'], subsets: ['latin'], preload: false }),
    bunny('Poppins', { weights: [400, 700], styles: ['normal', 'italic'], subsets: ['latin'], preload: false }),
    bunny('Montserrat', { weights: [400, 700], styles: ['normal', 'italic'], subsets: ['latin'], preload: false }),
    bunny('Oswald', { weights: [400, 700], styles: ['normal'], subsets: ['latin'], preload: false }),
    bunny('Playfair Display', { weights: [400, 700], styles: ['normal', 'italic'], subsets: ['latin'], preload: false }),
    bunny('Bebas Neue', { weights: [400], styles: ['normal'], subsets: ['latin'], preload: false }),
    bunny('Roboto', { weights: [400, 700], styles: ['normal', 'italic'], subsets: ['latin'], preload: false }),
    bunny('Open Sans', { weights: [400, 700], styles: ['normal', 'italic'], subsets: ['latin'], preload: false }),
];

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.tsx'],
            refresh: true,
            fonts: [
                bunny('Instrument Sans', {
                    weights: [400, 500, 600, 700],
                }),
                // Atelier Night type: Fraunces for headings and the big RM and day figures.
                // Order numbers and money use Instrument Sans with tabular figures.
                bunny('Fraunces', { weights: [600, 700] }),
                // The garment designer's type picker. Kept off the preload list so other pages
                // do not fetch them; the browser only downloads a face when text uses it.
                ...designerFonts,
            ],
        }),
        inertia({ ssr: false }),
        react({
            babel: {
                plugins: ['babel-plugin-react-compiler'],
            },
        }),
        tailwindcss(),
        wayfinder({
            formVariants: true,
        }),
    ],
    server: {
        host: '0.0.0.0',
        port: 5173,
        strictPort: true,
        origin: 'http://localhost:5173',
        cors: {
            origin: ['http://localhost:8000', 'http://localhost:5173'],
        },
        hmr: {
            host: 'localhost',
        },
    },
});
