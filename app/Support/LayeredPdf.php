<?php

namespace App\Support;

use setasign\Fpdi\Fpdi;

/**
 * A PDF whose drawing is split into named layers (PDF optional content groups), which
 * Illustrator shows as layers. Imported pages are placed inside a layer with
 * openLayer() and closeLayer().
 */
class LayeredPdf extends Fpdi
{
    /** @var list<array{name: string, visible: bool, object: int}> */
    private array $layers = [];

    public function __construct()
    {
        parent::__construct('P', 'pt');
        // Optional content needs PDF 1.5 or later.
        $this->PDFVersion = '1.6';
    }

    /** @return int The layer's number, for openLayer(). */
    public function addLayer(string $name, bool $visible = true): int
    {
        $this->layers[] = ['name' => $name, 'visible' => $visible, 'object' => 0];

        return count($this->layers) - 1;
    }

    public function openLayer(int $layer): void
    {
        $this->_out('/OC /OC'.$layer.' BDC');
    }

    public function closeLayer(): void
    {
        $this->_out('EMC');
    }

    /**
     * Draws nothing outside these shapes until endClip(). Points are in the page's units, from the top left.
     *
     * @param  list<list<array{0: float, 1: float}>>  $polygons
     */
    public function clipTo(array $polygons): void
    {
        $path = '';

        foreach ($polygons as $polygon) {
            foreach ($polygon as $i => $point) {
                $path .= sprintf('%.2F %.2F %s ', $point[0], $this->h - $point[1], $i === 0 ? 'm' : 'l');
            }

            $path .= 'h ';
        }

        $this->_out('q '.$path.'W n');
    }

    public function endClip(): void
    {
        $this->_out('Q');
    }

    /**
     * Draws an imported page with a matrix instead of a box, so it can be moved, turned, stretched and mirrored.
     * The matrix takes the page's width and height as 0 to 1 from its top left, and gives points on this page
     * from its top left.
     *
     * @param  array{0: float, 1: float, 2: float, 3: float, 4: float, 5: float}  $matrix
     */
    public function placePage(string $template, array $matrix): void
    {
        $size = $this->getTemplateSize($template);

        if (! is_array($size)) {
            return;
        }

        [$a, $b, $c, $d, $e, $f] = $matrix;
        [$width, $height] = [(float) $size['width'], (float) $size['height']];
        // A PDF counts up from the bottom left, so both sides of the matrix are turned over.
        $this->_out(sprintf(
            'q %.6F %.6F %.6F %.6F %.4F %.4F cm',
            $a / $width, -$b / $width, -$c / $height, $d / $height, $c + $e, $this->h - $d - $f,
        ));
        $this->useTemplate($template, 0, $this->h - $height, $width, $height);
        $this->_out('Q');
    }

    /**
     * Fills a shape with white, a little inside its edge. Where two shapes share an edge, a screen or a
     * printer driver smooths each on its own and the lower one shines through as a pale hairline.
     *
     * @param  list<array{0: float, 1: float}>  $polygon
     * @param  float  $inset  How far inside, in the page's units.
     */
    public function layPaper(array $polygon, float $inset): void
    {
        // What the shape shares with copies of itself moved each way is the shape, made smaller all round.
        $moves = [[$inset, 0], [-$inset, 0], [0, $inset], [0, -$inset]];

        foreach ($moves as [$x, $y]) {
            $this->clipTo([array_map(fn (array $point) => [$point[0] + $x, $point[1] + $y], $polygon)]);
        }

        $this->_out(sprintf('1 g 0 0 %.2F %.2F re f', $this->w, $this->h));

        foreach ($moves as $_) {
            $this->endClip();
        }
    }

    protected function _putresources(): void
    {
        foreach ($this->layers as $i => $layer) {
            $this->_newobj();
            $this->layers[$i]['object'] = $this->n;
            $this->_put('<</Type /OCG /Name ('.$this->_escape($layer['name']).')>>');
            $this->_put('endobj');
        }

        parent::_putresources();
    }

    protected function _putresourcedict(): void
    {
        parent::_putresourcedict();

        if ($this->layers !== []) {
            $this->_put('/Properties <<');

            foreach ($this->layers as $i => $layer) {
                $this->_put('/OC'.$i.' '.$layer['object'].' 0 R');
            }

            $this->_put('>>');
        }
    }

    protected function _putcatalog(): void
    {
        parent::_putcatalog();

        if ($this->layers === []) {
            return;
        }

        $all = implode(' ', array_map(fn (array $layer) => $layer['object'].' 0 R', $this->layers));
        $off = implode(' ', array_map(fn (array $layer) => $layer['object'].' 0 R', array_filter($this->layers, fn (array $layer) => ! $layer['visible'])));
        $this->_put('/OCProperties <</OCGs ['.$all.'] /D <</Order ['.$all.'] /OFF ['.$off.']>>>>');
    }
}
