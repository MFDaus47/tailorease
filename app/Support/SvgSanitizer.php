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
     * @param  bool  $compact  Keep the file free of indenting. The default pretty-printing puts line
     *                         breaks inside <text xml:space="preserve">, and every viewer then counts them as
     *                         letters, which pushes centred lettering sideways. A print layout must be compact.
     * @return string|null The cleaned SVG, or null when the input is not an SVG at all.
     */
    public static function clean(string $svg, bool $compact = false): ?string
    {
        if (! UploadKind::isSvgString($svg)) {
            return null;
        }

        $sanitizer = new Sanitizer;
        $sanitizer->removeRemoteReferences(true);
        $sanitizer->minify($compact);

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
