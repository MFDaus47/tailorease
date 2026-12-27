<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use DOMXPath;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\Process\Process;

/**
 * Turns the stored layout SVG into the file the shop prints from: a PDF-compatible .ai
 * with the print, the garment outline, the cut edge, the guides and an info strip on
 * separate layers. Lettering in the artwork is turned into outlines so no font is needed to
 * open it; the labels and the order details on the INFO layer stay live text in Helvetica,
 * which every machine has, so the shop can read and edit them.
 */
class AiExport
{
    /**
     * Drawn bottom to top. The layout SVG marks each part with a group id ending in one of these
     * suffixes. Layouts saved before 6 Dec 2026 used `outline` for the black cut line and `bleed`
     * for a red box round the sheet, so those still land on TEMPLATE and FINAL OUTPUT.
     */
    private const LAYERS = [
        'ARTWORK' => ['print'],
        'TEMPLATE' => ['template', 'outline'],
        'FINAL OUTPUT' => ['cut', 'bleed'],
        'GUIDES' => ['safe'],
    ];

    private const MM = 72 / 25.4;

    private const TIMEOUT_SECONDS = 60;

    /**
     * One full SVG per drawn layer. The INFO layer is text and is added by merge().
     *
     * @return array<string, string>
     */
    public function layers(string $svg): array
    {
        $source = new DOMDocument;

        if (! @$source->loadXML($svg, LIBXML_NONET) || $source->documentElement?->localName !== 'svg') {
            throw new RuntimeException('The print layout could not be read.');
        }

        // Layouts saved before they were stored compact have line breaks between a <text> and its
        // <tspan>s. They count as letters and push centred lettering sideways, so drop them.
        // (A non-breaking space is not blank to XPath, so an empty line's placeholder stays.)
        foreach ((new DOMXPath($source))->query("//*[local-name()='text' or local-name()='tspan']/text()[normalize-space(.)='']") ?: [] as $blank) {
            if ($blank instanceof \DOMText) {
                $blank->parentNode?->removeChild($blank);
            }
        }

        $layers = [];

        foreach (self::LAYERS as $name => $suffixes) {
            $doc = clone $source;
            $xpath = new DOMXPath($doc);

            foreach ($xpath->query("//*[local-name()='g'][@id]") ?: [] as $group) {
                if ($group instanceof DOMElement && preg_match('/-(print|template|outline|cut|bleed|safe)$/', $group->getAttribute('id'), $m) && ! in_array($m[1], $suffixes, true)) {
                    $group->parentNode?->removeChild($group);
                }
            }

            // librsvg cuts the bottom off lettering that sits inside a clip-path, so the bleed edge is
            // applied to the artwork as a PDF clip instead (see edges()).
            foreach ($xpath->query("//*[local-name()='g'][@clip-path]") ?: [] as $clipped) {
                if ($clipped instanceof DOMElement) {
                    $clipped->removeAttribute('clip-path');
                }
            }

            // Panel labels belong on the INFO layer only (see labels()).
            foreach ($xpath->query("//*[local-name()='svg']/*[local-name()='text']") ?: [] as $label) {
                if ($label instanceof DOMElement) {
                    $label->parentNode?->removeChild($label);
                }
            }

            $layers[$name] = (string) $doc->saveXML();
        }

        return $layers;
    }

    /**
     * The panel labels (Front, Back, ...) with their place on the page in millimetres.
     *
     * @return list<array{x: float, y: float, size: float, text: string}>
     */
    public function labels(string $svg): array
    {
        $source = new DOMDocument;

        if (! @$source->loadXML($svg, LIBXML_NONET)) {
            return [];
        }

        $labels = [];

        foreach ((new DOMXPath($source))->query("//*[local-name()='svg']/*[local-name()='text']") ?: [] as $label) {
            $panel = $label->parentNode;

            if ($label instanceof DOMElement && $panel instanceof DOMElement && trim($label->textContent) !== '') {
                $labels[] = [
                    'x' => (float) $panel->getAttribute('x') + (float) $label->getAttribute('x'),
                    'y' => (float) $panel->getAttribute('y') + (float) $label->getAttribute('y'),
                    'size' => (float) ($label->getAttribute('font-size') ?: 5),
                    'text' => trim($label->textContent),
                ];
            }
        }

        return $labels;
    }

