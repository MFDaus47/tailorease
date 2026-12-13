<?php

use App\Models\Order;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->tailor = User::factory()->tailor()->create();
    $this->customer = User::factory()->create(['name' => 'Aina']);
});

test('the calendar lists open orders on their due month and leaves out finished ones', function () {
    $open = Order::factory()->forCustomer($this->customer)->inProduction()->create(['due_date' => '2027-03-10', 'order_name' => 'Club tees']);
    Order::factory()->forCustomer($this->customer)->completed()->create(['due_date' => '2027-03-11']);
    Order::factory()->forCustomer($this->customer)->accepted()->create(['due_date' => '2027-04-02']);

    $this->actingAs($this->tailor)->get(route('calendar', ['month' => '2027-03']))
        ->assertInertia(fn (Assert $page) => $page
            ->component('WorkloadCalendar')
            ->where('label', 'March 2027')
            ->where('previous', '2027-02')
            ->where('next', '2027-04')
            ->where('startOffset', 0)
            ->where('daysInMonth', 31)
            ->has('orders', 1)
            ->where('orders.0.id', (string) $open->id)
            ->where('orders.0.customer', 'Aina')
            ->where('orders.0.dueDate', '2027-03-10'));
});

test('without a month it shows the current one, and a bad month is refused', function () {
    $this->actingAs($this->tailor)->get(route('calendar'))
        ->assertInertia(fn (Assert $page) => $page->where('month', now('Asia/Kuala_Lumpur')->format('Y-m')));

    $this->actingAs($this->tailor)->get(route('calendar', ['month' => 'soon']))->assertSessionHasErrors('month');
});
