<?php
// Routeur du site (D-003, D-014) : aucune règle métier. Il sert les écrans
// pré-rendus de term.json, choisis et concaténés exactement comme
// renderScreen (src/term/segments.ts), l'état partagé, et applique la table
// des actions. Chaque chemin a son dossier dont l'index.php fixe ROUTE.
declare(strict_types=1);

ini_set('display_errors', '0');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

const BODY_MAX = 2048;
const JSON_TYPE = 'application/json';
const TEXT_TYPE = 'text/plain';
const ANIMATION_MAX_MS = 8000;
const CLEAR = "\e[H\e[2J";
const STATE_FILE = __DIR__ . '/etat/etat.json';
const UNPRINTABLE = '/[^\x{20}-\x{7e}\x{a0}-\x{24f}]/u';
const CONTROL = '/[\x{0}-\x{1f}\x{7f}-\x{9f}]/u';
const EDGE_SPACE = '/^[ \x{a0}\x{1680}\x{2000}-\x{200a}\x{2028}\x{2029}\x{202f}\x{205f}\x{3000}\x{feff}]+'
    . '|[ \x{a0}\x{1680}\x{2000}-\x{200a}\x{2028}\x{2029}\x{202f}\x{205f}\x{3000}\x{feff}]+$/uD';

function reply(int $status, string $type, string $body): never
{
    http_response_code($status);
    header("Content-Type: $type; charset=utf-8");
    echo $body;
    exit;
}

