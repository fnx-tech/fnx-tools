<?php
// Merges the values on standard input (JSON) into the sample config and prints the result as a PHP file.
// Usage: php config-render.php <config.sample.php>. A string still holding the sample's CHANGE placeholder stops it, naming the key only.
declare(strict_types=1);

$over = json_decode((string) stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$config = require $argv[1];

function merge(array $base, array $over): array
{
    foreach ($over as $key => $value) {
        if (is_array($value) && !array_is_list($value) && isset($base[$key]) && is_array($base[$key])) {
            $base[$key] = merge($base[$key], $value);
        } else {
            $base[$key] = $value;
        }
    }
    return $base;
}

function placeholders(array $values, string $path = ''): array
{
    $found = [];
    foreach ($values as $key => $value) {
        $at = $path === '' ? (string) $key : $path . '.' . $key;
        if (is_array($value)) {
            $found = array_merge($found, placeholders($value, $at));
        } elseif (is_string($value) && str_contains($value, 'CHANGE')) {
            $found[] = $at;
        }
    }
    return $found;
}

$config = merge($config, $over);
$left = placeholders($config);
if ($left !== []) {
    fwrite(STDERR, implode("\n", $left));
    exit(3);
}
echo "<?php\ndeclare(strict_types=1);\n\nreturn ", var_export($config, true), ";\n";
