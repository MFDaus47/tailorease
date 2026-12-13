<?php

use App\Support\Money;

test('ringgit become whole sen without float drift', function (mixed $rm, int $sen) {
    expect(Money::toSen($rm))->toBe($sen);
})->with([
    [32.5, 3250],
    ['32.50', 3250],
    [19.99, 1999],
    [1.005, 101],
    [0, 0],
    [40, 4000],
    ['0.1', 10],
]);

test('sen become ringgit with two decimals', function () {
    expect(Money::toRm(9750))->toBe(97.5)
        ->and(Money::toRm(0))->toBe(0.0)
        ->and(Money::toRm(4875))->toBe(48.75);
});

test('sen are formatted as RM with two decimals', function () {
    expect(Money::format(9750))->toBe('RM 97.50')
        ->and(Money::format(123456))->toBe('RM 1,234.56')
        ->and(Money::format(5))->toBe('RM 0.05');
});

test('a rate is applied to sen and rounded to a whole sen', function () {
    expect(Money::rate(9750, 0.5))->toBe(4875)
        ->and(Money::rate(1001, 0.5))->toBe(501)
        ->and(Money::rate(1000, 0.3))->toBe(300);
});
