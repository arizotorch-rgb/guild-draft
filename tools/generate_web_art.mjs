import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const webRoot = path.join(projectRoot, "web_app");
const sourceRoot = path.join(webRoot, "assets", "images", "card_art");
const outputRoot = path.join(webRoot, "assets", "images", "card_art_webp");
const customWebCrops = {
  "ADV-035": { aspectRatio: 2.2, topRatio: 0.045 },
};
const collectionFiles = {
  adventurers: "adventurers.json",
  operations: "operations.json",
  guilds: "guilds.json",
  quests: "quests.json",
  dangers: "dangers.json",
};

function parseArgs(argv) {
  const args = {
    width: 960,
    quality: 76,
    force: false,
    cardIds: new Set(),
  };
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--width") {
      args.width = Number(argv[++index]);
    } else if (arg === "--quality") {
      args.quality = Number(argv[++index]);
    } else if (arg === "--card") {
      args.cardIds.add(String(argv[++index] || "").trim());
    } else if (arg === "--force") {
      args.force = true;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!Number.isFinite(args.width) || args.width < 240) throw new Error("--width must be 240 or larger");
  if (!Number.isFinite(args.quality) || args.quality < 1 || args.quality > 100) throw new Error("--quality must be 1-100");
  return args;
}

function usage() {
  return [
    "Usage:",
    "  node tools/generate_web_art.mjs [--width 960] [--quality 76] [--force]",
    "  node tools/generate_web_art.mjs --card ADV-035 --force",
    "",
    "Creates WebP files under web_app/assets/images/card_art_webp/.",
    "Original PNG files under web_app/assets/images/card_art/ are kept for print/card production.",
  ].join("\n");
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function writeJson(filePath, value) {
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function loadSharp() {
  const localRequire = createRequire(import.meta.url);
  try {
    return localRequire("sharp");
  } catch (localError) {
    const homeCandidates = [...new Set([process.env.USERPROFILE, process.env.HOME, "C:\\Users\\有地"].filter(Boolean))];
    const errors = [localError.message];
    for (const home of homeCandidates) {
      const bundledModules = path.join(
        home,
        ".cache",
        "codex-runtimes",
        "codex-primary-runtime",
        "dependencies",
        "node",
        "node_modules",
      );
      try {
        const bundledRequire = createRequire(path.join(bundledModules, "codex-tool-loader.js"));
        return bundledRequire("sharp");
      } catch (error) {
        errors.push(`${bundledModules}: ${error.message}`);
      }
    }
    throw new Error(`sharp is required. Run npm install first, then retry. Tried:\n- ${errors.join("\n- ")}`);
  }
}

async function loadBoardgameData() {
  const dataPath = path.join(webRoot, "data.js");
  const source = await fs.readFile(dataPath, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { filename: dataPath });
  return { dataPath, data: sandbox.window.BOARDGAME_DATA };
}

async function writeBoardgameData(dataPath, data) {
  await fs.writeFile(dataPath, `window.BOARDGAME_DATA = ${JSON.stringify(data, null, 2)};\n`, "utf8");
}

function webPathForArt(artPath) {
  if (!artPath || !artPath.startsWith("assets/images/card_art/")) return "";
  return artPath.replace("assets/images/card_art/", "assets/images/card_art_webp/").replace(/\.[^.]+$/i, ".webp");
}

function normalizeCollection(records, collectionName) {
  if (Array.isArray(records)) return records;
  if (records && Array.isArray(records[collectionName])) return records[collectionName];
  throw new Error(`Unsupported card collection shape: ${collectionName}`);
}

function updateRecord(records, idKey, id, webArtPath, collectionName) {
  const list = normalizeCollection(records, collectionName);
  const record = list.find((item) => item[idKey] === id);
  if (record) record.webArtPath = webArtPath;
}

async function buildSharpPipeline(sharp, sourcePath, image, args) {
  const customCrop = customWebCrops[image.cardId];
  const base = sharp(sourcePath).rotate();
  if (!customCrop) {
    return base.resize({ width: args.width, withoutEnlargement: true });
  }
  if (Number.isFinite(customCrop.topRatio)) {
    const metadata = await sharp(sourcePath).metadata();
    const cropWidth = metadata.width;
    const cropHeight = Math.min(metadata.height, Math.round(cropWidth / customCrop.aspectRatio));
    const maxTop = Math.max(0, metadata.height - cropHeight);
    const top = Math.min(Math.round(metadata.height * customCrop.topRatio), maxTop);
    return base
      .extract({ left: 0, top, width: cropWidth, height: cropHeight })
      .resize({ width: args.width, withoutEnlargement: true });
  }
  return base.resize({
    width: args.width,
    height: Math.round(args.width / customCrop.aspectRatio),
    fit: "cover",
    position: customCrop.gravity,
    withoutEnlargement: true,
  });
}

async function syncDataFiles(generated) {
  const imagesPath = path.join(webRoot, "cards", "images.json");
  const imagesJson = await readJson(imagesPath);
  for (const item of imagesJson.images || []) {
    const generatedItem = generated.get(item.cardId);
    if (generatedItem) item.webArtPath = generatedItem.webArtPath;
  }
  await writeJson(imagesPath, imagesJson);

  for (const [collectionName, fileName] of Object.entries(collectionFiles)) {
    const filePath = path.join(webRoot, "cards", fileName);
    const json = await readJson(filePath);
    for (const item of normalizeCollection(json, collectionName)) {
      const generatedItem = generated.get(item.id);
      if (generatedItem) item.webArtPath = generatedItem.webArtPath;
    }
    await writeJson(filePath, json);
  }

  const { dataPath, data } = await loadBoardgameData();
  for (const [collectionName] of Object.entries(collectionFiles)) {
    for (const item of data[collectionName] || []) {
      const generatedItem = generated.get(item.id);
      if (generatedItem) item.webArtPath = generatedItem.webArtPath;
    }
  }
  for (const item of data.images || []) {
    const generatedItem = generated.get(item.cardId);
    if (generatedItem) item.webArtPath = generatedItem.webArtPath;
  }
  await writeBoardgameData(dataPath, data);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(usage());
    return;
  }

  const sharp = await loadSharp();
  const imagesPath = path.join(webRoot, "cards", "images.json");
  const { images } = await readJson(imagesPath);
  const generated = new Map();
  const summary = { converted: 0, skipped: 0, missing: 0, bytesBefore: 0, bytesAfter: 0 };
  const problems = [];

  for (const image of images || []) {
    if (!image.artPath) continue;
    if (args.cardIds.size && !args.cardIds.has(image.cardId)) continue;
    const sourcePath = path.join(webRoot, image.artPath);
    const webArtPath = webPathForArt(image.artPath);
    if (!webArtPath) continue;
    const outputPath = path.join(webRoot, webArtPath);
    if (!(await exists(sourcePath))) {
      summary.missing += 1;
      problems.push({ cardId: image.cardId, problem: "missing source", artPath: image.artPath });
      continue;
    }
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    const sourceStat = await fs.stat(sourcePath);
    if (!args.force && (await exists(outputPath))) {
      const outputStat = await fs.stat(outputPath);
      if (outputStat.mtimeMs >= sourceStat.mtimeMs) {
        summary.skipped += 1;
        summary.bytesBefore += sourceStat.size;
        summary.bytesAfter += outputStat.size;
        generated.set(image.cardId, { webArtPath });
        continue;
      }
    }

    await (await buildSharpPipeline(sharp, sourcePath, image, args))
      .webp({ quality: args.quality, effort: 5 })
      .toFile(outputPath);
    const outputStat = await fs.stat(outputPath);
    summary.converted += 1;
    summary.bytesBefore += sourceStat.size;
    summary.bytesAfter += outputStat.size;
    generated.set(image.cardId, { webArtPath });
  }

  await syncDataFiles(generated);
  const savedBytes = summary.bytesBefore - summary.bytesAfter;
  console.log(
    JSON.stringify(
      {
        summary: {
          ...summary,
          savedBytes,
          beforeMb: Number((summary.bytesBefore / 1024 / 1024).toFixed(2)),
          afterMb: Number((summary.bytesAfter / 1024 / 1024).toFixed(2)),
          savedMb: Number((savedBytes / 1024 / 1024).toFixed(2)),
        },
        problems,
      },
      null,
      2,
    ),
  );
  if (problems.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
