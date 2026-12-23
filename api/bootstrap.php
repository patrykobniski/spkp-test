<?php
declare(strict_types=1);

function app_config(): array
{
    static $cfg;
    if ($cfg !== null) {
        return $cfg;
    }
    $path = __DIR__ . '/config.php';
    if (!is_file($path)) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => 'missing_config']);
        exit;
    }
    $cfg = require $path;
    return $cfg;
}

function backup_sqlite_before_migrate(string $path, string $suffix = ''): void
{
    if (!is_file($path)) {
        return;
    }
    $stamp = date('Ymd');
    $bak = $path . '.bak-' . $stamp . $suffix;
    if (is_file($bak)) {
        return;
    }
    copy($path, $bak);
    if (is_file($path . '-wal')) {
        copy($path . '-wal', $bak . '-wal');
    }
    if (is_file($path . '-shm')) {
        copy($path . '-shm', $bak . '-shm');
    }
}

function meta_get(PDO $pdo, string $key): ?string
{
    $stmt = $pdo->prepare('SELECT value FROM app_meta WHERE key = ?');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    return $row ? (string)$row['value'] : null;
}

function meta_set(PDO $pdo, string $key, string $value): void
{
    $pdo->prepare(
        'INSERT INTO app_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value'
    )->execute([$key, $value]);
}

function seed_plan_overrides(PDO $pdo): void
{
    if (meta_get($pdo, 'seed_week10_return') === '1') {
        return;
    }
    $seedPath = __DIR__ . '/plan-overrides-seed.json';
    if (!is_file($seedPath)) {
        return;
    }
    $raw = file_get_contents($seedPath);
    $rows = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($rows)) {
        return;
    }
    $now = gmdate('c');
    $stmt = $pdo->prepare(
        'INSERT OR IGNORE INTO plan_overrides
          (week, day_index, exercise_order, planned_sets, hint, badge, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $stmt->execute([
            (int)($row['week'] ?? 0),
            (int)($row['day_index'] ?? 0),
            (int)($row['exercise_order'] ?? 0),
            json_encode($row['planned_sets'] ?? [], JSON_UNESCAPED_UNICODE),
            $row['hint'] ?? null,
            $row['badge'] ?? null,
            $now,
        ]);
    }
    meta_set($pdo, 'seed_week10_return', '1');
}

