<?php

use App\Support\AiExport;
use Symfony\Component\Process\Process;

/** A layout shaped like production-export.ts writes it: one nested <svg> per panel, one group per layer. */
function layoutSvg(bool $withArt = true): string
{
    $png = '';

    if ($withArt) {
        $chunk = fn (string $type, string $data) => pack('N', strlen($data)).$type.$data.pack('N', crc32($type.$data));
        $raw = str_repeat("\0".str_repeat("\xC8\x1E\x3C", 400), 300);
        $png = base64_encode("\x89PNG\r\n\x1a\n".$chunk('IHDR', pack('NNCCCCC', 400, 300, 8, 2, 0, 0, 0)).$chunk('IDAT', (string) gzcompress($raw)).$chunk('IEND', ''));
    }

    $art = $withArt
        ? '<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#ff9a3c"/><stop offset="1" stop-color="#1d3f8f"/></linearGradient></defs>'
            .'<rect x="0" y="0" width="140" height="180" fill="url(#g)"/>'
            .'<image href="data:image/png;base64,'.$png.'" xlink:href="data:image/png;base64,'.$png.'" x="10" y="10" width="40" height="30"/>'
            .'<text font-size="14" font-family="&quot;Bebas Neue&quot;, &quot;Inter&quot;, Arial, sans-serif" fill="#ffffff" font-weight="700" text-anchor="middle"><tspan x="70" y="100">CREW</tspan></text>'
        : '';

    $panel = fn (string $id, int $x) => <<<SVG
<svg x="$x" y="12" width="140" height="188" viewBox="0 0 140 188">
  <defs><clipPath id="$id-edge"><path d="M5 0 L135 0 L145 180 L-5 180 Z"/></clipPath></defs>
  <text x="0" y="6" font-size="5" font-family="sans-serif" fill="#111111">$id</text>
  <g transform="translate(0 8)">
    <g id="$id-print" clip-path="url(#$id-edge)">$art</g>
    <g id="$id-template"><path d="M5 0 L135 0 L145 180 L-5 180 Z" fill="none" stroke="#111111" stroke-width="0.5"/></g>
    <g id="$id-cut"><path d="M10 0 L130 0 L140 180 L0 180 Z" fill="none" stroke="#ed1c24" stroke-width="0.6" stroke-dasharray="5 3"/></g>
    <g id="$id-safe"><rect x="5" y="5" width="130" height="170" fill="none" stroke="#1d4ed8" stroke-width="0.3"/></g>
  </g>
</svg>
SVG;

    return '<?xml version="1.0" encoding="UTF-8"?>'
        .'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="320mm" height="212mm" viewBox="0 0 320 212">'
        .$panel('front', 12).$panel('back', 168).'</svg>';
}

function tool(array $command): string
{
    $process = new Process($command);
    $process->run();

    return $process->getOutput();
}

function aiFile(string $bytes): string
{
    $path = tempnam(sys_get_temp_dir(), 'ai');
    file_put_contents($path, $bytes);

    return $path;
}

it('builds one page sized to the layout in millimetres', function () {
    $file = aiFile((new AiExport)->build(layoutSvg(), ['TE-1001']));

    expect(tool(['pdfinfo', $file]))->toMatch('/Pages:\s+1/');
    preg_match('/Page size:\s+([\d.]+) x ([\d.]+) pts/', tool(['pdfinfo', $file]), $m);
    // The order details sit in a strip above the 212 mm layout, so with none the page is exactly the layout.
    expect((float) $m[1])->toEqualWithDelta(320 * 72 / 25.4, 0.5)
        ->and((float) $m[2])->toBeGreaterThan(212 * 72 / 25.4);
});

it('has the layers by name and hides the guides', function () {
    $bytes = (new AiExport)->build(layoutSvg(), ['TE-1001']);

    expect(substr($bytes, 0, 5))->toBe('%PDF-');

    foreach (['ARTWORK', 'TEMPLATE', 'FINAL OUTPUT', 'GUIDES', 'INFO'] as $name) {
        expect($bytes)->toContain('/Name ('.$name.')');
    }

    expect($bytes)->toContain('/OFF [');
});

