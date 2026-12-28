<?php

namespace App\Support;

use App\Models\Design;
use DOMDocument;
use DOMElement;
use DOMXPath;
use Illuminate\Support\Facades\File;
use RuntimeException;

/**
 * Puts one player's name and number into a stored print layout.
 *
 * The layout is the template and the team list is the data. The designer marks the sample lettering on the back
 * with `data-kit`, and only that lettering is replaced, so everything else prints exactly as it was approved.
 * `withPlayer()` in resources/js/lib/team-kit.ts does the same for the preview. Change the two together.
 */
final class PlayerSheet
{
    /** Leaves a hair of room, because a browser and librsvg do not measure letters exactly alike. */
    private const FIT = 0.98;

    /**
     * How much of the sample's box is cloth, for a layout that does not say. The box spans the whole back, which is
     * cut in at the armholes: about three quarters is left at the name, less a margin (letterRoom() in team-kit.ts).
     */
    private const CLOTH = 0.56;

    /**
     * @param  array{name: string, number: string, size: string}  $player
     * @param  Design|null  $design  Finds the sample in a layout saved before it was marked
     *
     * @throws RuntimeException with a message that is safe to show, when the layout has no sample lettering
     */
    public static function build(string $svg, array $player, ?Design $design = null): string
    {
        $doc = new DOMDocument;

        if (! @$doc->loadXML($svg, LIBXML_NONET)) {
            throw new RuntimeException('The print layout could not be read.');
        }

        $xpath = new DOMXPath($doc);

        if (self::marked($xpath) === [] && $design !== null) {
            self::mark($xpath, $design);
        }

        $samples = self::marked($xpath);

        if ($samples === []) {
            throw new RuntimeException('This design has no sample name or number on the back, so there is nothing to swap for each player.');
        }

        foreach ($samples as $sample) {
            $text = $sample->getAttribute('data-kit') === 'name' ? mb_strtoupper($player['name']) : $player['number'];

            if ($text === '') {
                $sample->parentNode?->removeChild($sample);
            } else {
                self::write($sample, $text);
            }
        }

        return (string) $doc->saveXML();
    }

    /** @return list<DOMElement> */
    private static function marked(DOMXPath $xpath): array
    {
        return self::texts($xpath, "//*[local-name()='text'][@data-kit]");
    }

    /** @return list<DOMElement> */
    private static function texts(DOMXPath $xpath, string $query): array
    {
        return array_values(array_filter(iterator_to_array($xpath->query($query) ?: []), fn ($node) => $node instanceof DOMElement));
    }

    /** Sets one line of lettering at the sample's size, or smaller when it would not fit the sample's box. */
    private static function write(DOMElement $sample, string $text): void
    {
        $line = null;

        foreach (iterator_to_array($sample->childNodes) as $child) {
            if ($line === null && $child instanceof DOMElement) {
                $line = $child;
            } else {
                $sample->removeChild($child);
            }
        }

        if ($line === null) {
            return;
        }

        $size = (float) $sample->getAttribute('font-size');
        $top = (float) $sample->getAttribute('data-kit-top');
        $fitted = self::fit(
            $text,
            strtok(str_replace('"', '', $sample->getAttribute('font-family')), ',') ?: 'Inter',
            $size,
            (float) $sample->getAttribute('data-kit-room'),
            (float) $sample->getAttribute('letter-spacing'),
        );

        // The baseline sits a fixed share of the letter size below the top of the box.
        $baseline = (float) $line->getAttribute('y');
        $line->setAttribute('y', number_format($top + ($baseline - $top) * ($fitted / max($size, 0.01)), 2, '.', ''));
        $line->textContent = $text;
        $sample->setAttribute('font-size', number_format($fitted, 2, '.', ''));
    }

    /** The largest size, up to the sample's own, at which the text stays on one line inside its room. */
    public static function fit(string $text, string $family, float $size, float $room, float $spacing): float
    {
        $widths = self::widths()[$family] ?? self::widths()['Inter'];
        $letters = mb_str_split($text);
        $ems = array_sum(array_map(fn (string $letter) => $widths[$letter] ?? 1.0, $letters));

        return $ems > 0 && $room > 0
            ? min($size, max($size * 0.1, ($room - $spacing * count($letters)) * self::FIT / $ems))
            : $size;
    }

    /** @return array<string, array<array-key, float>> */
    private static function widths(): array
    {
        /** @var array<string, array<array-key, float>>|null $widths */
        static $widths = null;

        return $widths ??= File::json(resource_path('js/data/kit-letter-widths.json'));
    }

    /**
     * Layouts saved before 28 Dec 2026 carry no marks. Their sample is the lettering on the back that reads the
     * same as the design's own Name and Number.
     */
    private static function mark(DOMXPath $xpath, Design $design): void
    {
        foreach ((array) $design->elements as $element) {
            $line = is_array($element) && ($element['type'] ?? null) === 'text' && ($element['panel'] ?? null) === 'back'
                ? ['Name' => 'name', 'Number' => 'number'][$element['name'] ?? ''] ?? null
                : null;

            if ($line === null || ($element['units'] ?? null) !== 'mm') {
                continue;
            }

            foreach (self::texts($xpath, "//*[@id='back-print']//*[local-name()='text'][not(@data-kit)]") as $text) {
                if (self::letters($text->textContent) === self::letters((string) ($element['text'] ?? ''))) {
                    $text->setAttribute('data-kit', $line);
                    $text->setAttribute('data-kit-top', (string) (float) ($element['y'] ?? 0));
                    $text->setAttribute('data-kit-room', (string) ((float) ($element['width'] ?? 0) * self::CLOTH));
                    break;
                }
            }
        }
    }

    /** A wrapped line loses its space and a text can be set in capitals, so neither is compared. */
    private static function letters(string $text): string
    {
        return mb_strtoupper((string) preg_replace('/\s+/u', '', $text));
    }
}
