<?php

namespace App\Exceptions;

use Symfony\Component\HttpKernel\Exception\HttpException;

/** Someone else already changed the order's status, for example from another tab. */
class StaleOrderTransition extends HttpException
{
    public function __construct(public readonly string $from, public readonly string $to)
    {
        parent::__construct(409, 'This order has already moved on, so nothing was changed.');
    }
}
