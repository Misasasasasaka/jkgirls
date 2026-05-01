import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const uploadsDir = path.join(rootDir, "uploads");
const publicDir = path.join(rootDir, "public");
const distDir = path.join(rootDir, "dist");
const dbPath = process.env.DATABASE_URL || path.join(dataDir, "jkgirls.sqlite");
const jwtSecret = process.env.JWT_SECRET || "jkgirls-dev-secret-change-me";
const port = Number(process.env.PORT || 4174);

mkdirSync(dataDir, { recursive: true });
mkdirSync(uploadsDir, { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON");
db.exec("PRAGMA journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS pictures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thumbnail_addr TEXT NOT NULL,
    thumbnail_width INTEGER NOT NULL,
    thumbnail_height INTEGER NOT NULL,
    local_src TEXT NOT NULL,
    archive_src TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    page TEXT NOT NULL DEFAULT '',
    colors_json TEXT NOT NULL DEFAULT '[]',
    md5 TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    video INTEGER NOT NULL DEFAULT 0,
    view_count INTEGER NOT NULL DEFAULT 0,
    tags_json TEXT NOT NULL DEFAULT '[]',
    user_id INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS likes (
    picture_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (picture_id, user_id),
    FOREIGN KEY (picture_id) REFERENCES pictures(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_pictures_user_id ON pictures(user_id);
  CREATE INDEX IF NOT EXISTS idx_likes_user_id ON likes(user_id);
`);

const archive = JSON.parse(
  readFileSync(path.join(rootDir, "src/data/pictures.json"), "utf8"),
);

const seedPicture = db.prepare(`
  INSERT OR IGNORE INTO pictures (
    id,
    thumbnail_addr,
    thumbnail_width,
    thumbnail_height,
    local_src,
    archive_src,
    source,
    page,
    colors_json,
    md5,
    name,
    video,
    view_count,
    tags_json,
    user_id,
    created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, CURRENT_TIMESTAMP)
`);

for (const picture of archive.pictures) {
  seedPicture.run(
    picture.id,
    picture.thumbnailAddr,
    picture.thumbnailWidth,
    picture.thumbnailHeight,
    picture.localSrc,
    picture.archiveSrc || "",
    picture.source || "",
    picture.page || "",
    JSON.stringify(picture.colors || []),
    picture.md5 || "",
    picture.name,
    picture.video ? 1 : 0,
    picture.view || 0,
    JSON.stringify(picture.tags || []),
  );
}

const findUserById = db.prepare("SELECT id, username, created_at FROM users WHERE id = ?");
const findUserByUsername = db.prepare(
  "SELECT id, username, password_hash, created_at FROM users WHERE username = ?",
);
const insertUser = db.prepare(
  "INSERT INTO users (username, password_hash) VALUES (?, ?)",
);
const listPicturesStatement = db.prepare(`
  SELECT
    pictures.*,
    COUNT(likes.user_id) AS like_count,
    MAX(CASE WHEN likes.user_id = ? THEN 1 ELSE 0 END) AS liked_by_me
  FROM pictures
  LEFT JOIN likes ON likes.picture_id = pictures.id
  GROUP BY pictures.id
  ORDER BY pictures.id DESC
`);
const listUserPicturesStatement = db.prepare(`
  SELECT
    pictures.*,
    COUNT(likes.user_id) AS like_count,
    MAX(CASE WHEN likes.user_id = ? THEN 1 ELSE 0 END) AS liked_by_me
  FROM pictures
  LEFT JOIN likes ON likes.picture_id = pictures.id
  WHERE pictures.user_id = ?
  GROUP BY pictures.id
  ORDER BY pictures.id DESC
`);
const getPictureStatement = db.prepare(`
  SELECT
    pictures.*,
    COUNT(likes.user_id) AS like_count,
    MAX(CASE WHEN likes.user_id = ? THEN 1 ELSE 0 END) AS liked_by_me
  FROM pictures
  LEFT JOIN likes ON likes.picture_id = pictures.id
  WHERE pictures.id = ?
  GROUP BY pictures.id
`);
const incrementViewStatement = db.prepare(
  "UPDATE pictures SET view_count = view_count + 1 WHERE id = ?",
);
const insertLikeStatement = db.prepare(
  "INSERT OR IGNORE INTO likes (picture_id, user_id) VALUES (?, ?)",
);
const deleteLikeStatement = db.prepare(
  "DELETE FROM likes WHERE picture_id = ? AND user_id = ?",
);
const findLikeStatement = db.prepare(
  "SELECT 1 FROM likes WHERE picture_id = ? AND user_id = ?",
);
const countLikesStatement = db.prepare(
  "SELECT COUNT(*) AS count FROM likes WHERE picture_id = ?",
);
const findOwnedPictureStatement = db.prepare(
  "SELECT * FROM pictures WHERE id = ? AND user_id = ?",
);
const deleteLikesForPictureStatement = db.prepare(
  "DELETE FROM likes WHERE picture_id = ?",
);
const deletePictureStatement = db.prepare(
  "DELETE FROM pictures WHERE id = ? AND user_id = ?",
);
const insertPictureStatement = db.prepare(`
  INSERT INTO pictures (
    thumbnail_addr,
    thumbnail_width,
    thumbnail_height,
    local_src,
    archive_src,
    source,
    page,
    colors_json,
    md5,
    name,
    video,
    view_count,
    tags_json,
    user_id
  ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, 0, 0, ?, ?)
`);

function publicUser(user) {
  return user
    ? {
        id: user.id,
        username: user.username,
      }
    : null;
}

function signToken(user) {
  return jwt.sign({ sub: user.id }, jwtSecret, { expiresIn: "30d" });
}

function formatPicture(row) {
  return {
    id: row.id,
    thumbnailAddr: row.thumbnail_addr,
    thumbnailWidth: row.thumbnail_width,
    thumbnailHeight: row.thumbnail_height,
    localSrc: row.local_src,
    archiveSrc: row.archive_src,
    source: row.source,
    page: row.page,
    colors: JSON.parse(row.colors_json || "[]"),
    md5: row.md5,
    name: row.name,
    video: Boolean(row.video),
    view: row.view_count,
    viewCount: row.view_count,
    likeCount: row.like_count || 0,
    likedByMe: Boolean(row.liked_by_me),
    tags: JSON.parse(row.tags_json || "[]"),
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

function getBearerToken(req) {
  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : "";
}

function attachUser(req, _res, next) {
  const token = getBearerToken(req);
  if (!token) {
    req.user = null;
    next();
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    req.user = findUserById.get(Number(payload.sub)) || null;
  } catch {
    req.user = null;
  }
  next();
}

function requireUser(req, res, next) {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  next();
}

function validateAuthInput(username, password) {
  const cleanUsername = String(username || "").trim();
  if (!/^[A-Za-z0-9_]{3,24}$/.test(cleanUsername)) {
    return {
      error: "Username must be 3-24 letters, numbers, or underscores.",
    };
  }
  if (String(password || "").length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  return { username: cleanUsername };
}

function parseTags(rawTags) {
  return String(rawTags || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 12);
}

function normalizeExternalUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return "";

  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function uploadFilePathFromLocalSrc(localSrc) {
  if (!String(localSrc || "").startsWith("/uploads/")) return "";
  const relativePath = String(localSrc).replace(/^\/uploads\//, "");
  const absolutePath = path.resolve(uploadsDir, relativePath);
  if (!absolutePath.startsWith(path.resolve(uploadsDir) + path.sep)) return "";
  return absolutePath;
}

function rgbToHex({ r, g, b }) {
  return [r, g, b]
    .map((channel) => Math.max(0, Math.min(255, Math.round(channel))))
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^/, "#")
    .toUpperCase();
}

function rgbDistance(first, second) {
  return Math.hypot(first.r - second.r, first.g - second.g, first.b - second.b);
}

async function extractDominantColors(buffer) {
  const { data } = await sharp(buffer)
    .resize(96, 96, { fit: "inside", withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const buckets = new Map();
  for (let index = 0; index < data.length; index += 3) {
    const r = data[index];
    const g = data[index + 1];
    const b = data[index + 2];
    const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
    const bucket = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }

  const candidates = [...buckets.values()]
    .map((bucket) => ({
      count: bucket.count,
      r: bucket.r / bucket.count,
      g: bucket.g / bucket.count,
      b: bucket.b / bucket.count,
    }))
    .sort((first, second) => second.count - first.count);

  const selected = [];
  for (const candidate of candidates) {
    if (selected.every((color) => rgbDistance(color, candidate) > 42)) {
      selected.push(candidate);
    }
    if (selected.length === 3) break;
  }

  while (selected.length < 3) {
    selected.push(selected.at(-1) || { r: 192, g: 192, b: 192 });
  }

  return selected.map(rgbToHex);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
  },
  fileFilter(_req, file, callback) {
    if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new Error("Only JPG, PNG, and WebP images are supported."));
  },
});

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(attachUser);
app.use("/uploads", express.static(uploadsDir));
app.use("/archive", express.static(path.join(publicDir, "archive")));

app.post("/api/auth/register", async (req, res) => {
  const input = validateAuthInput(req.body.username, req.body.password);
  if (input.error) {
    res.status(400).json({ error: input.error });
    return;
  }

  const existing = findUserByUsername.get(input.username);
  if (existing) {
    res.status(409).json({ error: "Username is already taken." });
    return;
  }

  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const result = insertUser.run(input.username, passwordHash);
  const user = findUserById.get(result.lastInsertRowid);
  res.status(201).json({ user: publicUser(user), token: signToken(user) });
});

app.post("/api/auth/login", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const user = findUserByUsername.get(username);
  const passwordMatches =
    user && (await bcrypt.compare(String(req.body.password || ""), user.password_hash));

  if (!passwordMatches) {
    res.status(401).json({ error: "Invalid username or password." });
    return;
  }

  res.json({ user: publicUser(user), token: signToken(user) });
});

app.get("/api/auth/me", requireUser, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.get("/api/pictures", (req, res) => {
  const rows = listPicturesStatement.all(req.user?.id || -1);
  res.json({ pictures: rows.map(formatPicture) });
});

app.get("/api/me/uploads", requireUser, (req, res) => {
  const rows = listUserPicturesStatement.all(req.user.id, req.user.id);
  res.json({ pictures: rows.map(formatPicture) });
});

app.post("/api/pictures/:id/view", (req, res) => {
  const id = Number(req.params.id);
  incrementViewStatement.run(id);
  const picture = getPictureStatement.get(req.user?.id || -1, id);
  if (!picture) {
    res.status(404).json({ error: "Picture not found." });
    return;
  }
  res.json({ picture: formatPicture(picture), viewCount: picture.view_count });
});

app.post("/api/pictures/:id/like", requireUser, (req, res) => {
  const id = Number(req.params.id);
  const picture = getPictureStatement.get(req.user.id, id);
  if (!picture) {
    res.status(404).json({ error: "Picture not found." });
    return;
  }

  const liked = Boolean(findLikeStatement.get(id, req.user.id));
  if (liked) {
    deleteLikeStatement.run(id, req.user.id);
  } else {
    insertLikeStatement.run(id, req.user.id);
  }

  const count = countLikesStatement.get(id).count;
  res.json({ likedByMe: !liked, likeCount: count });
});

app.delete("/api/pictures/:id", requireUser, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const picture = findOwnedPictureStatement.get(id, req.user.id);
    if (!picture) {
      res.status(404).json({ error: "Uploaded picture not found." });
      return;
    }

    deleteLikesForPictureStatement.run(id);
    deletePictureStatement.run(id, req.user.id);

    const uploadFile = uploadFilePathFromLocalSrc(picture.local_src);
    if (uploadFile) await fs.unlink(uploadFile).catch(() => {});

    res.json({ deleted: true, id });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/api/pictures/upload",
  requireUser,
  upload.single("image"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "Image file is required." });
        return;
      }

      const optimized = await sharp(req.file.buffer)
        .rotate()
        .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer();
      const metadata = await sharp(optimized).metadata();
      const colors = await extractDominantColors(optimized);
      const now = new Date();
      const relativeDir = path.join(
        String(now.getFullYear()),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      );
      const filename = `${crypto.randomUUID()}.webp`;
      const uploadDir = path.join(uploadsDir, relativeDir);
      const absoluteFile = path.join(uploadDir, filename);
      const thumbnailAddr = path.posix.join(
        relativeDir.split(path.sep).join("/"),
        filename,
      );
      const localSrc = `/uploads/${thumbnailAddr}`;

      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(absoluteFile, optimized);

      const md5 = crypto.createHash("md5").update(optimized).digest("hex");
      const source = normalizeExternalUrl(req.body.source);
      const tags = parseTags(req.body.tags);
      const displayName = `@${req.user.username}`;
      const result = insertPictureStatement.run(
        thumbnailAddr,
        metadata.width || 1,
        metadata.height || 1,
        localSrc,
        source,
        "",
        JSON.stringify(colors),
        md5,
        displayName,
        JSON.stringify(tags),
        req.user.id,
      );
      const picture = getPictureStatement.get(req.user.id, result.lastInsertRowid);
      res.status(201).json({ picture: formatPicture(picture) });
    } catch (error) {
      next(error);
    }
  },
);

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(500).json({ error: error.message || "Server error." });
});

if (existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method === "GET" && req.accepts("html")) {
      res.sendFile(path.join(distDir, "index.html"));
      return;
    }
    next();
  });
}

app.listen(port, "127.0.0.1", () => {
  console.log(`jkgirls API listening on http://127.0.0.1:${port}`);
});
