<?php

namespace App\Support;

/**
 * Every drawing slot is taken. The caller may try again shortly.
 */
class RasterizerBusy extends \RuntimeException {}
