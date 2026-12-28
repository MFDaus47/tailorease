<?php

namespace App\Exceptions;

use Symfony\Component\HttpKernel\Exception\HttpException;

/** The order cannot move from its status to the one asked for. */
class InvalidOrderTransition extends HttpException
{
    public function __construct(public readonly string $from, public readonly string $to)
    {
        parent::__construct(422, 'This order is '.str_replace('_', ' ', $from).' now, so that step no longer fits.');
    }
}