function migrate_layout_v2(PDO $pdo, string $sqlitePath): void
{
    if (meta_get($pdo, 'seed_layout_v2') === '1') {
        return;
    }
    backup_sqlite_before_migrate($sqlitePath, '-przed-ukladem');
    $pdo->prepare(
        'DELETE FROM plan_overrides WHERE week = 10 AND day_index = 0 AND exercise_order IN (8, 9)'
    )->execute();
    $seedPath = __DIR__ . '/plan-overrides-seed.json';
    if (is_file($seedPath)) {
        $raw = file_get_contents($seedPath);
        $rows = is_string($raw) ? json_decode($raw, true) : null;
        if (is_array($rows)) {
            $now = gmdate('c');
            $stmt = $pdo->prepare(
                'INSERT INTO plan_overrides
                  (week, day_index, exercise_order, planned_sets, hint, badge, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(week, day_index, exercise_order) DO UPDATE SET
                  planned_sets=excluded.planned_sets,
                  hint=excluded.hint,
                  badge=excluded.badge,
                  updated_at=excluded.updated_at'
            );
            foreach ($rows as $row) {
                if (!is_array($row)) {
                    continue;
                }
                $stmt->execute([
                    (int)($row['week'] ?? 0),
                    (int)($row['day_index'] ?? 0),
                    (int)($row['exercise_order'] ?? 0),
                    json_encode($row['planned_sets'] ?? [], JSON_UNESCAPED_UNICODE),
                    $row['hint'] ?? null,
                    $row['badge'] ?? null,
                    $now,
                ]);
            }
        }
    }
    meta_set($pdo, 'seed_layout_v2', '1');
}

function ensure_override_name_column(PDO $pdo): void
{
    $cols = $pdo->query('PRAGMA table_info(plan_overrides)')->fetchAll();
    foreach ($cols as $col) {
        if (($col['name'] ?? '') === 'name') {
            return;
        }
    }
    $pdo->exec('ALTER TABLE plan_overrides ADD COLUMN name TEXT');
}

function migrate_jump_7b(PDO $pdo, string $sqlitePath): void
{
    if (meta_get($pdo, 'seed_jump_7b') === '1') {
        return;
    }
    backup_sqlite_before_migrate($sqlitePath, '-przed-plan-a');
    ensure_override_name_column($pdo);
    $seedPath = __DIR__ . '/plan-overrides-seed.json';
    if (is_file($seedPath)) {
        $raw = file_get_contents($seedPath);
        $rows = is_string($raw) ? json_decode($raw, true) : null;
        if (is_array($rows)) {
            $now = gmdate('c');
            $stmt = $pdo->prepare(
                'INSERT INTO plan_overrides
                  (week, day_index, exercise_order, planned_sets, hint, badge, name, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(week, day_index, exercise_order) DO UPDATE SET
                  planned_sets=excluded.planned_sets,
                  hint=excluded.hint,
                  badge=excluded.badge,
                  name=excluded.name,
                  updated_at=excluded.updated_at'
            );
            foreach ($rows as $row) {
                if (!is_array($row)) {
                    continue;
                }
                $week = (int)($row['week'] ?? 0);
                $day = (int)($row['day_index'] ?? 0);
                $order = (int)($row['exercise_order'] ?? 0);
                if (!($week >= 10 && $week <= 12 && $day === 2 && $order === 72)) {
                    continue;
                }
                $stmt->execute([
                    $week,
                    $day,
                    $order,
                    json_encode($row['planned_sets'] ?? [], JSON_UNESCAPED_UNICODE),
                    $row['hint'] ?? null,
                    $row['badge'] ?? null,
                    $row['name'] ?? null,
                    $now,
                ]);
            }
        }
    }
    meta_set($pdo, 'seed_jump_7b', '1');
}

function seed_plan_breaks(PDO $pdo): void
{
    if (meta_get($pdo, 'seed_breaks') === '1') {
        return;
    }
    $count = (int)$pdo->query('SELECT COUNT(*) FROM plan_breaks')->fetchColumn();
    if ($count > 0) {
        meta_set($pdo, 'seed_breaks', '1');
        return;
    }
    $now = gmdate('c');
    $pdo->prepare(
        'INSERT INTO plan_breaks (before_week, start_date, days, label, updated_at)
         VALUES (?, ?, ?, ?, ?)'
    )->execute([10, '2026-12-21', 7, 'Przerwa świąteczna', $now]);
    meta_set($pdo, 'seed_breaks', '1');
}

function db(): PDO
{
    static $pdo;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $cfg = app_config();
    $path = $cfg['sqlite_path'];
    $dir = dirname($path);
    if (!is_dir($dir)) {
        mkdir($dir, 0700, true);
    }
    backup_sqlite_before_migrate($path);
    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode = WAL;');
    $pdo->exec(<<<SQL
CREATE TABLE IF NOT EXISTS set_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week INTEGER NOT NULL,
  day_index INTEGER NOT NULL,
  exercise_order INTEGER NOT NULL,
  set_index INTEGER NOT NULL,
  is_extra INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  reps TEXT,
  weight_kg REAL,
  result_text TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(week, day_index, exercise_order, set_index)
);
CREATE TABLE IF NOT EXISTS week_notes (
  week INTEGER PRIMARY KEY,
  text TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS max_values (
  key TEXT PRIMARY KEY,
  value REAL NOT NULL,
  source TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS plan_overrides (
  week INTEGER NOT NULL,
  day_index INTEGER NOT NULL,
  exercise_order INTEGER NOT NULL,
  planned_sets TEXT NOT NULL,
  hint TEXT,
  badge TEXT,
  name TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (week, day_index, exercise_order)
);
CREATE TABLE IF NOT EXISTS plan_breaks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  before_week INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  days INTEGER NOT NULL,
  label TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
SQL);
    seed_plan_breaks($pdo);
    seed_plan_overrides($pdo);
    migrate_layout_v2($pdo, $path);
    migrate_jump_7b($pdo, $path);
    return $pdo;
}

function fetch_overrides(PDO $pdo): array
{
    $rows = $pdo->query(
        'SELECT week, day_index, exercise_order, planned_sets, hint, badge, name, updated_at
         FROM plan_overrides ORDER BY week, day_index, exercise_order'
    )->fetchAll();
    foreach ($rows as &$r) {
        $r['week'] = (int)$r['week'];
        $r['day_index'] = (int)$r['day_index'];
        $r['exercise_order'] = (int)$r['exercise_order'];
        $decoded = json_decode((string)$r['planned_sets'], true);
        $r['planned_sets'] = is_array($decoded) ? $decoded : [];
    }
    unset($r);
    return $rows;
}

function fetch_breaks(PDO $pdo): array
{
    $rows = $pdo->query(
        'SELECT before_week, start_date, days, label FROM plan_breaks ORDER BY before_week, start_date'
    )->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'beforeWeek' => (int)$r['before_week'],
            'startDate' => (string)$r['start_date'],
            'days' => (int)$r['days'],
            'label' => (string)$r['label'],
        ];
    }
    return $out;
}

function json_out(int $status, $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function read_json(): ?array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return null;
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : null;
}

function client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

function cookie_path(): string
{
    $cfg = app_config();
    return (string)($cfg['cookie_path'] ?? '/spkp-test/');
}

function set_session_cookie(string $token, int $days, bool $secure): void
{
    $maxAge = $days * 24 * 60 * 60;
    setcookie('spkp_session', $token, [
        'expires' => time() + $maxAge,
        'path' => cookie_path(),
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clear_session_cookie(bool $secure): void
{
    setcookie('spkp_session', '', [
        'expires' => time() - 3600,
        'path' => cookie_path(),
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function request_token(): string
{
    $cookie = $_COOKIE['spkp_session'] ?? '';
    if (is_string($cookie) && $cookie !== '') {
        return $cookie;
    }
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (is_string($auth) && preg_match('/^Bearer\s+(\S+)/i', $auth, $m)) {
        return $m[1];
    }
    return '';
}

function require_auth(): void
{
    $token = request_token();
    if ($token === '') {
        json_out(401, ['error' => 'unauthorized']);
    }
    $stmt = db()->prepare('SELECT expires_at FROM sessions WHERE token = ?');
    $stmt->execute([$token]);
    $row = $stmt->fetch();
    if (!$row || (int)$row['expires_at'] < time()) {
        if ($row) {
            db()->prepare('DELETE FROM sessions WHERE token = ?')->execute([$token]);
        }
        json_out(401, ['error' => 'unauthorized']);
    }
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (in_array($method, ['POST', 'PUT', 'DELETE', 'PATCH'], true)) {
        $hdr = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
        if ($hdr !== 'dziennik-spkp') {
            json_out(403, ['error' => 'forbidden']);
        }
    }
}

function rate_limit_ok(string $ip): bool
{
    $pdo = db();
    $now = time();
    $stmt = $pdo->prepare('SELECT * FROM login_attempts WHERE ip = ?');
    $stmt->execute([$ip]);
    $row = $stmt->fetch();
    if (!$row) {
        $pdo->prepare('INSERT INTO login_attempts (ip, count, window_start) VALUES (?, 1, ?)')
            ->execute([$ip, $now]);
        return true;
    }
    if ($now - (int)$row['window_start'] > 15 * 60) {
        $pdo->prepare('UPDATE login_attempts SET count = 1, window_start = ? WHERE ip = ?')
            ->execute([$now, $ip]);
        return true;
    }
    if ((int)$row['count'] >= 20) {
        return false;
    }
    $pdo->prepare('UPDATE login_attempts SET count = count + 1 WHERE ip = ?')->execute([$ip]);
    return true;
}