it('outlines the artwork lettering and keeps the labels and order details as live Helvetica', function () {
    $file = aiFile((new AiExport)->build(layoutSvg(), ['TE-1001', 'Crew shirt M×2']));
    $rows = array_values(array_filter(explode("\n", trim(tool(['pdffonts', $file])))));

    // Two header lines, then the built-in fonts. The "CREW" in the artwork is outlines.
    expect($rows)->toHaveCount(4)
        ->and($rows[2].$rows[3])->toContain('Helvetica')->toContain('Helvetica-Bold')
        ->and(tool(['pdftotext', $file, '-']))->toContain('TE-1001')->toContain('front')->not->toContain('CREW');
});

it('makes room above the layout for the order details', function () {
    $height = function (array $info): float {
        $file = aiFile((new AiExport)->build(layoutSvg(), $info));
        preg_match('/Page size:\s+([\d.]+) x ([\d.]+) pts/', tool(['pdfinfo', $file]), $m);

        return (float) $m[2];
    };

    expect($height(['TE-1001']))->toBeGreaterThan($height([]) + 20);
});

it('keeps the picture at full resolution (rsvg pads it by a few pixels, it never shrinks it)', function () {
    $file = aiFile((new AiExport)->build(layoutSvg(), []));

    expect(tool(['pdfimages', '-list', $file]))->toMatch('/\s40\d\s+30\d\s/');
});

it('prints a faded background as vector shapes, with no picture and nothing see-through', function () {
    $background = '<g transform="translate(140 0) scale(-1 1)"><defs><linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="180"><stop offset="0" stop-color="#0b1f4d"/><stop offset="1" stop-color="#ef2b2d"/></linearGradient></defs>'
        .'<path d="M20 20L120 20 70 160Z" fill="url(#fade)"/><path d="M30 90C50 60 90 120 110 90" fill="none" stroke="url(#fade)" stroke-width="3"/></g>';
    $svg = str_replace('clip-path="url(#front-edge)">', 'clip-path="url(#front-edge)">'.$background, layoutSvg(withArt: false));
    $bytes = (new AiExport)->build($svg, []);
    $images = array_filter(explode("\n", trim(tool(['pdfimages', '-list', aiFile($bytes)]))));

    // Two header lines and no rows: not one picture in the file.
    expect($images)->toHaveCount(2)
        ->and($bytes)->not->toContain('/SMask');

    $dir = sys_get_temp_dir().'/aibg-'.uniqid();
    mkdir($dir);
    tool(['pdftoppm', '-r', '25.4', '-png', aiFile($bytes), $dir.'/page']);
    $page = imagecreatefrompng((string) (glob($dir.'/page*.png') ?: [''])[0]);
    // 1 pixel is 1 mm here. The triangle starts 12 + 20 mm across and 12 + 8 + 20 mm down, and gets redder towards the hem.
    $red = fn (int $y): int => (imagecolorat($page, 12 + 70, 20 + $y + imagesy($page) - 212) >> 16) & 0xFF;

    expect($red(140))->toBeGreaterThan($red(30) + 80);
});

it('matches the source drawing', function () {
    $svg = layoutSvg();
    $dir = sys_get_temp_dir().'/aicmp-'.uniqid();
    mkdir($dir);
    file_put_contents($dir.'/src.svg', $svg);
    tool(['rsvg-convert', '-f', 'pdf', '-o', $dir.'/src.pdf', $dir.'/src.svg']);
    tool(['pdftoppm', '-r', '50', $dir.'/src.pdf', $dir.'/a']);
    $file = aiFile((new AiExport)->build($svg, []));
    tool(['pdftoppm', '-r', '50', $file, $dir.'/b']);

    $read = function (string $path): array {
        preg_match('/^P6\s+(\d+)\s+(\d+)\s+255\s/', file_get_contents($path), $m);

        return [(int) $m[1], (int) $m[2], substr(file_get_contents($path), -((int) $m[1] * (int) $m[2] * 3))];
    };
    [$aw, $ah, $a] = $read(glob($dir.'/a*.ppm')[0]);
    [$bw, $bh, $b] = $read(glob($dir.'/b*.ppm')[0]);

    expect([$bw, $bh])->toBe([$aw, $ah]);

    $off = 0;

    for ($i = 0; $i < $aw * $ah * 3; $i += 3) {
        // The guides layer is hidden in the .ai, so the blue inset is allowed to differ.
        if (abs(ord($a[$i]) - ord($b[$i])) > 70 || abs(ord($a[$i + 1]) - ord($b[$i + 1])) > 70 || abs(ord($a[$i + 2]) - ord($b[$i + 2])) > 70) {
            $off++;
        }
    }

    expect($off / ($aw * $ah))->toBeLessThan(0.02);
});

