import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const webRoot = path.join(projectRoot, "web_app");

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function isPng(filePath) {
  const handle = await fs.open(filePath, "r");
  try {
    const buffer = Buffer.alloc(24);
    await handle.read(buffer, 0, 24, 0);
    return buffer.slice(1, 4).toString() === "PNG";
  } finally {
    await handle.close();
  }
}

const imagesPath = path.join(webRoot, "cards", "images.json");
const { images } = JSON.parse(await fs.readFile(imagesPath, "utf8"));
const problems = [];
const summary = { implemented: 0, missingFile: 0, invalidPng: 0 };

for (const image of images) {
  if (image.imageStatus !== "実装済み") continue;
  summary.implemented += 1;
  const artPath = path.join(webRoot, image.artPath || "");
  if (!(await exists(artPath))) {
    summary.missingFile += 1;
    problems.push({ cardId: image.cardId, name: image.name, problem: "missing file", artPath: image.artPath });
    continue;
  }
  if (!(await isPng(artPath))) {
    summary.invalidPng += 1;
    problems.push({ cardId: image.cardId, name: image.name, problem: "invalid png", artPath: image.artPath });
  }
}

console.log(JSON.stringify({ summary, problems }, null, 2));
process.exitCode = problems.length ? 1 : 0;
