<?php

use App\Support\SvgSanitizer;

const EVIL_SVG = <<<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10" onload="alert(1)">
  <script>alert(2)</script>
  <rect width="10" height="10" fill="red" onclick="alert(3)"/>
  <a xlink:href="javascript:alert(4)"><circle r="2"/></a>
  <image href="http://attacker.example/x.png" width="5" height="5"/>
  <image xlink:href="file:///etc/passwd" width="5" height="5"/>
  <foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml"><iframe src="//attacker.example"></iframe></div></foreignObject>
</svg>
SVG;

test('an svg loses scripts, handlers, outside references and html', function () {
    $clean = SvgSanitizer::clean(EVIL_SVG);

    expect($clean)->toBeString()
        ->and(strtolower($clean))->not->toContain('<script')
        ->and(strtolower($clean))->not->toContain('onload')
        ->and(strtolower($clean))->not->toContain('onclick')
        ->and(strtolower($clean))->not->toContain('javascript:')
        ->and(strtolower($clean))->not->toContain('foreignobject')
        ->and(strtolower($clean))->not->toContain('<iframe')
        ->and(strtolower($clean))->not->toContain('attacker.example')
        ->and(strtolower($clean))->not->toContain('file:')
        ->and($clean)->toContain('<rect')
        ->and($clean)->toContain('<circle');
});

test('a harmless svg keeps its shapes and colours', function () {
    $clean = SvgSanitizer::clean('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10" stroke="#112233" fill="none"/></svg>');

    expect($clean)->toContain('<path')->toContain('#112233')->toContain('viewBox');
});

test('inline markup has no xml declaration', function () {
    $inline = SvgSanitizer::inline('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/><script>x</script></svg>');

    expect($inline)->toStartWith('<svg')
        ->and($inline)->not->toContain('<?xml')
        ->and($inline)->not->toContain('<script')
        ->and($inline)->toContain('<rect');
});

test('something that is not an svg comes back as null', function () {
    expect(SvgSanitizer::clean('<html><body>hi</body></html>'))->toBeNull()
        ->and(SvgSanitizer::clean('not xml at all'))->toBeNull()
        ->and(SvgSanitizer::clean(''))->toBeNull();
});
