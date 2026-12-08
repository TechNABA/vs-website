import fs from 'node:fs';
import path from 'node:path';

/**
 * Given a slug like "multi-user", looks for an image in public/images/
 * matching "multi-user.jpg", "multi-user.png", "multi-user.gif", "multi-user.webp"
 * (in that order of preference) and returns the public URL path.
 *
 * The lookup is case-insensitive, so "Multi-User.jpg" will also be found
 * for slug "multi-user" (important for cross-platform consistency between
 * macOS/Windows, where file systems are case-insensitive, and Linux/GitHub
 * Actions, which is case-sensitive).
 *
 * A cover given as a full http(s) URL is returned as it is. One given as a path starting
 * with "/" (like "/images/my-project.jpg" in template.md.example) must be a file under
 * public/, and gets `base` in front like a slug does.
 *
 * Returns null if no matching file is found.
 *
 * This runs at build time (on the Node.js file system), so there's no
 * runtime overhead and no flash of missing images in the browser.
 */
const PUBLIC_IMAGES_DIR = path.resolve('./public/images');
const PUBLIC_DIR = path.resolve('./public');
const EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

// Cache the directory listing so we don't re-scan on every card; only in the build, so that in
// `npm run dev` an image added to public/images shows up without a restart
let cachedFiles: string[] | null = null;
function listImageFiles(): string[] {
  if (import.meta.env.PROD && cachedFiles !== null) return cachedFiles;
  try {
    cachedFiles = fs.readdirSync(PUBLIC_IMAGES_DIR);
  } catch (e) {
    // run the build from the repo root: the folder is resolved from the working directory
    throw new Error(`Cannot read ${PUBLIC_IMAGES_DIR}: every card would ship without its cover. (${(e as Error).message})`);
  }
  return cachedFiles;
}

// Does public/<urlPath> exist as a file? The case is checked segment by segment: fs.existsSync accepts "Foo.jpg"
// for "foo.jpg" on Windows and macOS, and the case-sensitive Linux build would then ship a broken image
function publicFileExists(urlPath: string): boolean {
  const parts = urlPath.split('/').filter(Boolean);
  let dir = PUBLIC_DIR;
  for (const [i, part] of parts.entries()) {
    if (part === '.' || part === '..') return false;
    let entry: fs.Dirent | undefined;
    try {
      entry = fs.readdirSync(dir, { withFileTypes: true }).find((d) => d.name === part);
    } catch {
      return false;
    }
    if (!entry) return false;
    if (i === parts.length - 1) return entry.isFile();
    if (!entry.isDirectory()) return false;
    dir = path.join(dir, part);
  }
  return false;
}

export function resolveCoverImage(slug: string | undefined, base: string = '/'): string | null {
  if (!slug) return null;

  // A full URL is trusted. (a slug that merely starts with "http", like "http-streaming", is still a slug)
  if (/^https?:\/\//i.test(slug)) return slug;

  // A path starting with /: the file has to exist under public/, otherwise the card shows the placeholder
  // instead of a broken image
  if (slug.startsWith('/')) {
    return publicFileExists(slug) ? `${base}${slug}`.replace(/\/+/g, '/') : null;
  }

  const files = listImageFiles();
  const slugLower = slug.toLowerCase();

  for (const ext of EXTENSIONS) {
    // Find a file whose name (case-insensitive) matches slug + ext
    const match = files.find((f) => f.toLowerCase() === slugLower + ext);
    if (match) {
      const url = `${base}/images/${match}`.replace(/\/+/g, '/');
      return url;
    }
  }

  return null;
}

