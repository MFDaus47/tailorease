<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use DOMXPath;
use RuntimeException;

/**
 * Reads where a print layout uses the customer's own Illustrator, PDF, EPS or SVG file. The designer
 * shows such a file as light pictures. Each one says which page of the file it was drawn from and how
 * that page lies on it, so the print file can use the real page instead of the picture.
 *
 * `data-original` holds "page x y width height mirror": the page number from 0, the whole page's box as
 * fractions of the picture, and 1 when the picture is mirrored. `data-original-clip` holds the shape to
 * cut the page to, as "x,y x,y ..." in the same fractions. Both come from resources/js/lib/production-export.ts.
 *
 * A page is drawn on white paper, because that is what its picture shows wherever the page is bare. Only an SVG
 * has no paper: its picture is see-through, so the cloth shows there instead ("paper" is false).
 *
 * @phpstan-type Matrix array{0: float, 1: float, 2: float, 3: float, 4: float, 5: float}
 * @phpstan-type Placement array{page: int, paper: bool, matrix: Matrix, clip: list<array{0: float, 1: float}>}
 */
class ImportedArtwork
{
    /** Only this many pages of a file are ever drawn (see VectorRasterizer). */
    public const MAX_PAGES = 8;

    private const MAX_CLIP_POINTS = 1000;

    private const NUMBER = '-?\d+(?:\.\d+)?(?:e-?\d+)?';

    /**
     * Cuts the artwork into drawings that lie on top of one another. A picture that stands in for a page
     * ends its drawing, and the page goes over it before the next drawing. That keeps text and logos
     * the customer added above the imported art, in the order they had in the designer.
     *
     * The picture stays under its page, because around the cut line it carries the cloth colour into the bleed.
     * A see-through one is left out: it has no bleed, and its soft edge would show around the sharp one.
     *
     * @param  bool  $seeThrough  Whether the file is an SVG, the only kind whose pictures can be see-through.
     * @return array{passes: list<array{svg: string, pages: list<Placement>}>, unplaced: int}
     */
    public static function split(string $svg, bool $seeThrough = false): array
    {
        $source = self::load($svg);
        $counts = [];
        $pages = [];
        $unplaced = 0;

        foreach (self::printGroups($source) as $groupIndex => $group) {
            $section = 0;

            foreach (self::children($group) as $child) {
                if (! $child->hasAttribute('data-original')) {
                    continue;
                }

                $placement = self::placement($child, $seeThrough);

                if ($placement === null) {
                    $unplaced++;

                    continue;
                }

                $pages[$section][] = $placement;
                $section++;
            }

            $counts[$groupIndex] = $section;
        }

        if ($pages === []) {
            return ['passes' => [['svg' => $svg, 'pages' => []]], 'unplaced' => $unplaced];
        }

        $passes = [];

        for ($pass = 0; $pass <= max($counts); $pass++) {
            $drawing = self::section($source, $pass, $seeThrough);
            $placed = $pages[$pass] ?? [];

            if ($drawing !== null || $placed !== []) {
                $passes[] = ['svg' => $drawing ?? '', 'pages' => $placed];
            }
        }

        return ['passes' => $passes, 'unplaced' => $unplaced];
    }

    /**
     * The layout with only the children of one section in each print group, or null when there are none.
     * The first is always drawn, even when empty, because the page takes its size from it.
     */
    private static function section(DOMDocument $source, int $wanted, bool $seeThrough): ?string
    {
        $doc = clone $source;
        $kept = $wanted === 0 ? 1 : 0;

        foreach (self::printGroups($doc) as $group) {
            $section = 0;

            foreach (self::children($group) as $child) {
                $here = $section;
                $placement = $child->hasAttribute('data-original') ? self::placement($child, $seeThrough) : null;

                if ($placement !== null) {
                    $section++;
                }

                if ($here === $wanted && ($placement === null || $placement['paper'])) {
                    $kept++;
                } else {
                    $group->removeChild($child);
                }
            }
        }

        return $kept > 0 ? (string) $doc->saveXML() : null;
    }

