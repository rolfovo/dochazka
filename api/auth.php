<?php
declare(strict_types=1);

require_once __DIR__ . '/auth_lib.php';

const AUTH_MAX_BODY_BYTES = 1048576;

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        authSendJson(['authenticated' => authIsAuthenticated()]);
    }

    if ($method === 'POST') {
        $payload = authReadJsonBody();

        if (($payload['action'] ?? '') === 'logout') {
            authLogout();
            authSendJson(['ok' => true]);
        }

        $password = (string)($payload['password'] ?? '');
        if (!authLogin($password)) {
            authSendJson(['error' => 'Invalid password.'], 401);
        }

        authSendJson(['ok' => true]);
    }

    authSendJson(['error' => 'Method Not Allowed'], 405);
} catch (Throwable $error) {
    authSendJson(['error' => $error->getMessage() ?: 'Server error'], 500);
}

function authReadJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > AUTH_MAX_BODY_BYTES) {
        authSendJson(['error' => 'Invalid request body.'], 400);
    }

    $decoded = json_decode($raw === '' ? '{}' : $raw, true);
    if (!is_array($decoded)) {
        authSendJson(['error' => 'Invalid JSON request body.'], 400);
    }

    return $decoded;
}