    /**
     * The bleed edge of each piece: the shape the artwork is cut off at, in page millimetres.
     * The layout draws it as a clip-path on the piece's `-print` group.
     *
     * @return list<list<array{0: float, 1: float}>>
     */
    public function edges(string $svg): array
    {
        $source = new DOMDocument;

        if (! @$source->loadXML($svg, LIBXML_NONET)) {
            return [];
        }

        $xpath = new DOMXPath($source);
        $edges = [];

        foreach ($xpath->query("//*[local-name()='g'][@clip-path]") ?: [] as $group) {
            if (! $group instanceof DOMElement || ! preg_match('/^url\(#([^)]+)\)$/', $group->getAttribute('clip-path'), $id)) {
                continue;
            }

            $path = null;

            foreach ($xpath->query("//*[local-name()='clipPath']/*[local-name()='path']") ?: [] as $candidate) {
                if ($candidate->parentNode instanceof DOMElement && $candidate->parentNode->getAttribute('id') === $id[1]) {
                    $path = $candidate;
                    break;
                }
            }

            if (! $path instanceof DOMElement) {
                continue;
            }

            // Where the piece sits: its own <svg> offset, plus the translate that drops it below its label.
            $x = $y = 0.0;
            $translate = $group->parentNode instanceof DOMElement ? $group->parentNode->getAttribute('transform') : '';

            if (preg_match('/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/', $translate, $m)) {
                $x += (float) $m[1];
                $y += (float) $m[2];
            }

            for ($up = $group->parentNode; $up instanceof DOMElement; $up = $up->parentNode) {
                if ($up->localName === 'svg') {
                    $x += (float) $up->getAttribute('x');
                    $y += (float) $up->getAttribute('y');
                }
            }

            preg_match_all('/(-?\d*\.?\d+)[\s,]+(-?\d*\.?\d+)/', $path->getAttribute('d'), $pairs, PREG_SET_ORDER);
            $points = array_map(fn (array $pair) => [(float) $pair[1] + $x, (float) $pair[2] + $y], $pairs);

            if (count($points) >= 3 && ! preg_match('/[^MLZ\s\d.,-]/i', $path->getAttribute('d'))) {
                $edges[] = $points;
            }
        }

        return $edges;
    }

    /**
     * @param  list<string>  $info
     * @return string The .ai file's bytes.
     *
     * @throws RuntimeException With a message that is safe to show. Tool output only goes to the log.
     */
    public function build(string $svg, array $info = []): string
    {
        set_time_limit(120);
        $layers = $this->layers($svg);
        $labels = $this->labels($svg);
        $edges = $this->edges($svg);
        $dir = sys_get_temp_dir().'/ai-'.Str::uuid();
        mkdir($dir, 0700);

        try {
            $conf = $this->fontConfig($dir);
            $files = [];

            foreach (array_keys($layers) as $i => $name) {
                file_put_contents("$dir/layer$i.svg", $layers[$name]);
                $this->run(['rsvg-convert', '-f', 'pdf', '-o', "$dir/raw$i.pdf", "$dir/layer$i.svg"], $conf);
                // pdfwrite turns the artwork's lettering into outlines; pictures stay at full size.
                // Newer Ghostscript packs the PDF index into compressed streams by default, which the free
                // FPDI parser cannot read, so both kinds are switched off. Older versions ignore the flags.
                $this->run([
                    'gs', '-q', '-dBATCH', '-dNOPAUSE', '-dSAFER', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.6',
                    '-dWriteObjStms=false', '-dWriteXRefStm=false',
                    '-dNoOutputFonts', '-dAutoFilterColorImages=false', '-dColorImageFilter=/FlateEncode',
                    '-dDownsampleColorImages=false', '-dDownsampleGrayImages=false', '-dDownsampleMonoImages=false',
                    "-sOutputFile=$dir/out$i.pdf", "$dir/raw$i.pdf",
                ]);
                $files[$name] = "$dir/out$i.pdf";
            }

            return $this->merge($files, $labels, $info, $edges);
        } finally {
            File::deleteDirectory($dir);
        }
    }

