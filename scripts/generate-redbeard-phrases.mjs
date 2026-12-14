#!/usr/bin/env node

/**
 * Generate normalized Captain Redbeard pirate phrase audio clips (1 take per phrase)
 * via ElevenLabs TTS (eleven_v4_turbo, speed 0.85, Korean pronunciation dictionary).
 *
 * Usage:
 *   node scripts/generate-redbeard-phrases.mjs check
 *   node scripts/generate-redbeard-phrases.mjs generate [--force]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(ROOT_DIR, "sounds", "pirate", "redbeard");
const MANIFEST_PATH = path.join(OUTPUT_DIR, "manifest.json");
const NORMALIZE_HELPER = path.resolve(ROOT_DIR, "..", "all-english-media", "scripts", "normalize-audio.js");

const VOICE_ID = "PPyzoR4zyXVUwpk0Mer0";
const VOICE_NAME = "Captain Redbeard";
const ELEVENLABS_MODEL_ID = "eleven_v4_turbo";
const ELEVENLABS_SPEED = 0.85;
const VOICE_SETTINGS = {
  stability: 0.45,
  similarity_boost: 0.78,
  speed: ELEVENLABS_SPEED,
};
const ELEVENLABS_PRONUNCIATION_DICT_ID = "sKcMTMc7IZdOIqGSuKGL";
const ELEVENLABS_PRONUNCIATION_VERSION_ID = "3mTzTQzzgwh88Eo3YcRd";
const CONCURRENCY = 3;

const PHRASE_CATEGORIES = {
  exclamations: [
    { slug: "arrrr", phrase: "Arrrr!", text: "[excited] Arrrr!" },
    { slug: "arrr_matey", phrase: "Arrr, matey!", text: "[friendly] Arrr, matey!" },
    { slug: "yarrr", phrase: "Yarrr!", text: "[excited] Yarrr!" },
    { slug: "ahoy", phrase: "Ahoy!", text: "[cheerful] Ahoy!" },
    { slug: "ahoy_there", phrase: "Ahoy there!", text: "[friendly] Ahoy there!" },
    { slug: "ahoy_mateys", phrase: "Ahoy, mateys!", text: "[excited] Ahoy, mateys!" },
    { slug: "shiver_me_timbers", phrase: "Shiver me timbers!", text: "[surprised] Shiver me timbers!" },
    { slug: "blimey", phrase: "Blimey!", text: "[surprised] Blimey!" },
    { slug: "blimey_look_at_that", phrase: "Blimey, look at that!", text: "[excited] Blimey, look at that!" },
    { slug: "yo_ho_ho", phrase: "Yo ho ho!", text: "[cheerful] Yo ho ho!" },
    { slug: "aye_aye", phrase: "Aye, aye!", text: "[friendly] Aye, aye!" },
    { slug: "aye_aye_captain", phrase: "Aye, aye, Captain!", text: "[cheerful] Aye, aye, Captain!" },
    { slug: "well_blow_me_down", phrase: "Well, blow me down!", text: "[surprised] Well, blow me down!" },
    { slug: "by_blackbeards_beard", phrase: "By Blackbeard's beard!", text: "[surprised] By Blackbeard's beard!" },
    { slug: "batten_down_the_hatches", phrase: "Batten down the hatches!", text: "[excited] Batten down the hatches!" },
  ],
  treasure: [
    { slug: "there_she_blows", phrase: "There she blows!", text: "[excited] There she blows!" },
    { slug: "thar_she_blows", phrase: "Thar she blows!", text: "[excited] Thar she blows!" },
    { slug: "x_marks_the_spot", phrase: "X marks the spot!", text: "[excited] X marks the spot!" },
    { slug: "treasure_ahoy", phrase: "Treasure ahoy!", text: "[excited] Treasure ahoy!" },
    { slug: "land_ho", phrase: "Land ho!", text: "[excited] Land ho!" },
    { slug: "loot_ahoy", phrase: "Loot ahoy!", text: "[excited] Loot ahoy!" },
    { slug: "gold_ahoy", phrase: "Gold ahoy!", text: "[excited] Gold ahoy!" },
    { slug: "feast_yer_eyes", phrase: "Feast yer eyes on that!", text: "[excited] Feast yer eyes on that!" },
    { slug: "strike_the_gold", phrase: "Strike the gold!", text: "[excited] Strike the gold!" },
    { slug: "proper_treasure", phrase: "Now that's proper treasure!", text: "[cheerful] Now that's proper treasure!" },
    { slug: "fill_the_chest", phrase: "Fill the treasure chest!", text: "[excited] Fill the treasure chest!" },
    { slug: "shiny_loot_matey", phrase: "Shiny loot, matey!", text: "[playful] Shiny loot, matey!" },
  ],
  misses: [
    { slug: "walk_the_plank", phrase: "Walk the plank!", text: "[playful] Walk the plank!" },
    { slug: "davy_jones_locker", phrase: "Davy Jones' locker!", text: "[surprised] Davy Jones' locker!" },
    { slug: "barnacles", phrase: "Barnacles!", text: "[playful] Barnacles!" },
    { slug: "blistering_barnacles", phrase: "Blistering barnacles!", text: "[surprised] Blistering barnacles!" },
    { slug: "scallywag", phrase: "Scallywag!", text: "[playful] Scallywag!" },
    { slug: "sneaky_barnacle", phrase: "Ye sneaky barnacle!", text: "[playful] Ye sneaky barnacle!" },
    { slug: "nothing_but_saltwater", phrase: "Nothing but saltwater!", text: "[playful] Nothing but saltwater!" },
    { slug: "dead_in_the_water", phrase: "Dead in the water!", text: "[playful] Dead in the water!" },
    { slug: "swab_the_deck", phrase: "Swab the deck!", text: "[playful] Swab the deck!" },
    { slug: "no_gold_here", phrase: "No gold here, try again!", text: "[encouraging] No gold here, try again!" },
    { slug: "curses_empty_sea", phrase: "Curses! Empty sea!", text: "[playful] Curses! Empty sea!" },
    { slug: "aaargh_so_close", phrase: "Aaargh, so close!", text: "[encouraging] Aaargh, so close!" },
  ],
};

function buildAllEntries() {
  const entries = [];
  for (const [category, items] of Object.entries(PHRASE_CATEGORIES)) {
    for (const item of items) {
      const relFile = `${category}/${item.slug}.mp3`;
      entries.push({
        category,
        slug: item.slug,
        phrase: item.phrase,
        text: item.text,
        file: relFile,
        absPath: path.join(OUTPUT_DIR, category, `${item.slug}.mp3`),
      });
    }
  }
  return entries;
}

function buildManifest(generatedAt = new Date().toISOString()) {
  const categories = {};
  for (const [category, items] of Object.entries(PHRASE_CATEGORIES)) {
    categories[category] = items.map((item) => ({
      slug: item.slug,
      phrase: item.phrase,
      file: `${category}/${item.slug}.mp3`,
    }));
  }
  return {
    voiceId: VOICE_ID,
    voiceName: VOICE_NAME,
    model: ELEVENLABS_MODEL_ID,
    speed: ELEVENLABS_SPEED,
    generatedAt,
    categories,
  };
}

async function fetchTtsWithRetry(text, apiKey, label) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`;
  const payload = {
    text,
    model_id: ELEVENLABS_MODEL_ID,
    voice_settings: VOICE_SETTINGS,
    pronunciation_dictionary_locators: [
      {
        pronunciation_dictionary_id: ELEVENLABS_PRONUNCIATION_DICT_ID,
        version_id: ELEVENLABS_PRONUNCIATION_VERSION_ID,
      },
    ],
  };

  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 429) {
        const errText = await res.text();
        if (attempt >= maxAttempts) throw new Error(`HTTP 429: ${errText}`);
        const waitMs = 4000 * attempt;
        console.warn(`[Retry ${attempt}/${maxAttempts}] ${label}: HTTP 429 rate limit, waiting ${waitMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 400 || res.status === 422) {
        const errText = await res.text();
        const err = new Error(`HTTP ${res.status}: ${errText}`);
        err.fatal = true;
        throw err;
      }

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`HTTP ${res.status}: ${errText}`);
      }

      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (err.fatal || attempt >= maxAttempts) throw err;
      console.warn(`[Retry ${attempt}/${maxAttempts}] ${label}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

function runCheck(entries) {
  const missing = entries.filter((e) => !fs.existsSync(e.absPath) || fs.statSync(e.absPath).size === 0);
  const presentCount = entries.length - missing.length;

  let manifestValid = false;
  let manifestError = null;
  if (!fs.existsSync(MANIFEST_PATH)) {
    manifestError = "manifest.json is missing";
  } else {
    try {
      const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
      const hasMeta =
        manifest.voiceId === VOICE_ID &&
        manifest.voiceName === VOICE_NAME &&
        manifest.model === ELEVENLABS_MODEL_ID &&
        manifest.speed === ELEVENLABS_SPEED &&
        typeof manifest.generatedAt === "string" &&
        manifest.categories &&
        typeof manifest.categories === "object";

      if (!hasMeta) {
        manifestError = "manifest.json metadata fields are incomplete or mismatched";
      } else {
        let count = 0;
        for (const entry of entries) {
          const catList = manifest.categories[entry.category];
          const found = Array.isArray(catList)
            ? catList.find((m) => m.slug === entry.slug && m.phrase === entry.phrase && m.file === entry.file)
            : null;
          if (!found) {
            manifestError = `manifest.json missing or mismatched entry: ${entry.file}`;
            break;
          }
          count++;
        }
        if (!manifestError && count === entries.length) {
          manifestValid = true;
        }
      }
    } catch (err) {
      manifestError = `manifest.json invalid JSON: ${err.message}`;
    }
  }

  console.log("\n── Captain Redbeard Phrases Check ──");
  console.log(`Audio clips: ${presentCount}/${entries.length} present (${missing.length} missing)`);
  if (missing.length > 0) {
    console.log("Missing files:", missing.map((m) => m.file).join(", "));
  }
  console.log(`Manifest:    ${manifestValid ? "valid" : `INVALID (${manifestError})`} -> ${MANIFEST_PATH}`);

  if (missing.length > 0 || !manifestValid) {
    process.exitCode = 1;
  }
}

async function runGenerate(entries, force) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error("Missing ELEVENLABS_API_KEY environment variable.");
  }

  const { hasFfmpeg, normalizeMp3File } = await import(pathToFileURL(NORMALIZE_HELPER).href);
  const ffmpegAvailable = await hasFfmpeg();
  if (!ffmpegAvailable) {
    throw new Error("ffmpeg is required for normalization via normalize-audio.js, but was not found.");
  }

  for (const category of Object.keys(PHRASE_CATEGORIES)) {
    fs.mkdirSync(path.join(OUTPUT_DIR, category), { recursive: true });
  }

  const todo = entries.filter((e) => force || !fs.existsSync(e.absPath) || fs.statSync(e.absPath).size === 0);
  console.log(`\n[Redbeard Phrases] ${todo.length} to generate (${entries.length - todo.length} already present)...`);

  let nextIdx = 0;
  let completed = 0;
  const errors = [];

  async function worker() {
    while (nextIdx < todo.length) {
      if (errors.length > 0) return;
      const idx = nextIdx++;
      const entry = todo[idx];
      try {
        const buf = await fetchTtsWithRetry(entry.text, apiKey, entry.file);
        fs.writeFileSync(entry.absPath, buf);
        await normalizeMp3File(entry.absPath);
        const finalSize = fs.statSync(entry.absPath).size;
        completed++;
        console.log(`[${completed}/${todo.length}] ${entry.file} (${Math.round(finalSize / 1024)} KB) — "${entry.phrase}"`);
      } catch (err) {
        errors.push({ file: entry.file, err });
        return;
      }
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, Math.max(1, todo.length)) }, () => worker());
  await Promise.all(workers);

  if (errors.length > 0) {
    const first = errors[0];
    throw new Error(`Failed on ${first.file}: ${first.err.message}`);
  }

  const manifest = buildManifest();
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`\nWrote manifest: ${MANIFEST_PATH}`);
  console.log("✅ Captain Redbeard phrases generation complete!");
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args.find((a) => !a.startsWith("-")) || "generate";
  const force = args.includes("--force");
  const entries = buildAllEntries();

  if (cmd === "check") {
    runCheck(entries);
    return;
  }

  if (cmd === "generate") {
    await runGenerate(entries, force);
    return;
  }

  throw new Error(`Unknown command: ${cmd}. Use "check" or "generate".`);
}

main().catch((err) => {
  console.error("\n[Redbeard Phrases] Error:", err.message);
  process.exit(1);
});
