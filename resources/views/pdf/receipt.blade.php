@extends('pdf._layout')

@section('body')
<table>
    <thead>
        <tr><th>Received for</th><th>Method</th><th>Reference</th><th class="right">Amount (RM)</th></tr>
    </thead>
    <tbody>
        <tr>
            <td>{{ $kind }} for order {{ $order_number }}</td>
            <td>{{ $method }}</td>
            <td>{{ $reference ?: '-' }}</td>
            <td class="right">{{ number_format($amount_sen / 100, 2) }}</td>
        </tr>
    </tbody>
</table>

<br>
<table class="totals">
    <tr><td class="right" style="width:75%">Order total</td><td class="right">RM {{ number_format($total_sen / 100, 2) }}</td></tr>
    <tr><td class="right">Paid so far</td><td class="right">RM {{ number_format($paid_sen / 100, 2) }}</td></tr>
    <tr><td class="right strong">Still to pay</td><td class="right strong">RM {{ number_format($outstanding_sen / 100, 2) }}</td></tr>
</table>
@endsection
