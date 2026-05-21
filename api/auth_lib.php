<?php
declare(strict_types=1);

const AUTH_PASSWORD_HASH = '$2y$12$oTGyxJAKqaLs4v5Yklr5Ue7Y8WTgZ.Q5rXcOWRTwje/FJUw2fB3sW';
const AUTH_SESSION_KEY = 'dochazka_authenticated';

function authStartSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    session_name('dochazka_session');
    ini_set('session.cookie_httponly', '1');
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        ini_set('session.cookie_secure', '1');
    }
    session_start();
}

function authIsAuthenticated(): bool
{
    authStartSession();
    return !empty($_SESSION[AUTH_SESSION_KEY]);
}

function authRequire(): void
{
    if (!authIsAuthenticated()) {
        authSendJson(['error' => 'Authentication required.'], 401);
    }
}

function authLogin(string $password): bool
{
    if (!password_verify($password, AUTH_PASSWORD_HASH)) {
        return false;
    }

    authStartSession();
    session_regenerate_id(true);
    $_SESSION[AUTH_SESSION_KEY] = true;
    return true;
}

function authLogout(): void
{
    authStartSession();
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }

    session_destroy();
}

function authSendJson($payload, int $status = 200)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}
