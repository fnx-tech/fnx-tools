// Learns the host's facts through one one-time PHP file: sent with the upload tool, called once, removed again.
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFtps } from './ftps.mjs';
import { mailValues, SERVER_DIR, SERVER_ENV_FILE } from './server-build.mjs';
import { loadVars, parseEnv, targetSettings } from './upload-targets.mjs';

export const ACTIONS = ['facts', 'schema', 'mail', 'lock'];
export const API_URL = 'https://fnx.tools/api/';
export const TOKEN_HEADER = 'X-Fnx-Check';
/** The sender the server's config sample names for its mails. */
const MAIL_FROM = 'noreply@fnx.tools';
const EXPECTED_HOST = new URL(API_URL).host;
const MIN_SECRET = 6;

/** The php header every one-time file starts with: only a call carrying the token gets an answer. */
function guardCode(token) {
  const expected = createHash('sha256').update(token).digest('hex');
  return `<?php
declare(strict_types=1);
ini_set('display_errors', '0');
$expected = '${expected}';
$given = $_SERVER['HTTP_X_FNX_CHECK'] ?? '';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || !is_string($given) || !hash_equals($expected, hash('sha256', $given))) {
    http_response_code(404);
    exit;
}
header('Content-Type: application/json');
header('Cache-Control: no-store');
$in = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($in)) {
    $in = [];
}

function fnx_open(mixed $login): array
{
    if (!is_array($login) || !isset($login['dsn'], $login['user'], $login['pass'])) {
        return ['pdo' => null, 'result' => ['tested' => false]];
    }
    if (!extension_loaded('pdo_mysql')) {
        return ['pdo' => null, 'result' => ['tested' => true, 'ok' => false, 'error' => 'pdo_mysql is not loaded']];
    }
    try {
        $pdo = new PDO($login['dsn'], $login['user'], $login['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 10]);
        return ['pdo' => $pdo, 'result' => ['tested' => true, 'ok' => true, 'version' => (string) $pdo->query('SELECT VERSION()')->fetchColumn()]];
    } catch (Throwable $e) {
        return ['pdo' => null, 'result' => ['tested' => true, 'ok' => false, 'error' => get_class($e) . ' ' . (string) $e->getCode()]];
    }
}
`;
}

const FACTS_CODE = `
function fnx_folder(string $parent): array
{
    $out = ['parent' => $parent, 'parent_exists' => is_dir($parent), 'made' => false, 'written' => false, 'removed' => true];
    if (!$out['parent_exists']) {
        return $out;
    }
    $dir = rtrim($parent, '/') . '/fnx-check-' . bin2hex(random_bytes(6));
    $out['made'] = @mkdir($dir, 0700);
    if ($out['made']) {
        $file = $dir . '/t';
        $out['written'] = @file_put_contents($file, 'x') === 1 && @file_get_contents($file) === 'x';
        @unlink($file);
        @rmdir($dir);
        $out['removed'] = !is_dir($dir);
    }
    return $out;
}

$root = (string) ($_SERVER['DOCUMENT_ROOT'] ?? '');
$home = getenv('HOME') ?: (function_exists('posix_getpwuid') ? (posix_getpwuid(posix_geteuid())['dir'] ?? '') : '');
$disabled = array_filter(array_map('trim', explode(',', (string) ini_get('disable_functions'))));

$logs = [];
$bases = array_unique(array_filter([$home, $root !== '' ? dirname($root) : '']));
foreach ($bases as $base) {
    foreach (['logs', 'access-logs', 'access_logs', 'log', 'var/log'] as $sub) {
        foreach (array_slice((array) glob($base . '/' . $sub . '/*'), 0, 20) as $path) {
            if (is_file($path)) {
                $logs[] = ['path' => $path, 'readable' => is_readable($path)];
            }
        }
    }
}
foreach (['/var/log/apache2/access.log', '/var/log/httpd/access_log', '/var/log/nginx/access.log'] as $path) {
    if (file_exists($path)) {
        $logs[] = ['path' => $path, 'readable' => is_readable($path)];
    }
}

$main = fnx_open($in['db'] ?? null);
$stats = fnx_open($in['stats'] ?? null);
$dataDir = isset($in['data_dir']) && is_string($in['data_dir']) && $in['data_dir'] !== '' ? $in['data_dir'] : null;

echo json_encode([
    'php' => PHP_VERSION,
    'extensions' => get_loaded_extensions(),
    'memory_limit' => (string) ini_get('memory_limit'),
    'display_errors' => (string) ini_get('display_errors'),
    'disabled_functions' => array_values($disabled),
    'home' => $home,
    'document_root' => $root,
    'above_web_root' => $root !== '' ? fnx_folder(dirname($root)) : null,
    'data_dir' => $dataDir === null ? null : fnx_folder($dataDir),
    'database' => $main['result'],
    'stats_database' => $stats['result'],
    'mail' => ['function' => function_exists('mail') && !in_array('mail', $disabled, true), 'sendmail_path' => (string) ini_get('sendmail_path')],
    'access_logs' => $logs,
]);
`;

