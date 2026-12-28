<?php

use Symfony\Component\Yaml\Yaml;

function workflow(string $name): array
{
    return Yaml::parse(file_get_contents(__DIR__."/../../.github/workflows/{$name}.yml"));
}

function steps(array $workflow): string
{
    return collect($workflow['jobs'])->flatMap(fn ($job) => $job['steps'])->map(fn ($step) => ($step['run'] ?? '').' '.json_encode($step['with'] ?? []).' '.json_encode($step['env'] ?? []))->implode("\n");
}

test('both workflows run for the branches the team uses', function (string $name) {
    $workflow = workflow($name);
    // YAML turns the bare key "on" into true.
    $triggers = $workflow['on'] ?? $workflow[true];

    expect($triggers['push']['branches'])->toBe(['development', 'main'])
        ->and($triggers['pull_request']['branches'])->toBe(['development', 'main']);
})->with(['tests', 'lint']);

test('workflows only read the repository and never fix files in CI', function (string $name) {
    $workflow = workflow($name);

    expect($workflow['permissions'])->toBe(['contents' => 'read']);
    expect(steps($workflow))->not->toMatch('/npm run (lint|format)(\s|$)/')->not->toMatch('/composer lint(\s|$)/');
})->with(['tests', 'lint']);

test('the lint workflow runs every check', function () {
    $run = steps(workflow('lint'));

    expect($run)->toContain('composer lint:check')
        ->toContain('npm run lint:check')
        ->toContain('npm run format:check')
        ->toContain('npm run types:check');
});

test('the lint workflow generates the route helpers before ESLint and tsc need them', function () {
    $run = steps(workflow('lint'));

    expect($run)->toContain('wayfinder:generate')
        ->and(strpos($run, 'wayfinder:generate'))->toBeLessThan(strpos($run, 'npm run lint:check'))
        ->and(strpos($run, 'wayfinder:generate'))->toBeLessThan(strpos($run, 'npm run types:check'));
});

test('a security advisory does not stop the tests from running', function () {
    $jobs = workflow('tests')['jobs'];

    expect(steps(['jobs' => [$jobs['audit']]]))->toContain('composer audit')->toContain('npm audit')
        ->and(steps(['jobs' => [$jobs['ci']]]))->not->toContain('composer audit')->not->toContain('npm audit');
});

test('the tests workflow runs against MongoDB on the PHP version Docker uses', function () {
    $workflow = workflow('tests');
    $job = $workflow['jobs']['ci'];
    $run = steps($workflow);

    expect($job['strategy']['matrix']['php-version'])->toBe(['8.4'])
        ->and($run)->toContain('mongodb')
        ->toContain('rs.initiate')
        ->toContain('TEST_MONGODB_URI')
        ->toContain('composer types:check')
        ->toContain('php artisan test')
        ->toContain('npm test')
        ->toContain('composer audit')
        ->toContain('npm audit');
});

test('the test database address can be set from outside', function () {
    expect(file_get_contents(__DIR__.'/../bootstrap.php'))->toContain('TEST_MONGODB_URI');
});