    /**
     * How the page lies on the layout, in millimetres from the top left, or null when the picture has to stay.
     *
     * @return Placement|null
     */
    private static function placement(DOMElement $image, bool $seeThrough): ?array
    {
        // A see-through page over its own see-through picture would print twice.
        if ($image->localName !== 'image' || ($image->hasAttribute('opacity') && (float) $image->getAttribute('opacity') < 1)) {
            return null;
        }

        $box = '/^(\d) ('.self::NUMBER.') ('.self::NUMBER.') ('.self::NUMBER.') ('.self::NUMBER.') ([01])$/';

        if (preg_match($box, $image->getAttribute('data-original'), $m) !== 1 || (int) $m[1] >= self::MAX_PAGES) {
            return null;
        }

        [$x, $y, $width, $height] = array_map(floatval(...), array_slice($m, 2, 4));
        preg_match_all('/('.self::NUMBER.'),('.self::NUMBER.')/', $image->getAttribute('data-original-clip'), $points, PREG_SET_ORDER);

        if ($width <= 0 || $height <= 0 || count($points) < 3 || count($points) > self::MAX_CLIP_POINTS) {
            return null;
        }

        $picture = self::multiply(self::position($image), [
            (float) $image->getAttribute('width'), 0.0, 0.0, (float) $image->getAttribute('height'),
            (float) $image->getAttribute('x'), (float) $image->getAttribute('y'),
        ]);

        if ($m[6] === '1') {
            $picture = self::multiply($picture, [-1.0, 0.0, 0.0, 1.0, 1.0, 0.0]);
        }

        return [
            'page' => (int) $m[1],
            // JPEG cannot be see-through, so a piece cut from an SVG sheet still lies on paper.
            'paper' => ! $seeThrough || str_starts_with($image->getAttribute('xlink:href'), 'data:image/jpeg'),
            'matrix' => self::multiply($picture, [$width, 0.0, 0.0, $height, $x, $y]),
            'clip' => array_map(fn (array $point) => self::apply($picture, (float) $point[1], (float) $point[2]), $points),
        ];
    }

    /**
     * Where an element's own coordinates land on the layout: its transform and those of everything around it.
     * Each piece's nested <svg> is drawn at its own size, so it only moves what is inside.
     *
     * @return Matrix
     */
    private static function position(DOMElement $element): array
    {
        $matrix = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];

        for ($node = $element; $node instanceof DOMElement; $node = $node->parentNode) {
            $own = $node->localName === 'svg'
                ? [1.0, 0.0, 0.0, 1.0, (float) $node->getAttribute('x'), (float) $node->getAttribute('y')]
                : self::transform($node->getAttribute('transform'));
            $matrix = self::multiply($own, $matrix);
        }

        return $matrix;
    }

    /** @return Matrix */
    private static function transform(string $value): array
    {
        $matrix = [1.0, 0.0, 0.0, 1.0, 0.0, 0.0];
        preg_match_all('/(translate|rotate|scale)\(([^)]*)\)/', $value, $steps, PREG_SET_ORDER);

        foreach ($steps as $step) {
            $n = array_map(floatval(...), preg_split('/[\s,]+/', trim($step[2])) ?: []);
            $first = $n[0] ?? 0.0;

            if ($step[1] === 'translate') {
                $matrix = self::multiply($matrix, [1.0, 0.0, 0.0, 1.0, $first, $n[1] ?? 0.0]);
            } elseif ($step[1] === 'scale') {
                $matrix = self::multiply($matrix, [$first, 0.0, 0.0, $n[1] ?? $first, 0.0, 0.0]);
            } else {
                [$cos, $sin, $x, $y] = [cos(deg2rad($first)), sin(deg2rad($first)), $n[1] ?? 0.0, $n[2] ?? 0.0];
                $matrix = self::multiply($matrix, [$cos, $sin, -$sin, $cos, $x - $cos * $x + $sin * $y, $y - $sin * $x - $cos * $y]);
            }
        }

        return $matrix;
    }

    /**
     * The inner matrix applied first, then the outer one. Same order of numbers as SVG's matrix().
     *
     * @param  Matrix  $outer
     * @param  Matrix  $inner
     * @return Matrix
     */
    public static function multiply(array $outer, array $inner): array
    {
        return [
            $outer[0] * $inner[0] + $outer[2] * $inner[1],
            $outer[1] * $inner[0] + $outer[3] * $inner[1],
            $outer[0] * $inner[2] + $outer[2] * $inner[3],
            $outer[1] * $inner[2] + $outer[3] * $inner[3],
            $outer[0] * $inner[4] + $outer[2] * $inner[5] + $outer[4],
            $outer[1] * $inner[4] + $outer[3] * $inner[5] + $outer[5],
        ];
    }

    /**
     * @param  Matrix  $matrix
     * @return array{0: float, 1: float}
     */
    private static function apply(array $matrix, float $x, float $y): array
    {
        return [$matrix[0] * $x + $matrix[2] * $y + $matrix[4], $matrix[1] * $x + $matrix[3] * $y + $matrix[5]];
    }

    private static function load(string $svg): DOMDocument
    {
        $doc = new DOMDocument;

        if (! @$doc->loadXML($svg, LIBXML_NONET)) {
            throw new RuntimeException('The print layout could not be read.');
        }

        return $doc;
    }

    /** @return list<DOMElement> */
    private static function printGroups(DOMDocument $doc): array
    {
        $groups = [];

        foreach ((new DOMXPath($doc))->query("//*[local-name()='g'][@id]") ?: [] as $group) {
            if ($group instanceof DOMElement && str_ends_with($group->getAttribute('id'), '-print')) {
                $groups[] = $group;
            }
        }

        return $groups;
    }

    /** @return list<DOMElement> */
    private static function children(DOMElement $group): array
    {
        return array_values(array_filter(iterator_to_array($group->childNodes, false), fn ($child) => $child instanceof DOMElement));
    }
}
