<?php

/*
 * Demo bridge to a self-hosted WhatsApp gateway (WAHA) linked to a spare number.
 * Unofficial, so it is for development and the university demo, not the real shop.
 */
return [
    'enabled' => (bool) env('WHATSAPP_ENABLED', false),
    'url' => rtrim((string) env('WHATSAPP_URL', 'http://waha:3000'), '/'),
    'api_key' => (string) env('WHATSAPP_API_KEY', ''),
    'session' => (string) env('WHATSAPP_SESSION', 'default'),
    // Demo: the one phone that hears about customer messages, whichever tailor account is in use.
    'tailor_number' => (string) env('WHATSAPP_TAILOR_NUMBER', ''),
    'webhook_secret' => (string) env('WHATSAPP_WEBHOOK_SECRET', ''),
    'email_fallback_minutes' => (int) env('WHATSAPP_EMAIL_FALLBACK_MINUTES', 120),
];