it('builds with no text and no art', function () {
    $bytes = (new AiExport)->build(layoutSvg(false), []);

    expect($bytes)->toContain('/Name (ARTWORK)');
});

it('resolves every designer font to its own file', function () {
    $conf = (new AiExport)->fontConfig(sys_get_temp_dir());

    foreach (['Inter', 'Poppins', 'Montserrat', 'Oswald', 'Playfair Display', 'Bebas Neue', 'Roboto', 'Open Sans'] as $family) {
        $process = new Process(['fc-match', '-f', '%{family}', $family.':bold'], null, ['FONTCONFIG_FILE' => $conf]);
        $process->run();
        expect($process->getOutput())->toContain(explode(' ', $family)[0]);
    }
});

it('refuses a broken layout with a safe message', function () {
    expect(fn () => (new AiExport)->build('not svg', []))->toThrow(RuntimeException::class);
});

it('ignores line breaks between a text and its lines in a layout saved before layouts were compact', function () {
    $svg = str_replace(
        '<text font-size="14" font-family="&quot;Bebas Neue&quot;, &quot;Inter&quot;, Arial, sans-serif" fill="#ffffff" font-weight="700" text-anchor="middle"><tspan x="70" y="100">CREW</tspan></text>',
        "<text font-size=\"14\" text-anchor=\"middle\" xml:space=\"preserve\">\n      <tspan x=\"70\" y=\"100\">CREW</tspan>\n    </text>",
        layoutSvg(),
    );

    $art = (new AiExport)->layers($svg)['ARTWORK'];

    expect($art)->toContain('<text font-size="14" text-anchor="middle" xml:space="preserve"><tspan x="70" y="100">CREW</tspan></text>');
});

it('draws the artwork out to the shaped bleed edge and keeps the cut line on its own layer', function () {
    $layers = (new AiExport)->layers(layoutSvg());

    expect($layers['ARTWORK'])->toContain('front-print')->not->toContain('stroke-dasharray')
        ->and($layers['TEMPLATE'])->toContain('front-template')->not->toContain('front-cut')
        ->and($layers['FINAL OUTPUT'])->toContain('front-cut')->toContain('stroke-dasharray="5 3"')
        ->and($layers['GUIDES'])->toContain('front-safe')->not->toContain('front-cut');
});

it('still sorts a layout saved with the older group names', function () {
    $old = str_replace(['-template"', '-cut"'], ['-outline"', '-bleed"'], layoutSvg());
    $layers = (new AiExport)->layers($old);

    expect($layers['TEMPLATE'])->toContain('front-outline')
        ->and($layers['FINAL OUTPUT'])->toContain('front-bleed')
        ->and($layers['ARTWORK'])->not->toContain('front-outline');
});

it('finds each piece\'s bleed edge in page millimetres and clips the artwork to it, not in the SVG', function () {
    $ai = new AiExport;
    $edges = $ai->edges(layoutSvg());

    expect($edges)->toHaveCount(2)
        ->and($edges[0][0])->toBe([17.0, 20.0])
        ->and($edges[1][0])->toBe([173.0, 20.0])
        ->and($ai->layers(layoutSvg())['ARTWORK'])->not->toContain('clip-path=');

    // The PDF carries the clip: the picture is cut off at the edge, not at the old rectangle.
    $file = aiFile($ai->build(layoutSvg(), []));
    $dir = sys_get_temp_dir().'/aiclip-'.uniqid();
    mkdir($dir);
    tool(['pdftoppm', '-r', '100', $file, $dir.'/c']);
    $ppm = file_get_contents(glob($dir.'/c*.ppm')[0]);
    preg_match('/^P6\s+(\d+)\s+(\d+)\s+255\s/', $ppm, $m);
    $pixel = function (float $mmX, float $mmY) use ($ppm, $m): int {
        $x = (int) round($mmX / 25.4 * 100);
        $y = (int) round($mmY / 25.4 * 100);

        return ord($ppm[strlen($ppm) - (int) $m[1] * (int) $m[2] * 3 + ($y * (int) $m[1] + $x) * 3 + 1]);
    };

    // Green channel: the white page is 255, the orange-blue picture is not.
    expect($pixel(14, 22))->toBe(255)->and($pixel(40, 60))->toBeLessThan(250);
});