// Sends the admin one test mail the way the server does, then one with the host's own sender if the first is refused.
// When the request carries a Resend key, one more goes through the server's own ResendMailer (lib/mail.php on the host).
// The words and the HTML come from the server's own template (lib/mailtemplate.php) when the host has it.
const MAIL_CODE = `
$to = is_string($in['to'] ?? null) ? $in['to'] : '';
$from = is_string($in['from'] ?? null) ? $in['from'] : '';
$template = dirname(__DIR__) . '/lib/mailtemplate.php';
$check = ['subject' => 'fnx.tools mail check', 'text' => "This is a test of the mail the fnx.tools server sends. Nothing to do.\\n", 'html' => null];
if (is_file($template)) {
    try {
        require_once $template;
        $check = fnx_mail_check();
    } catch (Throwable) {
        // A broken template on the host still gets the plain check mail above.
    }
}
$tries = [];
foreach (['ours' => "From: {$from}\\r\\n", 'host' => ''] as $name => $head) {
    error_clear_last();
    $sent = mail($to, $check['subject'], $check['text'], $head . 'Content-Type: text/plain; charset=UTF-8');
    $tries[] = ['sender' => $name, 'sent' => $sent, 'error' => (string) (error_get_last()['message'] ?? '')];
    if ($sent) {
        break;
    }
}
$resend = null;
if (is_string($in['resend']['key'] ?? null)) {
    $lib = dirname(__DIR__) . '/lib/mail.php';
    if (!is_file($lib)) {
        $resend = ['tried' => false];
    } else {
        try {
            require_once $lib;
            $mailer = new ResendMailer($in['resend']['key'], $from);
            $sent = $mailer->send($to, $check['subject'], $check['text'], $check['html']);
            $resend = ['tried' => true, 'sent' => $sent, 'step' => (string) $mailer->failedStep()];
        } catch (Throwable) {
            $resend = ['tried' => true, 'sent' => false, 'step' => 'error'];
        }
    }
}
echo json_encode(['tries' => $tries, 'resend' => $resend, 'sendmail_path' => (string) ini_get('sendmail_path')]);
`;

// Not when another user owns the file: the server could no longer read its own settings.
const LOCK_CODE = `
$file = dirname(__DIR__) . '/config.php';
$owned = is_file($file) && function_exists('posix_geteuid') && fileowner($file) === posix_geteuid();
$changed = $owned && chmod($file, 0600);
clearstatcache();
echo json_encode(['found' => is_file($file), 'owned' => $owned, 'changed' => $changed, 'mode' => is_file($file) ? substr(sprintf('%o', fileperms($file)), -3) : '', 'readable' => is_readable($file)]);
`;

function schemaCode(statements) {
  const payload = Buffer.from(JSON.stringify(statements)).toString('base64');
  return `
$statements = json_decode(base64_decode('${payload}'), true);
$main = fnx_open($in['db'] ?? null);
$results = [];
if ($main['pdo'] !== null) {
    foreach ($statements as $one) {
        try {
            $main['pdo']->exec($one['sql']);
            $results[] = ['table' => $one['table'], 'ok' => true];
        } catch (Throwable $e) {
            $results[] = ['table' => $one['table'], 'ok' => false, 'error' => get_class($e) . ' ' . (string) $e->getCode()];
        }
    }
}
echo json_encode(['database' => $main['result'], 'statements' => $results]);
`;
}

/** schema.sql as { table, sql } per statement; a statement that cannot run twice stops the action. */
export function schemaStatements(sql) {
  const body = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const out = [];
  for (const [i, part] of body.split(/;[ \t]*(?:\n|$)/).entries()) {
    const text = part.trim();
    if (!text) continue;
    const match = /^CREATE TABLE IF NOT EXISTS `?(\w+)`?/i.exec(text);
    if (!match) throw new Error(`Statement ${i + 1} of schema.sql cannot be run twice: only CREATE TABLE IF NOT EXISTS is allowed.`);
    out.push({ table: match[1], sql: text });
  }
  if (!out.length) throw new Error('schema.sql holds no statement.');
  return out;
}