    /** A fontconfig file that finds the designer fonts shipped in resources/fonts. Returns its path. */
    public function fontConfig(string $dir): string
    {
        $path = rtrim($dir, '/').'/fonts.conf';
        $fonts = htmlspecialchars(resource_path('fonts'), ENT_XML1);
        file_put_contents($path, '<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>'
            .'<include ignore_missing="yes">/etc/fonts/fonts.conf</include>'
            .'<dir>'.$fonts.'</dir><cachedir>'.htmlspecialchars(sys_get_temp_dir(), ENT_XML1).'/fontconfig-cache</cachedir></fontconfig>');

        return $path;
    }

    /**
     * @param  array<string, string>  $files  Layer name to a one-page PDF, bottom layer first.
     * @param  list<array{x: float, y: float, size: float, text: string}>  $labels
     * @param  list<string>  $info  Order number first, then one line per product.
     * @param  list<list<array{0: float, 1: float}>>  $edges  Bleed edges the artwork is cut off at.
     */
    private function merge(array $files, array $labels, array $info, array $edges): string
    {
        $pdf = new LayeredPdf;
        $pdf->SetAutoPageBreak(false);
        $header = 0.0;
        $big = 10.0;
        $first = true;

        foreach ($files as $name => $file) {
            $pdf->setSourceFile($file);
            $template = $pdf->importPage(1);

            if ($first) {
                $size = $pdf->getTemplateSize($template);

                if (! is_array($size)) {
                    throw new RuntimeException('The .ai file could not be built. Try again in a moment.');
                }

                // Room above the layout for the order details, sized to the page so they read at a glance.
                $big = max(10.0, $size['width'] / self::MM * 0.025);
                $header = $info === [] ? 0.0 : ($big * 1.5 + (count($info) - 1) * $big * 0.8 + $big * 0.4) * self::MM;
                $pdf->AddPage($size['width'] > $size['height'] + $header ? 'L' : 'P', [$size['width'], $size['height'] + $header]);
                $first = false;
            }

            $layer = $pdf->addLayer($name, $name !== 'GUIDES');
            $pdf->openLayer($layer);

            if ($name === 'ARTWORK' && $edges !== []) {
                $pdf->clipTo(array_map(fn (array $polygon) => array_map(fn (array $p) => [$p[0] * self::MM, $p[1] * self::MM + $header], $polygon), $edges));
            }

            $pdf->useTemplate($template, 0, $header);

            if ($name === 'ARTWORK' && $edges !== []) {
                $pdf->endClip();
            }

            $pdf->closeLayer();
        }

        $pdf->openLayer($pdf->addLayer('INFO'));
        $pdf->SetTextColor(17, 17, 17);

        foreach ($labels as $label) {
            $pdf->SetFont('Helvetica', '', $label['size'] * self::MM);
            $pdf->Text($label['x'] * self::MM, $label['y'] * self::MM + $header, $this->latin($label['text']));
        }

        foreach ($info as $i => $line) {
            $pdf->SetFont('Helvetica', $i === 0 ? 'B' : '', ($i === 0 ? $big : $big * 0.55) * self::MM);
            $pdf->Text(12 * self::MM, ($big * 0.5 + $big + $i * $big * 0.8) * self::MM, $this->latin($line));
        }

        $pdf->closeLayer();

        return $pdf->Output('S');
    }

    /** The PDF's built-in fonts read Windows Latin-1, so convert and let anything else become a "?". */
    private function latin(string $text): string
    {
        return mb_convert_encoding($text, 'Windows-1252', 'UTF-8');
    }

    /** @param  list<string>  $command */
    private function run(array $command, ?string $fontConfig = null): void
    {
        $process = new Process($command, null, $fontConfig ? ['FONTCONFIG_FILE' => $fontConfig] : null);
        $process->setTimeout(self::TIMEOUT_SECONDS);

        try {
            $process->run();
        } catch (\Throwable $e) {
            Log::warning('ai export tool failed', ['tool' => $command[0], 'error' => $e->getMessage()]);

            throw new RuntimeException('The .ai file could not be built. Try again in a moment.', 0, $e);
        }

        if (! $process->isSuccessful()) {
            Log::warning('ai export tool failed', ['tool' => $command[0], 'output' => $process->getErrorOutput()]);

            throw new RuntimeException('The .ai file could not be built. Try again in a moment.');
        }
    }
}
