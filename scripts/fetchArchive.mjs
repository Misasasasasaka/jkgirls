import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const dataFile = join(root, "src", "data", "pictures.json");
const imagesRoot = join(root, "public", "archive", "images");
const fontsRoot = join(root, "public", "archive", "fonts");

const LIST_URL =
  "https://web.archive.org/web/20250410054239/https://api.cjkgirls.com/api/pic/list?tags=&colors=&page=1&size=30&account=";
const IMAGE_PREFIX =
  "https://web.archive.org/web/20250410054240/https://file.cjkgirls.com/";
const FONT_URL =
  "https://web.archive.org/web/20250410054239im_/https://cjkgirls.com/assets/Androgyne_TB-Fj_uQo3L.woff";

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed ${url}: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

async function downloadFile(url, target, attempts = 4) {
  await mkdir(dirname(target), { recursive: true });
  try {
    await readFile(target);
    return;
  } catch {}

  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (!response.ok || !response.body) {
        throw new Error(
          `Failed ${url}: ${response.status} ${response.statusText}`,
        );
      }

      await pipeline(Readable.fromWeb(response.body), createWriteStream(target));
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
    }
  }
  throw lastError;
}

function normalizeSource(value) {
  if (!value) return "";
  return value.replace(
    /^https:\/\/web\.archive\.org\/web\/\d+\/https?:\/\//,
    "https://",
  );
}

const payload = await fetchJson(LIST_URL);
const rows = payload?.data?.data ?? [];

const pictures = rows.map((item) => {
  const localSrc = `/archive/images/${item.thumbnail_addr}`;
  return {
    id: item.id,
    thumbnailAddr: item.thumbnail_addr,
    thumbnailWidth: item.thumbnail_width,
    thumbnailHeight: item.thumbnail_height,
    localSrc,
    archiveSrc: `${IMAGE_PREFIX}${item.thumbnail_addr}`,
    source: normalizeSource(item.source),
    page: normalizeSource(item.page),
    colors: item.colors ?? [],
    md5: item.md5,
    name: item.name,
    video: item.video === 1,
    view: item.view,
    tags: [],
  };
});

await mkdir(join(root, "src", "data"), { recursive: true });
await mkdir(imagesRoot, { recursive: true });
await mkdir(fontsRoot, { recursive: true });

await writeFile(
  dataFile,
  `${JSON.stringify(
    {
      capturedFrom: LIST_URL,
      totalAvailableAtArchive: payload?.data?.pageination?.total ?? null,
      page: payload?.data?.pageination?.page ?? 1,
      size: pictures.length,
      pictures,
    },
    null,
    2,
  )}\n`,
);

for (const picture of pictures) {
  const target = join(imagesRoot, picture.thumbnailAddr);
  try {
    await downloadFile(picture.archiveSrc, target);
    console.log(`archived ${picture.thumbnailAddr}`);
  } catch (error) {
    console.warn(`skipped ${picture.thumbnailAddr}: ${error.message}`);
  }
}

await downloadFile(FONT_URL, join(fontsRoot, "Androgyne.woff"));

console.log(`wrote ${pictures.length} records to ${dataFile}`);