/** The text of the one-time file for an action. */
export function oneTimeFile(action, token, { statements } = {}) {
  if (!ACTIONS.includes(action)) throw new Error(`Unknown action "${action}". Use one of: ${ACTIONS.join(', ')}.`);
  const head = guardCode(token);
  const body = { facts: () => FACTS_CODE, schema: () => schemaCode(statements), mail: () => MAIL_CODE, lock: () => LOCK_CODE }[action]();
  return `${head}${body}\n@unlink(__FILE__);\n`;
}

const dsn = (host, name) => `mysql:host=${host};dbname=${name};charset=utf8mb4`;

/** The request body: database logins for the host to try. Needs the fields of the action; throws names only. */
export function requestBody(action, serverVars, dataDir = '') {
  if (action === 'lock') return {};
  if (action === 'mail') {
    const to = (serverVars.ADMIN_EMAIL ?? '').trim();
    if (!to) throw new Error('ADMIN_EMAIL is missing or empty in fnx-home/.server.env.');
    const mail = mailValues(serverVars);
    if (mail.problems.length) throw new Error(mail.problems.join('\n'));
    return { to, from: mail.from ?? MAIL_FROM, ...(mail.key ? { resend: { key: mail.key } } : {}) };
  }
  const need =
    action === 'facts'
      ? ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS', 'STATS_DB_NAME', 'STATS_DB_USER', 'STATS_DB_PASS']
      : ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS'];
  const missing = need.filter((n) => !(serverVars[n] ?? '').trim());
  if (missing.length) throw new Error(`${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing or empty in fnx-home/.server.env.`);
  const v = (n) => serverVars[n].trim();
  if (/[;=\s]/.test(v('DB_HOST')) || /[;=\s]/.test(v('DB_NAME'))) throw new Error('DB_HOST or DB_NAME has a character not allowed in a database address.');
  const body = { db: { dsn: dsn(v('DB_HOST'), v('DB_NAME')), user: v('DB_USER'), pass: v('DB_PASS') } };
  if (action === 'facts') {
    if (/[;=\s]/.test(v('STATS_DB_NAME'))) throw new Error('STATS_DB_NAME has a character not allowed in a database address.');
    body.stats = { dsn: dsn(v('DB_HOST'), v('STATS_DB_NAME')), user: v('STATS_DB_USER'), pass: v('STATS_DB_PASS') };
    if (dataDir) body.data_dir = dataDir;
  }
  return body;
}

/** The answer as printable lines, only fields known to this tool. */
export function formatResult(action, data) {
  const lines = [];
  const db = (title, d) => {
    if (!d || d.tested === false) lines.push(`${title}: not tested`);
    else if (d.ok) lines.push(`${title}: reachable, version ${String(d.version)}`);
    else lines.push(`${title}: NOT reachable (${String(d.error)})`);
  };
  const folder = (title, f) => {
    if (!f) lines.push(`${title}: not tested`);
    else lines.push(`${title}: ${f.parent_exists ? `made ${f.made}, written ${f.written}, removed ${f.removed}` : 'the parent folder does not exist'}`);
  };
  if (action === 'facts') {
    lines.push(`PHP ${String(data.php)}`);
    lines.push(`Extensions: ${(data.extensions ?? []).join(', ')}`);
    lines.push(`memory_limit ${String(data.memory_limit)}, display_errors "${String(data.display_errors)}"`);
    lines.push(`Disabled functions: ${(data.disabled_functions ?? []).join(', ') || 'none'}`);
    lines.push(`Home folder: ${String(data.home)}`);
    lines.push(`Web root: ${String(data.document_root)}`);
    folder('Folder above the web root', data.above_web_root);
    folder('Data folder', data.data_dir);
    db('Database login', data.database);
    db('Statistics database login', data.stats_database);
    lines.push(
      `mail() available: ${data.mail?.function ? 'yes' : 'no'}${data.mail?.sendmail_path ? ` (sendmail_path ${String(data.mail.sendmail_path)})` : ''}`,
    );
    lines.push(`Access logs found: ${(data.access_logs ?? []).length}`);
    for (const log of data.access_logs ?? []) lines.push(`  ${String(log.path)} (${log.readable ? 'readable' : 'not readable'})`);
  } else if (action === 'mail') {
    lines.push(`sendmail_path ${String(data.sendmail_path) || 'not set'}`);
    for (const t of data.tries ?? []) lines.push(`Sender "${String(t.sender)}": ${t.sent ? 'accepted' : `REFUSED (${String(t.error) || 'no reason given'})`}`);
    if (data.resend?.tried === false) lines.push('Resend: lib/mail.php is not on the host yet. Upload the api target first.');
    else if (data.resend) lines.push(`Resend: ${data.resend.sent ? 'accepted' : `REFUSED at step "${String(data.resend.step)}"`}`);
    else lines.push('Resend: not set up (RESEND_API_KEY is empty in .server.env)');
  } else if (action === 'lock') {
    if (!data.found) lines.push('config.php: not found on the host');
    else if (!data.owned) lines.push(`config.php: mode ${String(data.mode)}, owned by another user, left as it is`);
    else lines.push(`config.php: mode ${String(data.mode)}, ${data.readable ? 'readable by the server' : 'NOT readable by the server'}`);
  } else {
    db('Database login', data.database);
    for (const s of data.statements ?? []) lines.push(`  ${String(s.table)}: ${s.ok ? 'ok' : `FAILED (${String(s.error)})`}`);
  }
  return lines;
}

