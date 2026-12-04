<?php

namespace App\Support;

use enshrined\svgSanitize\Sanitizer;

/**
 * Every SVG the app stores or draws goes through here first. It removes scripts, event
 * handlers, foreignObject and anything that points outside the file, which is how an SVG
 * runs code in a browser or makes the server fetch another file.
 */
class SvgSanitizer
{
    /**
     * @return string|null The cleaned SVG, or null when the input is not an SVG at all.
     */
    public static function clean(string $svg): ?string
    {
        if (! UploadKind::isSvgString($svg)) {
            return null;
        }

        $sanitizer = new Sanitizer;
        $sanitizer->removeRemoteReferences(true);
        $sanitizer->minify(false);

        $clean = $sanitizer->sanitize($svg);

        return is_string($clean) && UploadKind::isSvgString($clean) ? $clean : null;
    }

    /**
     * The same, as markup to place inside a page or a database field: no XML declaration.
     */
    public static function inline(string $svg): ?string
    {
        $clean = self::clean($svg);

        return $clean === null ? null : trim((string) preg_replace('/^<\?xml[^>]*\?>\s*/', '', $clean));
    }
}
