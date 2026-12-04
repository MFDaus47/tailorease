<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;

/**
 * What a file really is, judged by its bytes. The name and the type the browser claims are
 * ignored, because both are chosen by whoever uploads.
 */
class UploadKind
{
    /** The most of a file read to decide an SVG. The field size limits are lower than this. */
    private const SVG_READ_LIMIT = 60 * 1024 * 1024;

    /**
     * @return 'png'|'jpg'|'webp'|'pdf'|'eps'|'svg'|null
     */
    public static function detect(string $path): ?string
    {
        if (! is_file($path) || ! is_readable($path)) {
            return null;
        }

        $handle = fopen($path, 'rb');

        if ($handle === false) {
            return null;
        }

        $head = (string) fread($handle, 1024);
        fclose($handle);

        return match (true) {
            str_starts_with($head, "\x89PNG\r\n\x1a\n") => 'png',
            str_starts_with($head, "\xFF\xD8\xFF") => 'jpg',
            str_starts_with($head, 'RIFF') && substr($head, 8, 4) === 'WEBP' => 'webp',
            str_contains($head, '%PDF-') => 'pdf',
            str_starts_with($head, '%!PS') || str_starts_with($head, "\xC5\xD0\xD3\xC6") => 'eps',
            default => self::isSvg($path) ? 'svg' : null,
        };
    }

    /**
     * The extension a stored file gets. It comes from the detected kind, never from the
     * uploaded name. The one exception is Illustrator's .ai, which is a PDF or PostScript
     * file underneath and keeps its extension so the shop opens it in the right program.
     */
    public static function extensionFor(UploadedFile $file): string
    {
        $kind = self::detect((string) $file->getRealPath()) ?? 'bin';
        $claimed = strtolower($file->getClientOriginalExtension());

        return $claimed === 'ai' && in_array($kind, ['pdf', 'eps'], true) ? 'ai' : $kind;
    }

    private static function isSvg(string $path): bool
    {
        if ((int) filesize($path) > self::SVG_READ_LIMIT) {
            return false;
        }

        return self::isSvgString((string) file_get_contents($path));
    }

    /**
     * Well-formed XML whose root element is svg, with no entity declarations.
     */
    public static function isSvgString(string $data): bool
    {
        $data = preg_replace('/^\xEF\xBB\xBF/', '', $data) ?? '';

        if (! str_starts_with(ltrim($data), '<')) {
            return false;
        }

        // An SVG has no use for declaring entities, and doing so is how files read other files.
        if (preg_match('/<!ENTITY/i', $data) === 1) {
            return false;
        }

        $previous = libxml_use_internal_errors(true);

        try {
            $document = new \DOMDocument;
            $loaded = $document->loadXML($data, LIBXML_NONET | LIBXML_NOWARNING | LIBXML_NOERROR);

            return $loaded && $document->documentElement?->localName === 'svg';
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }
    }
}
