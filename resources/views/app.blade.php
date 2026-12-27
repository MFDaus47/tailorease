<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'system') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script nonce="{{ Vite::cspNonce() }}">
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: #ebe4d2;
            }

            html.dark {
                background-color: #0f1c37;
            }
        </style>

        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        <meta name="description" content="Design custom team wear and order it from a local tailor. Pick a cut, add your artwork, pay a deposit and follow every step.">
        <meta name="theme-color" content="#ebe4d2" media="(prefers-color-scheme: light)">
        <meta name="theme-color" content="#0f1c37" media="(prefers-color-scheme: dark)">
        <meta property="og:type" content="website">
        <meta property="og:site_name" content="{{ config('app.name', 'Tailor-Ease') }}">
        <meta property="og:title" content="{{ config('app.name', 'Tailor-Ease') }}">
        <meta property="og:description" content="Design custom team wear and order it from a local tailor.">
        <meta property="og:image" content="{{ url('/og-image.png') }}">
        <meta property="og:image:alt" content="Tailor-Ease">
        <meta name="twitter:card" content="summary">
        <meta name="twitter:image" content="{{ url('/og-image.png') }}">

        @fonts

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Tailor-Ease') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