/**
 * Sends the file, calls it once, removes it (also when a step fails) and returns what the host answered.
 * ftps: the operations of lib/ftps.mjs on the api folder; fetcher: fetch (tests replace it).
 * The call goes only to https on `expectedHost` and follows no redirect, so the logins in its body reach no other address.
 * Throws with `removalFailed` set when the file is still on the host; the message says which.
 */
export async function runHostCheck(
  action,
  { ftps, body, statements, fetcher = fetch, baseUrl = API_URL, expectedHost = EXPECTED_HOST, secrets = [], log = console.log },
) {
  const token = randomBytes(32).toString('hex');
  const folder = `hc-${randomBytes(16).toString('hex')}`;
  const rel = `${folder}/index.php`;
  const tmp = mkdtempSync(join(tmpdir(), 'fnx-hostcheck-'));
  const scrub = (text) => {
    let out = String(text);
    for (const s of [...secrets, token]) if (s && s.length >= MIN_SECRET) out = out.split(s).join('[hidden]');
    return out;
  };
  let failure = null;
  let data = null;
  try {
    const file = join(tmp, 'index.php');
    writeFileSync(file, oneTimeFile(action, token, { statements }), { mode: 0o600 });
    await ftps.sendFile(rel, file);
    const address = new URL(`${baseUrl}${rel}`);
    if (address.protocol !== 'https:' || address.host !== expectedHost) {
      throw new Error('The check is called only over https on the expected host; nothing was sent to it.');
    }
    const res = await fetcher(address.href, {
      redirect: 'error',
      method: 'POST',
      headers: { [TOKEN_HEADER]: token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) throw new Error(`The one-time file answered ${res.status}.`);
    try {
      data = JSON.parse(await res.text());
    } catch {
      throw new Error('The one-time file did not answer with the expected data.');
    }
  } catch (e) {
    failure = new Error(scrub(e.message));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const left = [];
  for (const step of [() => ftps.deleteFile(rel), () => ftps.deleteFile(`${rel}.part`), () => ftps.removeDir(folder)]) {
    try {
      await step();
    } catch (e) {
      left.push(scrub(e.message));
    }
  }
  if (left.length) {
    const error = new Error(
      `!!! THE ONE-TIME FILE MAY STILL BE ON THE HOST: delete the folder ${folder} in api/ by hand now. ${left.join(' ')}${failure ? ` Also: ${failure.message}` : ''}`,
    );
    error.removalFailed = true;
    throw error;
  }
  if (failure) throw failure;
  const lines = formatResult(action, data).map(scrub);
  for (const line of lines) log(line);
  return { data, lines };
}

/** The whole command: reads the logins and files, then runs. */
export async function hostCheck(
  action,
  { dataDir = '', vars = loadVars(), serverEnv = SERVER_ENV_FILE, serverDir = SERVER_DIR, fetcher, baseUrl, curl, log = console.log } = {},
) {
  if (!ACTIONS.includes(action)) throw new Error(`Usage: npm run host:check -- <${ACTIONS.join('|')}> [--data-dir <folder on the host>]`);
  const { settings, problems } = targetSettings('api', vars);
  if (problems.length) throw new Error(problems.join('\n'));
  const serverVars = action === 'lock' ? {} : parseEnv(readFileSync(serverEnv, 'utf8'));
  const body = requestBody(action, serverVars, dataDir);
  const statements = action === 'schema' ? schemaStatements(readFileSync(join(serverDir, 'schema.sql'), 'utf8')) : undefined;
  const secrets = [
    settings.pass,
    settings.user,
    ...(body.to ? [body.to] : []),
    ...Object.values(body).flatMap((l) => (typeof l === 'object' ? [l.user, l.pass, l.key] : [])),
  ];
  return runHostCheck(action, { ftps: createFtps(settings, curl ? { curl } : {}), body, statements, fetcher, baseUrl, secrets, log });
}
