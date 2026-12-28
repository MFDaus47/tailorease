<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>{{ $title }} {{ $number }}</title>
<style>
    body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1e293b; }
    h1 { font-size: 22px; margin: 0; color: #14224a; }
    .muted { color: #64748b; }
    .right { text-align: right; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1f5f9; text-align: left; padding: 6px; font-size: 10px; text-transform: uppercase; color: #475569; }
    td { padding: 6px; border-bottom: 1px solid #e2e8f0; }
    .head td { border: 0; padding: 0; vertical-align: top; }
    .totals td { border: 0; padding: 3px 6px; }
    .strong { font-weight: bold; }
    .box { border: 1px solid #e2e8f0; padding: 8px; }
    .foot { margin-top: 30px; font-size: 9px; color: #64748b; }
</style>
</head>
<body>
<table class="head">
    <tr>
        <td>
            <h1>{{ $title }}</h1>
            <div class="muted">No. {{ $number }}</div>
            <div class="muted">Date {{ $date }}</div>
            @if($amended ?? null)
                <div class="muted">Amended {{ $amended }}</div>
            @endif
        </td>
        <td class="right">
            <div class="strong">{{ $shop['name'] }}</div>
            @if(filled($shop['ssm']))<div>SSM {{ $shop['ssm'] }}</div>@endif
            @if(filled($shop['address']))<div>{{ $shop['address'] }}</div>@endif
            @if($contact = implode(' · ', array_filter([$shop['phone'], $shop['email']])))<div>{{ $contact }}</div>@endif
        </td>
    </tr>
</table>

<br>
<div class="box">
    <div class="strong">{{ $customer['name'] }}@if($customer['organisation']) · {{ $customer['organisation'] }}@endif</div>
    @if($customer['phone'])<div>{{ $customer['phone'] }}</div>@endif
    @if($customer['email'])<div>{{ $customer['email'] }}</div>@endif
    <div class="muted">Order {{ $order_number }}@if($order_name) · {{ $order_name }}@endif</div>
    <div class="muted">{{ $fulfilment }}@if($delivery_address): {{ $delivery_address }}@endif</div>
</div>
<br>

@yield('body')

<div class="foot">
    This document was produced by {{ $shop['name'] }} from its order records.
</div>
</body>
</html>
