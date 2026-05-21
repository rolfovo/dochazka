<?php
declare(strict_types=1);

const MAX_BODY_BYTES = 1048576;

require_once __DIR__ . '/auth_lib.php';

class HttpError extends RuntimeException
{
    /** @var int */
    public $statusCode;

    public function __construct(string $message, int $statusCode)
    {
        parent::__construct($message);
        $this->statusCode = $statusCode;
    }
}

$dataDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'data';
$dataFile = $dataDir . DIRECTORY_SEPARATOR . 'records.json';

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    authRequire();

    if ($method === 'GET') {
        sendJson(readRecords($dataFile));
    }

    if ($method === 'POST') {
        $payload = readJsonBody();

        if (($payload['action'] ?? '') === 'delete') {
            $id = validateId((string)($payload['id'] ?? ''));
            updateRecords($dataFile, static function (array $records) use ($id): array {
                return array_values(array_filter(
                    $records,
                    static function (array $record) use ($id): bool {
                        return $record['id'] !== $id;
                    }
                ));
            });
            sendJson(['ok' => true]);
        }

        $record = normalizeRecord($payload);
        updateRecords($dataFile, static function (array $records) use ($record): array {
            $updated = false;
            foreach ($records as $index => $existing) {
                if ($existing['id'] === $record['id']) {
                    $records[$index] = $record;
                    $updated = true;
                    break;
                }
            }

            if (!$updated) {
                $records[] = $record;
            }

            usort($records, 'compareRecords');
            return $records;
        });
        sendJson($record);
    }

    if ($method === 'DELETE') {
        $id = validateId((string)($_GET['id'] ?? ltrim($_SERVER['PATH_INFO'] ?? '', '/')));
        updateRecords($dataFile, static function (array $records) use ($id): array {
            return array_values(array_filter(
                $records,
                static function (array $record) use ($id): bool {
                    return $record['id'] !== $id;
                }
            ));
        });
        sendJson(['ok' => true]);
    }

    sendText('Method Not Allowed', 405);
} catch (Throwable $error) {
    $status = $error instanceof HttpError ? $error->statusCode : 500;
    sendJson(['error' => $error->getMessage() ?: 'Server error'], $status);
}

function readRecords(string $dataFile): array
{
    if (!is_file($dataFile)) {
        return [];
    }

    $handle = fopen($dataFile, 'rb');
    if ($handle === false) {
        throwHttp('Records could not be opened.', 500);
    }

    try {
        flock($handle, LOCK_SH);
        $raw = stream_get_contents($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }

    $records = decodeRecords($raw === false ? '' : $raw);
    usort($records, 'compareRecords');
    return $records;
}

function updateRecords(string $dataFile, callable $callback): array
{
    $dataDir = dirname($dataFile);
    if (!is_dir($dataDir) && !mkdir($dataDir, 0775, true) && !is_dir($dataDir)) {
        throwHttp('Data directory could not be created.', 500);
    }

    $handle = fopen($dataFile, 'c+');
    if ($handle === false) {
        throwHttp('Records could not be opened.', 500);
    }

    try {
        flock($handle, LOCK_EX);
        rewind($handle);
        $raw = stream_get_contents($handle);
        $records = decodeRecords($raw === false ? '' : $raw);
        $records = $callback($records);
        usort($records, 'compareRecords');

        rewind($handle);
        ftruncate($handle, 0);
        fwrite($handle, json_encode($records, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . PHP_EOL);
        fflush($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }

    return $records;
}

function decodeRecords(string $raw): array
{
    if (trim($raw) === '') {
        return [];
    }

    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        throwHttp('Records file contains invalid JSON.', 500);
    }

    return array_values(array_filter($decoded, 'isValidRecord'));
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false) {
        throwHttp('Request body could not be read.', 400);
    }

    if (strlen($raw) > MAX_BODY_BYTES) {
        throwHttp('Request body is too large.', 413);
    }

    $decoded = json_decode($raw === '' ? '{}' : $raw, true);
    if (!is_array($decoded)) {
        throwHttp('Invalid JSON request body.', 400);
    }

    return $decoded;
}

function normalizeRecord(array $record): array
{
    if (!isValidRecord($record)) {
        throwHttp('Invalid attendance record.', 400);
    }

    $start = timeToMinutes($record['start']);
    $end = timeToMinutes($record['end']);
    if ($end <= $start) {
        throwHttp('End time must be after start time.', 400);
    }

    return [
        'id' => $record['id'],
        'date' => $record['date'],
        'start' => $record['start'],
        'end' => $record['end'],
        'project' => trim((string)($record['project'] ?? '')),
        'description' => trim((string)($record['description'] ?? '')),
    ];
}

function isValidRecord($record): bool
{
    return is_array($record)
        && isset($record['id'], $record['date'], $record['start'], $record['end'])
        && is_string($record['id'])
        && is_string($record['date'])
        && is_string($record['start'])
        && is_string($record['end'])
        && preg_match('/^[a-zA-Z0-9_-][a-zA-Z0-9_.:-]*$/', $record['id']) === 1
        && preg_match('/^\d{4}-\d{2}-\d{2}$/', $record['date']) === 1
        && preg_match('/^\d{2}:\d{2}$/', $record['start']) === 1
        && preg_match('/^\d{2}:\d{2}$/', $record['end']) === 1;
}

function validateId(string $id): string
{
    if (preg_match('/^[a-zA-Z0-9_-][a-zA-Z0-9_.:-]*$/', $id) !== 1) {
        throwHttp('Invalid record id.', 400);
    }

    return $id;
}

function compareRecords(array $a, array $b): int
{
    return strcmp($a['date'] . ' ' . $a['start'], $b['date'] . ' ' . $b['start']);
}

function timeToMinutes(string $time): int
{
    $parts = array_map('intval', explode(':', $time));
    return $parts[0] * 60 + $parts[1];
}

function sendJson($payload, int $status = 200)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function sendText(string $text, int $status)
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $text;
    exit;
}

function throwHttp(string $message, int $statusCode)
{
    throw new HttpError($message, $statusCode);
}
