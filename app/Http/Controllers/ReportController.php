<?php

namespace App\Http\Controllers;

use App\Support\Reports;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ReportController extends Controller
{
    public function index(Request $request): Response
    {
        [$defaultFrom, $defaultTo] = Reports::defaultRange();

        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from', function (string $attribute, mixed $value, \Closure $fail) use ($request) {
                $from = $request->query('from');

                if (is_string($from) && is_string($value) && strtotime($from) !== false
                    && strtotime($value) > strtotime($from.' +'.Reports::MAX_MONTHS.' months')) {
                    $fail('A report can cover at most '.Reports::MAX_MONTHS.' months.');
                }
            }],
        ]);

        $report = Reports::forDays($data['from'] ?? $defaultFrom, $data['to'] ?? $defaultTo);

        return Inertia::render('Reports', $report->build());
    }
}
