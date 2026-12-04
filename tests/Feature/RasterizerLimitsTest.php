<?php

use App\Models\User;
use App\Support\VectorRasterizer;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\Process\Process;

function rasterizePost($test, User $user, $file, string $accept = 'application/json')
{
    return $test->actingAs($user)->withHeaders(['Accept' => $accept])->post(route('designs.rasterize'), ['file' => $file]);
}

function toolExists(string $name): bool
{
    $process = new Process(['which', $name]);
    $process->run();

    return $process->isSuccessful();
}

/** A PDF with `$pages` blank pages. Tools rebuild the index, so no cross-reference table is written. */
function blankPdf(int $pages): string
{
    $objects = ['<< /Type /Catalog /Pages 2 0 R >>'];
    $kids = implode(' ', array_map(fn ($n) => (3 + $n).' 0 R', range(0, $pages - 1)));
    $objects[] = "<< /Type /Pages /Kids [$kids] /Count $pages >>";

    for ($n = 0; $n < $pages; $n++) {
        $objects[] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 50 50] >>';
    }

    $pdf = "%PDF-1.4\n";

    foreach ($objects as $index => $body) {
        $pdf .= ($index + 1)." 0 obj\n$body\nendobj\n";
    }

    return $pdf."trailer\n<< /Root 1 0 R /Size ".(count($objects) + 1)." >>\n%%EOF\n";
}

test('the seventh preview request in a minute is refused', function () {
    $user = User::factory()->create();

    foreach (range(1, 6) as $attempt) {
        rasterizePost($this, $user, upload('x.pdf', 'not a pdf'))->assertStatus(422);
    }

    rasterizePost($this, $user, upload('x.pdf', 'not a pdf'))->assertStatus(429);
});

test('the limit is per person, not shared', function () {
    $busy = User::factory()->create();
    $other = User::factory()->create();

    foreach (range(1, 7) as $attempt) {
        rasterizePost($this, $busy, upload('x.pdf', 'not a pdf'));
    }

    rasterizePost($this, $other, upload('x.pdf', 'not a pdf'))->assertStatus(422);
});

test('when both drawing slots are taken the request is told to wait', function () {
    $user = User::factory()->create();
    $one = Cache::lock('rasterize:slot:1', 60);
    $two = Cache::lock('rasterize:slot:2', 60);
    $one->get();
    $two->get();

    try {
        rasterizePost($this, $user, svgFile('shirt.svg'))
            ->assertStatus(503)
            ->assertJsonPath('message', 'The preview service is busy. Try again in a moment.');
    } finally {
        $one->release();
        $two->release();
    }
});

test('a slot is given back after a request, so the next one can run', function () {
    $user = User::factory()->create();

    rasterizePost($this, $user, svgFile('shirt.svg'));
    rasterizePost($this, $user, svgFile('shirt.svg'));

    expect(Cache::lock('rasterize:slot:1', 5)->get())->toBeTrue();
});

test('a pdf with too many pages is refused', function () {
    $user = User::factory()->create();

    rasterizePost($this, $user, upload('long.pdf', blankPdf(21)))
        ->assertStatus(422)
        ->assertJsonPath('message', 'That PDF has more than 20 pages.');
})->skip(fn () => ! toolExists('pdfinfo'), 'pdfinfo is not installed');

test('a file the tools cannot read gives a plain message with no paths or tool output', function () {
    $user = User::factory()->create();

    $response = rasterizePost($this, $user, upload('broken.pdf', "%PDF-1.4\n1 0 obj << /Broken\n"));
    $body = $response->getContent();

    expect($response->status())->toBeIn([422, 200])
        ->and($body)->not->toContain('/tmp')
        ->and($body)->not->toContain('/var/')
        ->and($body)->not->toContain('pdftocairo')
        ->and($body)->not->toContain('Error:')
        ->and($body)->not->toContain('Syntax');
});

test('what the rasterizer throws is safe to show, because the stream sends it as is', function () {
    $message = null;

    try {
        app(VectorRasterizer::class)->rasterize(upload('broken.pdf', "%PDF-1.4\n1 0 obj << /Broken\n"));
    } catch (RuntimeException $exception) {
        $message = $exception->getMessage();
    }

    expect($message)->toBeString()
        ->and($message)->not->toContain('/')
        ->and($message)->not->toContain('pdftocairo');
});

test('drawing is cut off after a minute', function () {
    $source = file_get_contents(app_path('Support/VectorRasterizer.php'));

    expect($source)->not->toContain('setTimeout(300)')
        ->and($source)->not->toContain('set_time_limit(300)')
        ->and($source)->toContain('TIMEOUT_SECONDS = 60')
        ->and($source)->not->toContain('setTimeout(120)');
});

test('the rasterizer class exists for the container', function () {
    expect(app(VectorRasterizer::class))->toBeInstanceOf(VectorRasterizer::class);
});
