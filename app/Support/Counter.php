<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use MongoDB\Collection;
use MongoDB\Laravel\Connection;
use MongoDB\Model\BSONDocument;
use MongoDB\Operation\FindOneAndUpdate;
use RuntimeException;

/**
 * A named running number (orders, invoices, receipts) that never repeats, even when two
 * requests ask at the same instant: MongoDB increments it in one atomic update.
 */
class Counter
{
    public static function next(string $name, int $start): int
    {
        $document = self::collection()->findOneAndUpdate(
            ['_id' => $name],
            [['$set' => ['seq' => ['$add' => [['$ifNull' => ['$seq', $start]], 1]]]]],
            [
                'upsert' => true,
                'returnDocument' => FindOneAndUpdate::RETURN_DOCUMENT_AFTER,
            ],
        );

        return $document instanceof BSONDocument || is_array($document) ? (int) ($document['seq'] ?? 0) : 0;
    }

    public static function collection(): Collection
    {
        $connection = DB::connection('mongodb');

        if (! $connection instanceof Connection) {
            throw new RuntimeException('Running numbers require the MongoDB connection.');
        }

        return $connection->getMongoDB()->selectCollection('counters');
    }
}