function encode(array $data): string
{
    return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

function fail(int $status, string $message, bool $json): never
{
    $json
        ? reply($status, JSON_TYPE, encode(['ok' => false, 'error' => $message]))
        : reply($status, TEXT_TYPE, "$message\n");
}

function chars(string $text): array
{
    return preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
}

function load_state(array $initial, bool $json): array
{
    if (!is_file(STATE_FILE)) {
        return $initial;
    }
    $stored = json_decode((string) file_get_contents(STATE_FILE), true);
    // Un état illisible n'est jamais remplacé par l'état initial : la progression serait effacée.
    return is_array($stored) ? array_replace_recursive($initial, $stored) : fail(500, "État illisible sur le serveur.", $json);
}

function lookup(array $state, string $key): mixed
{
    $value = $state;
    foreach (explode('.', $key) as $part) {
        if (!is_array($value) || !array_key_exists($part, $value)) {
            return null;
        }
        $value = $value[$part];
    }
    return $value;
}

function scalar_text(mixed $value): string
{
    return is_string($value) ? $value : json_encode($value);
}

function pick_step(mixed $value, array $steps, mixed $otherwise): mixed
{
    if (!is_int($value) && !is_float($value)) {
        return $otherwise;
    }
    $chosen = $otherwise;
    foreach ($steps as $step) {
        if ($value >= $step['atLeast']) {
            $chosen = $step['show'];
        }
    }
    return $chosen;
}

function pick(array $s, array $state, int $now, string $base): mixed
{
    if (array_key_exists('text', $s)) {
        return $s['text'];
    }
    if (array_key_exists('match', $s)) {
        $key = scalar_text(lookup($state, $s['match']));
        return array_key_exists($key, $s['cases']) ? $s['cases'][$key] : $s['otherwise'];
    }
    if (array_key_exists('range', $s)) {
        return pick_step(lookup($state, $s['range']), $s['steps'], $s['otherwise']);
    }
    if (array_key_exists('age', $s)) {
        $at = lookup($state, $s['age']);
        return pick_step(is_int($at) || is_float($at) ? $now - $at : null, $s['steps'], $s['otherwise']);
    }
    if (array_key_exists('first', $s)) {
        foreach ($s['cases'] as $id => $variant) {
            if (lookup($state, $s['first'] . '.' . $id) === $s['equals']) {
                return $variant;
            }
        }
        return $s['otherwise'];
    }
    if (array_key_exists('hours', $s)) {
        $hour = (((int) floor($now / 3600000) + $s['utcOffset']) % 24 + 24) % 24;
        return $s['hours'][$hour] ?? '';
    }
    $value = $s['insert'] === '@base' ? $base : lookup($state, $s['insert']);
    $text = $value === null ? '' : (string) preg_replace(UNPRINTABLE, '?', scalar_text($value));
    $kept = array_slice(chars($text), 0, $s['width']);
    return implode('', $kept) . (($s['pad'] ?? false) ? str_repeat(' ', $s['width'] - count($kept)) : '');
}

function render(array $segments, array $state, int $now, string $base): string
{
    $out = '';
    foreach ($segments as $segment) {
        $variant = pick($segment, $state, $now, $base);
        $out .= is_string($variant) ? $variant : render($variant, $state, $now, $base);
    }
    return $out;
}

/** Valeur d'une source de la table des actions ; lève une erreur lisible si le corps ne convient pas. */
function resolve(array $source, array $body, int $now): mixed
{
    if (array_key_exists('const', $source)) {
        return $source['const'];
    }
    if (array_key_exists('now', $source)) {
        return $now;
    }
    $field = $source['field'];
    $raw = $body[$field] ?? throw new InvalidArgumentException("Champ manquant : $field.");
    if (isset($source['values'])) {
        return is_string($raw) && in_array($raw, $source['values'], true) ? $raw
            : throw new InvalidArgumentException("Valeur non permise pour $field : " . implode(', ', $source['values']) . '.');
    }
    if (isset($source['min'])) {
        // Comme Number.isInteger côté TypeScript : un JSON 12.0 est l'entier 12.
        $integral = is_int($raw) || (is_float($raw) && abs($raw) < 1e9 && floor($raw) === $raw);
        $value = $integral || (is_string($raw) && preg_match('/^-?\d{1,9}$/D', $raw)) ? (int) $raw : null;
        return $value !== null && $value >= $source['min'] && $value <= $source['max'] ? $value
            : throw new InvalidArgumentException("$field doit être un entier entre {$source['min']} et {$source['max']}.");
    }
    // preg_replace rend null sur un UTF-8 invalide : le texte est alors refusé.
    $clean = is_string($raw) ? preg_replace(CONTROL, '', $raw) : null;
    $text = is_string($clean) ? preg_replace(EDGE_SPACE, '', $clean) : null;
    return is_string($text) && count(chars($text)) <= $source['maxLength'] ? $text
        : throw new InvalidArgumentException("$field doit être un texte de {$source['maxLength']} caractères au plus.");
}

function apply_action(array $writes, array $initial, bool $json): never
{
    $raw = (string) file_get_contents('php://input', false, null, 0, BODY_MAX + 1);
    if (strlen($raw) > BODY_MAX) {
        fail(413, 'Corps trop long : 2 Ko au plus.', $json);
    }
    $body = json_decode($raw, true);
    if (!is_array($body)) {
        parse_str($raw, $body);
    }
    $now = (int) floor(microtime(true) * 1000);
    try {
        $values = array_map(fn (array $source) => resolve($source, $body, $now), $writes);
    } catch (InvalidArgumentException $error) {
        fail(400, $error->getMessage(), $json);
    }
    $lock = fopen(__DIR__ . '/etat/etat.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        fail(500, "Écriture de l'état impossible.", $json);
    }
    $state = load_state($initial, $json);
    foreach ([...$values, 'lastSignOfLife' => $now] as $key => $value) {
        $ref = &$state;
        foreach (explode('.', (string) $key) as $part) {
            $ref = &$ref[$part];
        }
        $ref = $value;
        unset($ref);
    }
    // L'ancien état n'est remplacé que par un fichier écrit en entier.
    $saved = encode($state);
    $written = file_put_contents(STATE_FILE . '.tmp', $saved) === strlen($saved) && rename(STATE_FILE . '.tmp', STATE_FILE);
    flock($lock, LOCK_UN);
    if (!$written) {
        fail(500, "Écriture de l'état impossible.", $json);
    }
    $json ? reply(200, JSON_TYPE, encode(['ok' => true, 'state' => $state])) : reply(200, TEXT_TYPE, "Action enregistrée.\n");
}

$term = json_decode((string) file_get_contents(__DIR__ . '/term.json'), true);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$method = $method === 'HEAD' ? 'GET' : $method;
$accept = $_SERVER['HTTP_ACCEPT'] ?? '';
$json = str_contains($accept, JSON_TYPE);
$script = $_SERVER['SCRIPT_NAME'] ?? '/index.php';
$dir = substr($script, 0, (int) strrpos($script, '/'));
// Sans ROUTE, seule la racine elle-même est servie : un chemin inconnu ne doit pas devenir l'accueil.
$requested = rawurldecode((string) strtok($_SERVER['REQUEST_URI'] ?? '/', '?'));
$route = defined('ROUTE') ? ROUTE : (in_array($requested, ["$dir/", $script], true) ? '/' : '');
$prefix = substr($dir, 0, strlen($dir) - strlen(rtrim($route, '/')));
$host = preg_replace('/[^A-Za-z0-9.:\[\]-]/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
$https = !in_array($_SERVER['HTTPS'] ?? '', ['', 'off'], true);
$base = ($https ? 'https' : 'http') . "://$host$prefix/";

if ($method === 'POST' && isset($term['actions'][$route])) {
    apply_action($term['actions'][$route], $term['initialState'], $json);
}
if ($method === 'GET' && $route === '/api/etat') {
    reply(200, JSON_TYPE, encode(load_state($term['initialState'], $json)));
}
if ($method === 'GET' && isset($term['screens'][$route]) && str_contains($accept, 'text/html')) {
    $route === '/' ? reply(200, 'text/html', (string) file_get_contents(__DIR__ . '/app.html')) : header("Location: $prefix/", true, 303);
    exit;
}
if ($method === 'GET' && isset($term['screens'][$route])) {
    $screen = $term['screens'][$route];
    $state = load_state($term['initialState'], $json);
    http_response_code(200);
    header('Content-Type: ' . TEXT_TYPE . '; charset=utf-8');
    $delay = max(1, (int) ($screen['animation']['delayMs'] ?? 1));
    $frames = array_slice($screen['animation']['frames'] ?? [], 0, intdiv(ANIMATION_MAX_MS, $delay));
    foreach ($frames as $image) {
        echo CLEAR . $image;
        flush();
        usleep($delay * 1000);
    }
    echo ($frames ? CLEAR : '') . render($screen['segments'], $state, (int) floor(microtime(true) * 1000), $base);
    exit;
}
isset($term['actions'][$route])
    ? fail(405, 'Méthode non permise : utiliser POST.', $json)
    : fail(404, 'Chemin inconnu.', $json);
