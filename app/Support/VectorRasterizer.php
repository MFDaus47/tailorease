<?php

namespace App\Support;

use Illuminate\Contracts\Cache\Lock;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\Process\Exception\ProcessTimedOutException;
use Symfony\Component\Process\Process;

class VectorRasterizer
{
    /** At most this many files are drawn at once, across all users. */
    private const SLOTS = 2;

    /** Drawing one tool run longer than this is stopped. */
    private const TIMEOUT_SECONDS = 60;

    /** A PDF longer than this is refused. Only the first eight pages are drawn. */
    private const MAX_PDF_PAGES = 20;

    /**
     * @param  (callable(int, int, bool): void)|null  $onPage  Page number, page total, and whether that page has finished drawing.
     * @return array{path: string, pages: int, rasters: list<string>}
     *
     * @throws RasterizerBusy When every drawing slot is taken.
     * @throws \RuntimeException With a message that is safe to show. Tool output only goes to the log.
     */
    public function rasterize(UploadedFile $file, ?callable $onPage = null): array
    {
        set_time_limit(90);

        $slot = $this->claimSlot();

        try {
            return $this->draw($file, $onPage);
        } finally {
            $slot->release();
        }
    }

    private function claimSlot(): Lock
    {
        for ($number = 1; $number <= self::SLOTS; $number++) {
            // The lock outlives the longest request, so a crashed one frees its slot on its own.
            $lock = Cache::lock('rasterize:slot:'.$number, 120);

            if ($lock->get()) {
                return $lock;
            }
        }

        throw new RasterizerBusy('The preview service is busy. Try again in a moment.');
    }

    /**
     * @param  (callable(int, int, bool): void)|null  $onPage
     * @return array{path: string, pages: int, rasters: list<string>}
     */
    private function draw(UploadedFile $file, ?callable $onPage): array
    {
        // What the file is comes from its bytes. An .ai is a PDF or PostScript file underneath.
        $extension = UploadKind::detect((string) $file->getRealPath());

        if (! in_array($extension, ['pdf', 'eps', 'svg'], true)) {
            throw new \RuntimeException('Upload an AI, PDF, EPS, or SVG file.');
        }

        if (! $this->supports($extension)) {
            throw new \RuntimeException('This server cannot read that vector file yet.');
        }

        if ($extension === 'pdf' && $this->pageCount((string) $file->getRealPath(), 'pdf') > self::MAX_PDF_PAGES) {
            throw new \RuntimeException('That PDF has more than '.self::MAX_PDF_PAGES.' pages.');
        }

        $input = $file->getRealPath();

        if (! is_string($input) || ! is_file($input)) {
            throw new \RuntimeException('The vector file could not be read.');
        }

        // An SVG is drawn from its cleaned copy, so a link inside it cannot make the server read another file.
        $cleanSvg = null;

        if ($extension === 'svg') {
            $clean = SvgSanitizer::clean((string) file_get_contents($input));

            if ($clean === null || ($cleanSvg = tempnam(sys_get_temp_dir(), 'svg-')) === false) {
                throw new \RuntimeException('The vector file could not be read.');
            }

            file_put_contents($cleanSvg, $clean);
            $input = $cleanSvg;
        }

        $output = tempnam(sys_get_temp_dir(), 'print-');

        if ($output === false) {
            throw new \RuntimeException('The preview image could not be created.');
        }

        $png = $output.'.png';
        @unlink($output);

        $renderInput = $input;
        $copied = null;

        if (in_array($extension, ['ai', 'pdf'], true)) {
            $copied = $png.'.src.pdf';
            if (! copy($input, $copied)) {
                throw new \RuntimeException('The vector file could not be read.');
            }
            $renderInput = $copied;
        }

        $directory = $png.'-pages';

        try {
            if (! mkdir($directory) && ! is_dir($directory)) {
                throw new \RuntimeException('The preview image could not be created.');
            }

            $rendered = $this->renderPages($extension, $renderInput, $directory, $onPage);

            if ($rendered === []) {
                throw new \RuntimeException('The preview image could not be created.');
            }

            $stored = [];

            foreach ($rendered as $page) {
                $name = 'designs/'.Str::uuid().'.png';
                Storage::disk('public')->put($name, (string) file_get_contents($page));
                $stored[] = '/storage/'.$name;
            }

            return [
                'path' => $stored[0],
                'pages' => max(count($stored), $this->pageCount($input, $extension)),
                'rasters' => $stored,
            ];
        } finally {
            if (is_dir($directory)) {
                foreach (glob($directory.'/*') ?: [] as $page) {
                    @unlink($page);
                }
                @rmdir($directory);
            }
            if (is_file($png)) {
                @unlink($png);
            }
            if (is_string($copied) && is_file($copied)) {
                @unlink($copied);
            }
            if (is_string($cleanSvg) && is_file($cleanSvg)) {
                @unlink($cleanSvg);
            }
        }
    }

    public function supports(string $extension): bool
    {
        $extension = strtolower($extension);

        if ($extension === 'svg') {
            return $this->binaryExists('rsvg-convert');
        }

        if ($extension === 'eps') {
            return $this->binaryExists('gs');
        }

        return $this->binaryExists('pdftocairo') || $this->binaryExists('gs');
    }

