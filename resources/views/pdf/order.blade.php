@extends('pdf._layout')

@section('body')
<table>
    <thead>
        <tr><th>Item</th><th>Size</th><th class="right">Qty</th><th class="right">Unit (RM)</th><th class="right">Amount (RM)</th></tr>
    </thead>
    <tbody>
        @foreach($lines as $line)
            <tr>
                <td>{{ $line['product'] }}</td>
                <td>{{ $line['size'] }}</td>
                <td class="right">{{ $line['quantity'] }}</td>
                <td class="right">{{ number_format($line['unit_sen'] / 100, 2) }}</td>
                <td class="right">{{ number_format($line['amount_sen'] / 100, 2) }}</td>
            </tr>
        @endforeach
        @if($delivery_fee_sen > 0)
            <tr>
                <td colspan="4">Delivery</td>
                <td class="right">{{ number_format($delivery_fee_sen / 100, 2) }}</td>
            </tr>
        @endif
    </tbody>
</table>

<br>
<table class="totals">
    <tr><td class="right" style="width:75%">Total</td><td class="right strong">RM {{ number_format($total_sen / 100, 2) }}</td></tr>
    <tr><td class="right">Deposit required</td><td class="right">RM {{ number_format($deposit_sen / 100, 2) }}</td></tr>
    <tr><td class="right">Paid so far</td><td class="right">RM {{ number_format($paid_sen / 100, 2) }}</td></tr>
    <tr><td class="right strong">Outstanding</td><td class="right strong">RM {{ number_format($outstanding_sen / 100, 2) }}</td></tr>
</table>

@if(count($payments) > 0)
    <br>
    <div class="strong">Payments received</div>
    <table>
        @foreach($payments as $payment)
            <tr><td>{{ $payment['date'] }}</td><td>{{ $payment['kind'] }}</td><td>{{ $payment['method'] }}</td><td class="right">RM {{ number_format($payment['amount_sen'] / 100, 2) }}</td></tr>
        @endforeach
    </table>
@endif

@if($due_date)
    <p class="muted">Expected by {{ $due_date }}.</p>
@endif
@if($title === 'Quotation')
    <p class="muted">This is a quotation, not a tax invoice. The price is confirmed when the shop accepts the order.</p>
@endif
@endsection
