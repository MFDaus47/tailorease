<?php

namespace App\Support;

use Illuminate\Validation\ValidationException;

/**
 * A team list on an order line: one row per player, each with a name, a number and a size.
 *
 * The list is the source of the line's quantities. Whoever holds a list asks sizes() for them, so the
 * pieces that are priced, cut and printed can never disagree with the names.
 *
 * @phpstan-type Player array{name: string, number: string, size: string}
 */
final class TeamList
{
    public const MAX_PLAYERS = 300;

    public const MAX_NAME = 30;

    /**
     * Checks a list and returns it clean. A row with nothing in it is left out.
     *
     * @param  list<string>  $offered  The size codes this line is sold in
     * @param  string  $field  Where an error is reported
     * @return list<Player>
     *
     * @throws ValidationException
     */
    public static function parse(mixed $given, array $offered, string $field): array
    {
        if (! is_array($given)) {
            throw ValidationException::withMessages([$field => 'The team list could not be read.']);
        }

        $players = [];

        foreach (array_values($given) as $index => $row) {
            $row = is_array($row) ? $row : [];
            $name = self::text($row['name'] ?? null);
            $number = self::text($row['number'] ?? null);
            $size = self::text($row['size'] ?? null);

            if ($name === '' && $number === '') {
                if ($size === '') {
                    continue;
                }

                throw self::problem($field, $index, 'needs a name or a number.');
            }

            if (mb_strlen($name) > self::MAX_NAME) {
                throw self::problem($field, $index, 'has a name longer than '.self::MAX_NAME.' letters.');
            }

            // Text, not a whole number: 07 and 7 are different shirts.
            if ($number !== '' && preg_match('/^\d{1,3}$/', $number) !== 1) {
                throw self::problem($field, $index, 'needs a number from 0 to 999.');
            }

            if (! in_array($size, $offered, true)) {
                throw self::problem($field, $index, 'needs one of the sizes '.implode(', ', $offered).'.');
            }

            $players[] = ['name' => $name, 'number' => $number, 'size' => $size];
        }

        if ($players === []) {
            throw ValidationException::withMessages([$field => 'Add at least one player to the team list.']);
        }

        if (count($players) > self::MAX_PLAYERS) {
            throw ValidationException::withMessages([$field => 'A team list can hold up to '.self::MAX_PLAYERS.' players.']);
        }

        return $players;
    }

    /**
     * How many of each size the list asks for, with every offered size present.
     *
     * @param  list<Player>  $players
     * @param  list<string>  $offered
     * @return array<string, int>
     */
    public static function sizes(array $players, array $offered): array
    {
        $sizes = array_fill_keys($offered, 0);

        foreach ($players as $player) {
            $sizes[$player['size']] = ($sizes[$player['size']] ?? 0) + 1;
        }

        return $sizes;
    }

    /**
     * The list saved on an order line. Empty when the line was ordered by quantity.
     *
     * @return list<Player>
     */
    public static function of(mixed $item): array
    {
        return array_map(function (mixed $row): array {
            $row = self::plain($row);

            return [
                'name' => (string) ($row['name'] ?? ''),
                'number' => (string) ($row['number'] ?? ''),
                'size' => (string) ($row['size'] ?? ''),
            ];
        }, array_values(self::plain(self::plain($item)['players'] ?? [])));
    }

    private static function text(mixed $value): string
    {
        // Control characters would break the print layout, which is XML.
        return is_scalar($value) ? trim((string) preg_replace('/[\p{C}\s]+/u', ' ', (string) $value)) : '';
    }

    private static function problem(string $field, int $index, string $message): ValidationException
    {
        return ValidationException::withMessages([$field => 'Player '.($index + 1).' '.$message]);
    }

    /** @return array<array-key, mixed> */
    private static function plain(mixed $value): array
    {
        return $value instanceof \Traversable ? iterator_to_array($value) : (is_array($value) ? $value : []);
    }
}
