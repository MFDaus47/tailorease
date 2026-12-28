<?php

namespace App\Support;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Where customer files live. They are on the private disk, never under public/, and the
 * database keeps only their path on that disk (for example designs/{uuid}.png). A browser
 * reaches one only through a route that checks who is asking.
 */
class StoredFile
{
    public static function disk(): Filesystem
    {
        return Storage::disk('local');
    }

    /**
     * Writes bytes under a server-made name and returns the path on the private disk.
     */
    public static function put(string $directory, string $extension, string $contents): string
    {
        $path = trim($directory, '/').'/'.Str::uuid().'.'.$extension;
        self::disk()->put($path, $contents);

        return $path;
    }

    /**
     * A value saved before files went private: a /storage/... URL or a full http URL. It
     * still works as a link, so it is passed to the pages as it is.
     */
    public static function isLegacy(string $path): bool
    {
        return str_starts_with($path, '/storage/') || preg_match('#^https?://#i', $path) === 1;
    }

    /** The page URL for an order's file, or null when the order has none. */
    public static function orderUrl(string $orderId, string $key, mixed $path): ?string
    {
        return self::url($path, '/orders/'.$orderId.'/files/'.$key);
    }

    public static function designUrl(string $designId, string $key, mixed $path): ?string
    {
        $url = self::url($path, '/designs/'.$designId.'/files/'.$key);

        return self::versioned($url, $path);
    }

    /**
     * A file that is replaced keeps its URL, and the browser keeps a picture for five minutes. Every save
     * stores a new file name, so the name decides whether the browser asks again.
     */
    public static function versioned(?string $url, mixed $path): ?string
    {
        if ($url !== null && is_string($path) && ! self::isLegacy($path)) {
            $url .= '?v='.substr(md5($path), 0, 10);
        }

        return $url;
    }

    private static function url(mixed $path, string $route): ?string
    {
        if (! is_string($path) || $path === '') {
            return null;
        }

        return self::isLegacy($path) ? $path : $route;
    }
}
