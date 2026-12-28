@props(['url'])
<tr>
<td class="header">
<a href="{{ $url }}" style="display: inline-block; color: #14224a; font-size: 22px; font-weight: 700; text-decoration: none;">
<img src="{{ asset('logo.png') }}" class="logo" alt="{{ config('app.name', 'Tailor-Ease') }}" width="75" height="75" style="display: block; margin: 0 auto 10px;">
{!! $slot !!}
</a>
</td>
</tr>
