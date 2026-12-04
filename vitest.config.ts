import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts so tests do not start the Laravel, Wayfinder and font plugins.
export default defineConfig({
    test: {
        include: ['resources/js/**/*.test.{ts,tsx}'],
        environment: 'node',
    },
});
