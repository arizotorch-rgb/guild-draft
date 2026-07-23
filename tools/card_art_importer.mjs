import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const webRoot = path.join(projectRoot, "web_app");
const excelPath = path.join(projectRoot, "excel", "card_format_v91_danger_automation.xlsx");

const cardFiles = {
  ADV: "adventurers.json",
  OPR: "operations.json",
  GLD: "guilds.json",
  QST: "quests.json",
  DNG: "dangers.json",
};

const excelSheets = {
  ADV: "冒険者カード",
  OPR: "運営カード",
  GLD: "ギルドカード",
  QST: "クエストカード",
  DNG: "危険カード",
};

function usage() {
  return [
    "Usage:",
    "  node tools/card_art_importer.mjs --card ADV-026 --source \"C:\\path\\image.png\" [--sync-excel]",
    "",
    "The importer searches these fallbacks when --source is missing:",
    "  1. the exact source path",
    "  2. a sibling or child folder named 完了",
    "  3. Desktop\\画像フォルダ recursively",
    "  4. Desktop recursively",
  ].join("\n");
}

function parseArgs(argv) {
  const args = { syncExcel: false };
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--card" || arg === "--card-id") {
      args.cardId = argv[++index];
    } else if (arg === "--source" || arg === "--src") {
      args.source = argv[++index];
    } else if (arg === "--sync-excel") {
      args.syncExcel = true;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function walkFiles(rootDir, targetName, maxResults = 20) {
  const results = [];
  async function walk(dir) {
    if (results.length >= maxResults) return;
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase() === targetName.toLowerCase()) {
        results.push(fullPath);
        if (results.length >= maxResults) return;
      }
    }
  }
  await walk(rootDir);
  return results;
}

