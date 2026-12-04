<?php

use App\Support\UploadKind;

function kindOf(string $bytes): ?string
{
    $path = tempnam(sys_get_temp_dir(), 'kind');
    file_put_contents($path, $bytes);

    try {
        return UploadKind::detect($path);
    } finally {
        unlink($path);
    }
}

const PNG_BYTES = "\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR";

test('files are recognised by their content', function (string $bytes, ?string $kind) {
    expect(kindOf($bytes))->toBe($kind);
})->with([
    'png' => [PNG_BYTES, 'png'],
    'jpeg' => ["\xFF\xD8\xFF\xE0\x00\x10JFIF", 'jpg'],
    'webp' => ['RIFF'."\x24\x00\x00\x00".'WEBPVP8 ', 'webp'],
    'pdf' => ["%PDF-1.7\n%\xE2\xE3", 'pdf'],
    'postscript' => ["%!PS-Adobe-3.0 EPSF-3.0\n", 'eps'],
    'svg' => ['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>', 'svg'],
    'svg with prolog' => ["\xEF\xBB\xBF<?xml version=\"1.0\"?>\n<!-- made by hand -->\n<svg xmlns=\"http://www.w3.org/2000/svg\"/>", 'svg'],
    'html' => ['<!doctype html><html><script>alert(1)</script></html>', null],
    'html with an svg inside' => ['<html><body><svg></svg></body></html>', null],
    'php' => ['<?php system($_GET["c"]);', null],
    'windows program' => ["MZ\x90\x00\x03", null],
    'plain text' => ['hello', null],
    'empty' => ['', null],
]);

test('an svg that declares its own entities is refused', function () {
    $xxe = '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>';

    expect(kindOf($xxe))->toBeNull();
});

test('a missing file is not a kind', function () {
    expect(UploadKind::detect('/no/such/file'))->toBeNull();
});