    /**
     * The shirt may be split across pages. Sleeves are often not on page 1.
     * Eight pages is enough for a print file and keeps a long PDF from being drawn in full.
     *
     * @param  (callable(int, int, bool): void)|null  $onPage
     * @return list<string>
     */
    private function renderPages(string $extension, string $input, string $directory, ?callable $onPage = null): array
    {
        if ($extension === 'svg') {
            $onPage && $onPage(1, 1, false);
            $output = $directory.'/page-1.png';
            $this->run(['rsvg-convert', '-d', '150', '-p', '150', '-o', $output, $input]);
            $onPage && $onPage(1, 1, true);

            return is_file($output) ? [$output] : [];
        }

        if ($extension === 'eps') {
            $onPage && $onPage(1, 1, false);
            $output = $directory.'/page-1.png';
            $this->run(['gs', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=png16m', '-r72', '-dFirstPage=1', '-dLastPage=1', '-sOutputFile='.$output, $input]);
            $onPage && $onPage(1, 1, true);

            return is_file($output) ? [$output] : [];
        }

        $pages = min(8, max(1, $this->pageCount($input, 'pdf')));
        $base = $directory.'/page';
        $previewError = null;

        if ($this->binaryExists('pdftocairo')) {
            try {
                $this->renderPdfPages(['pdftocairo', '-png', '-r', '72', '-f', '1', '-l', (string) $pages, $input, $base], $base, $pages, $onPage);
                $rendered = $this->collectPages($base, $pages);

                if ($rendered !== []) {
                    return $rendered;
                }
            } catch (\RuntimeException $exception) {
                $previewError = $exception->getMessage();
            }
        }

        if ($this->binaryExists('gs')) {
            $gsBase = $directory.'/gs';
            $this->renderPdfPages(['gs', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=png16m', '-r72', '-dFirstPage=1', '-dLastPage='.$pages, '-sOutputFile='.$gsBase.'-%d.png', $input], $gsBase, $pages, $onPage);

            return $this->collectPages($gsBase, $pages);
        }

        if ($previewError !== null) {
            throw new \RuntimeException($previewError);
        }

        return [];
    }

    /**
     * @param  list<string>  $command
     * @param  (callable(int, int, bool): void)|null  $onPage
     */
    private function renderPdfPages(array $command, string $base, int $pages, ?callable $onPage): void
    {
        $onPage && $onPage(1, $pages, false);
        $process = new Process($command);
        $process->setTimeout(self::TIMEOUT_SECONDS);
        $process->start();
        $finished = 0;

        while ($process->isRunning()) {
            $this->checkTimeout($process);
            $found = count($this->collectPages($base, $pages));

            if ($found > $finished) {
                $finished = $found;
                $onPage && $onPage($finished, $pages, true);

                if ($finished < $pages) {
                    $onPage && $onPage($finished + 1, $pages, false);
                }
            }

            usleep(200000);
        }

        $process->wait();

        if (! $process->isSuccessful()) {
            $this->failed($process);
        }

        $found = count($this->collectPages($base, $pages));

        while ($finished < $found) {
            $finished++;
            $onPage && $onPage($finished, $pages, true);
        }
    }

    /**
     * @return list<string>
     */
    private function collectPages(string $base, int $pages): array
    {
        $rendered = [];

        for ($page = 1; $page <= $pages; $page++) {
            $file = $base.'-'.$page.'.png';

            if (is_file($file) && filesize($file) > 0) {
                $rendered[] = $file;
            }
        }

        return $rendered;
    }

    private function pageCount(string $input, string $extension): int
    {
        if (! in_array($extension, ['pdf', 'ai'], true) || ! $this->binaryExists('pdfinfo')) {
            return 1;
        }

        $process = new Process(['pdfinfo', $input]);
        $process->setTimeout(20);
        $process->run();

        if (preg_match('/Pages:\s+(\d+)/', $process->getOutput(), $matches) === 1) {
            return max(1, (int) $matches[1]);
        }

        return 1;
    }

    /**
     * @param  list<string>  $command
     */
    private function run(array $command): void
    {
        $process = new Process($command);
        $process->setTimeout(self::TIMEOUT_SECONDS);

        try {
            $process->run();
        } catch (ProcessTimedOutException) {
            $this->tooSlow($process);
        }

        if (! $process->isSuccessful()) {
            $this->failed($process);
        }
    }

    private function checkTimeout(Process $process): void
    {
        try {
            $process->checkTimeout();
        } catch (ProcessTimedOutException) {
            $this->tooSlow($process);
        }
    }

    /**
     * The tool's own words can hold file paths and versions, so they go to the log and the
     * customer gets a plain sentence.
     */
    private function failed(Process $process): never
    {
        Log::warning('Vector file could not be drawn', [
            'command' => $process->getCommandLine(),
            'exit_code' => $process->getExitCode(),
            'error' => mb_substr(trim($process->getErrorOutput()), 0, 2000),
        ]);

        throw new \RuntimeException('The vector file could not be read.');
    }

    private function tooSlow(Process $process): never
    {
        $process->stop(0);
        Log::warning('Vector file took too long to draw', ['command' => $process->getCommandLine(), 'limit_seconds' => self::TIMEOUT_SECONDS]);

        throw new \RuntimeException('That file took too long to draw. Try a simpler one.');
    }

    private function binaryExists(string $name): bool
    {
        $process = new Process(['which', $name]);
        $process->run();

        return $process->isSuccessful();
    }
}