async function findSource(sourcePath) {
  if (!sourcePath) throw new Error("--source is required");
  const normalized = path.resolve(sourcePath);
  if (await exists(normalized)) return normalized;

  const fileName = path.basename(normalized);
  const parent = path.dirname(normalized);
  const candidates = [
    path.join(parent, "完了", fileName),
    path.join(path.dirname(parent), "完了", fileName),
  ];
  for (const candidate of candidates) {
    if (await exists(candidate)) return candidate;
  }

  const home = process.env.USERPROFILE || process.env.HOME || "";
  const desktop = home ? path.join(home, "Desktop") : "";
  const imageFolder = desktop ? path.join(desktop, "画像フォルダ") : "";
  for (const searchRoot of [imageFolder, desktop]) {
    if (!searchRoot || !(await exists(searchRoot))) continue;
    const matches = await walkFiles(searchRoot, fileName, 5);
    if (matches.length > 0) return matches[0];
  }

  throw new Error(`Source image not found: ${sourcePath}`);
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function writeJson(filePath, value) {
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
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

function prefixOf(cardId) {
  const match = String(cardId || "").match(/^[A-Z]+/);
  if (!match) throw new Error(`Invalid card id: ${cardId}`);
  return match[0];
}

function collectionName(prefix) {
  return {
    ADV: "adventurers",
    OPR: "operations",
    GLD: "guilds",
    QST: "quests",
    DNG: "dangers",
  }[prefix];
}

function findImageRecord(imagesJson, cardId) {
  const record = imagesJson.images.find((item) => item.cardId === cardId);
  if (!record) throw new Error(`Card not found in cards/images.json: ${cardId}`);
  if (!record.artPath) throw new Error(`Card has no artPath in cards/images.json: ${cardId}`);
  return record;
}

function normalizeRecords(records, collection) {
  if (Array.isArray(records)) return records;
  if (records && Array.isArray(records[collection])) return records[collection];
  throw new Error(`Unsupported card collection shape: ${collection}`);
}

function updateCollectionStatus(records, idKey, cardId, collection = "") {
  const record = normalizeRecords(records, collection).find((item) => item[idKey] === cardId);
  if (!record) throw new Error(`Card not found while updating status: ${cardId}`);
  record.imageStatus = "実装済み";
}

async function syncExcel(cardId) {
  const { FileBlob, SpreadsheetFile } = await importSpreadsheetTool();
  const prefix = prefixOf(cardId);
  const sheetName = excelSheets[prefix];
  if (!sheetName) throw new Error(`No Excel sheet mapping for ${cardId}`);

  function findCell(sheet, idHeader, idValue, statusHeader) {
    const values = sheet.getUsedRange().values;
    const headers = values[0] ?? [];
    const idCol = headers.indexOf(idHeader);
    const statusCol = headers.indexOf(statusHeader);
    if (idCol < 0 || statusCol < 0) throw new Error(`${sheet.name}: required headers not found`);
    const rowIndex = values.findIndex((row, index) => index > 0 && row[idCol] === idValue);
    if (rowIndex < 0) throw new Error(`${sheet.name}: ${idValue} not found`);
    return sheet.getCell(rowIndex, statusCol);
  }

  const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(excelPath));
  findCell(workbook.worksheets.getItem(sheetName), "カードID", cardId, "画像状態").values = [["実装済み"]];
  findCell(workbook.worksheets.getItem("画像管理"), "カードID", cardId, "画像状態").values = [["実装済み"]];

  const tempPath = excelPath.replace(/\.xlsx$/i, ".tmp.xlsx");
  const output = await SpreadsheetFile.exportXlsx(workbook);
  await output.save(tempPath);
  await fs.copyFile(tempPath, excelPath);
  await fs.rm(tempPath, { force: true });
  await fs.rm(`${tempPath}.inspect.ndjson`, { force: true });
}

async function importSpreadsheetTool() {
  try {
    return await import("@oai/artifact-tool");
  } catch (firstError) {
    const home = process.env.USERPROFILE || process.env.HOME || "";
    const bundledNodeModules = path.join(
      home,
      ".cache",
      "codex-runtimes",
      "codex-primary-runtime",
      "dependencies",
      "node",
      "node_modules",
    );
    try {
      const requireFromBundle = createRequire(path.join(bundledNodeModules, "codex-tool-loader.js"));
      const resolved = requireFromBundle.resolve("@oai/artifact-tool");
      return await import(pathToFileURL(resolved).href);
    } catch {
      throw new Error(`@oai/artifact-tool is required for --sync-excel. Original error: ${firstError.message}`);
    }
  }
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(usage());
    return;
  }
  if (!args.cardId) throw new Error("--card is required");

  const cardId = args.cardId.trim();
  const prefix = prefixOf(cardId);
  const fileName = cardFiles[prefix];
  const collection = collectionName(prefix);
  if (!fileName || !collection) throw new Error(`Unsupported card id prefix: ${cardId}`);

  const imagesPath = path.join(webRoot, "cards", "images.json");
  const imagesJson = await readJson(imagesPath);
  const imageRecord = findImageRecord(imagesJson, cardId);
  const source = await findSource(args.source);
  const destination = path.join(webRoot, imageRecord.artPath);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.copyFile(source, destination);

  const cardFilePath = path.join(webRoot, "cards", fileName);
  const cardJson = await readJson(cardFilePath);
  updateCollectionStatus(cardJson, "id", cardId, collection);
  imageRecord.imageStatus = "実装済み";
  await writeJson(cardFilePath, cardJson);
  await writeJson(imagesPath, imagesJson);

  const { dataPath, data } = await loadBoardgameData();
  updateCollectionStatus(data[collection], "id", cardId, collection);
  updateCollectionStatus(data.images, "cardId", cardId, "images");
  await writeBoardgameData(dataPath, data);

  if (args.syncExcel) await syncExcel(cardId);

  console.log(JSON.stringify({
    cardId,
    source,
    destination,
    webStatus: "実装済み",
    excelSynced: args.syncExcel,
  }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
