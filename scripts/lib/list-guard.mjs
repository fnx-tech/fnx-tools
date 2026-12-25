// Keeps the upload tool's own list of sent files from being read over the web.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIST_FILE } from './upload-plan.mjs';

/** Refused by a rewrite: Apache checks `Require` first, and the host's own 403 page for that shows the file path. */
export const GUARD = `# The upload tool's list of sent files (${LIST_FILE}, and ${LIST_FILE}.part while it is being saved) is never served.
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteRule (^|/)${LIST_FILE.replaceAll('.', '\\.')}(\\.part)?$ - [F,L]
</IfModule>
<IfModule !mod_rewrite.c>
  <FilesMatch "^${LIST_FILE.replaceAll('.', '\\.')}(\\.part)?$">
    Require all denied
  </FilesMatch>
</IfModule>
`;

/**
 * The .htaccess text to send in place of the folder's own, or null when the folder's file already holds the guard's text (a file that only mentions the list's name is not protected).
 * A folder with no .htaccess gets a new one only when `create` is true: a folder of bare files sent into a site that has its own .htaccess must not replace it.
 */
export function guardedHtaccess(dir, create) {
  const file = join(dir, '.htaccess');
  if (!existsSync(file)) return create ? GUARD : null;
  const text = readFileSync(file, 'utf8');
  if (text.replaceAll('\r\n', '\n').includes(GUARD)) return null;
  return `${text.replace(/\s*$/, '')}\n\n${GUARD}`;
}
