import { mkdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import archive from "../src/data/pictures.json" with { type: "json" };

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const assets = archive.pictures.map((picture) => ({
  url: picture.archiveSrc,
  target: join(root, "public", picture.localSrc),
}));

assets.push({
  url: "https://web.archive.org/web/20250410054239im_/https://cjkgirls.com/assets/Androgyne_TB-Fj_uQo3L.woff",
  target: join(root, "public", "archive", "fonts", "Androgyne.woff"),
});

async function exists(target) {
  try {
    const info = await stat(target);
    return info.size > 1000;
  } catch {
    return false;
  }
}

async function curl(url, target) {
  await mkdir(dirname(target), { recursive: true });
  if (await exists(target)) {
    console.log(`exists ${target.replace(root + "/", "")}`);
    return;
  }

  await new Promise((resolve, reject) => {
    const child = spawn(
      "curl",
      [
        "-fL",
        "--retry",
        "5",
        "--retry-delay",
        "1",
        "--connect-timeout",
        "20",
        "--max-time",
        "180",
        "-o",
        target,
        url,
      ],
      { stdio: "inherit" },
    );
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`curl exited ${code}`));
    });
    child.on("error", reject);
  });
}

for (const asset of assets) {
  try {
    await curl(asset.url, asset.target);
  } catch (error) {
    console.warn(`failed ${asset.url}: ${error.message}`);
  }
}
