<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
ini_set('session.use_strict_mode', '1');
session_name('rory_quiz');
session_set_cookie_params(['lifetime' => 0, 'path' => '/quiz/', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off', 'httponly' => true, 'samesite' => 'Strict']);
session_start();

function reply(int $status, array $body): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body);
    exit;
}
function unavailable(): void { reply(503, ['message' => 'The quiz is temporarily unavailable. Please try again later.']); }
$configPath = realpath(getenv('QUIZ_CONFIG') ?: dirname(__DIR__, 2) . '/quiz-private/config.php');
$root = realpath(dirname(__DIR__));
if (!$configPath || !$root || strpos($configPath, $root . DIRECTORY_SEPARATOR) === 0 || !is_readable($configPath)) unavailable();
$config = require $configPath;
if (!is_array($config) || !in_array($config['mode'] ?? '', ['preview', 'email'], true)) unavailable();
$privateDir = dirname($configPath);
// A separate lock survives atomic replacement of the state file.
$lock = fopen($privateDir . '/state.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX)) unavailable();
$statePath = $privateDir . '/state.json';
$state = ['users' => [], 'mail' => []];
if (is_file($statePath)) {
    $state = json_decode((string) file_get_contents($statePath), true);
    if (!is_array($state) || !isset($state['users'], $state['mail'])) unavailable();
}
function saveState(): void {
    global $privateDir, $statePath, $state;
    $temp = tempnam($privateDir, 'state-');
    if (!$temp) unavailable();
    chmod($temp, 0600);
    $json = json_encode($state);
    if ($json === false || file_put_contents($temp, $json) !== strlen($json) || !rename($temp, $statePath)) {
        @unlink($temp);
        unavailable();
    }
}
function currentUser(): ?array {
    global $state;
    if (($_SESSION['verified_until'] ?? 0) < time()) return null;
    return $state['users'][$_SESSION['email_key'] ?? ''] ?? null;
}

function canRetryQuiz(): bool {
    return currentUser() !== null
        && hash_equals(hash('sha256', 'rorymcgrath@gmail.com'), $_SESSION['email_key'] ?? '');
}
