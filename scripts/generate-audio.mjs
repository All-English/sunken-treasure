#!/usr/bin/env node

/**
 * Generate Sunken Treasure distinct SFX (via eleven_text_to_sound_v3)
 * and Pirate Voice Callouts (via eleven_v4_turbo, speed 0.85, Korean dict, normalized).
 *
 * Usage:
 *   node scripts/generate-audio.mjs check
 *   node scripts/generate-audio.mjs generate
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const SFX_DIR = path.join(ROOT_DIR, "sounds", "sfx");
const PIRATE_DIR = path.join(ROOT_DIR, "sounds", "pirate");

const NORMALIZE_HELPER = path.resolve(ROOT_DIR, "..", "all-english-media", "scripts", "normalize-audio.js");

const ELEVENLABS_MODEL_ID = "eleven_v4_turbo";
const ELEVENLABS_SPEED = 0.85;
const ELEVENLABS_PRONUNCIATION_DICT_ID = "sKcMTMc7IZdOIqGSuKGL";
const ELEVENLABS_PRONUNCIATION_VERSION_ID = "3mTzTQzzgwh88Eo3YcRd";

const PIRATE_VOICES = {
  Callum: "N2lVS1w4EtoT3dr4eOWO",
  Bill: "pqHfZKP75CvOlQylNhV4",
  Brian: "nPczCjzI2devNBz1zQrb",
  Eric: "cjVigY5qzO86Huf0OWal",
  Liam: "TX3LPaxmHKxFdv7VOQHJ",
  Laura: "FGY2WhTYpPnrIDTdsKH5",
  Jessica: "cgSgspJ2msm6clMCkdW9",
};

const SFX_ITEMS = [
  {
    file: "gem-sparkle.mp3",
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    text: "Bright crystalline gem sparkle chime, cheerful treasure pickup game sound effect",
  },
  {
    file: "coin-bag-clink.mp3",
    duration_seconds: 2.0,
    prompt_influence: 0.65,
    text: "Heavy pouch of gold coins clinking and jingling with a bright reward chime",
  },
  {
    file: "chest-jackpot.mp3",
    duration_seconds: 3.0,
    prompt_influence: 0.65,
    text: "Pirate wooden treasure chest creaking open with cascading gold coins and triumphant short brass fanfare",
  },
  {
    file: "level-up.mp3",
    duration_seconds: 2.5,
    prompt_influence: 0.65,
    text: "Uplifting playful adventure level-up fanfare with bright marimba and cheerful brass arpeggio",
  },
  {
    file: "underwater-splash.mp3",
    duration_seconds: 1.2,
    prompt_influence: 0.65,
    text: "Crisp playful ocean water splash and rising underwater bubbles, cartoon game tile tap",
  },
  {
    file: "empty-bubble.mp3",
    duration_seconds: 1.2,
    prompt_influence: 0.65,
    text: "Gentle comical underwater bloop bubble pop for an empty ocean tile",
  },
  {
    file: "game-over-fanfare.mp3",
    duration_seconds: 3.5,
    prompt_influence: 0.65,
    text: "Celebratory pirate adventure victory fanfare with cheerful brass and bells",
  },
];

const PIRATE_LINES = [
  // chest (6)
  { category: "chest", file: "chest-ahoy.mp3", voice: "Callum", text: "[excited] Ahoy! You found the treasure chest!" },
  { category: "chest", file: "chest-jackpot.mp3", voice: "Bill", text: "[excited] Jackpot! Captain's treasure!" },
  { category: "chest", file: "chest-shiver.mp3", voice: "Brian", text: "[excited] Shiver me timbers, that's a huge chest!" },
  { category: "chest", file: "chest-blimey.mp3", voice: "Laura", text: "[excited] Blimey! What a massive treasure!" },
  { category: "chest", file: "chest-all-hands.mp3", voice: "Liam", text: "[cheerful] All hands on deck! Treasure chest found!" },
  { category: "chest", file: "chest-fifty-gold.mp3", voice: "Jessica", text: "[playful] Yo ho ho! Fifty gold points!" },
  // gold (5)
  { category: "gold", file: "gold-sweet.mp3", voice: "Jessica", text: "[cheerful] Sweet! A bag of gold!" },
  { category: "gold", file: "gold-clink.mp3", voice: "Callum", text: "[playful] Clink clink! Pirate gold!" },
  { category: "gold", file: "gold-matey.mp3", voice: "Eric", text: "[friendly] Nice find, matey! Gold coins!" },
  { category: "gold", file: "gold-sunken.mp3", voice: "Laura", text: "[excited] Aha! Sunken gold!" },
  { category: "gold", file: "gold-thirty.mp3", voice: "Bill", text: "[cheerful] Thirty points of shiny gold!" },
  // gem (5)
  { category: "gem", file: "gem-sparkling.mp3", voice: "Laura", text: "[cheerful] Sparkling gem, matey!" },
  { category: "gem", file: "gem-shiny.mp3", voice: "Jessica", text: "[excited] Ooh, a shiny jewel!" },
  { category: "gem", file: "gem-good-eye.mp3", voice: "Liam", text: "[friendly] Good eye! A sunken gem!" },
  { category: "gem", file: "gem-ten-points.mp3", voice: "Callum", text: "[playful] Aye! Ten points for that gem!" },
  { category: "gem", file: "gem-deep.mp3", voice: "Brian", text: "[encouraging] Bright treasure from the deep!" },
  // wrong (6)
  { category: "wrong", file: "wrong-seaweed.mp3", voice: "Callum", text: "[playful] Nothing but seaweed, matey!" },
  { category: "wrong", file: "wrong-bubbles.mp3", voice: "Jessica", text: "[playful] Oops! Just bubbles down here!" },
  { category: "wrong", file: "wrong-splish.mp3", voice: "Liam", text: "[friendly] Splish splash! Empty water!" },
  { category: "wrong", file: "wrong-keep-searching.mp3", voice: "Bill", text: "[encouraging] Keep searching, sailor!" },
  { category: "wrong", file: "wrong-another-spot.mp3", voice: "Laura", text: "[friendly] No treasure there, try another spot!" },
  { category: "wrong", file: "wrong-crab.mp3", voice: "Eric", text: "[playful] Just a sneaky crab! Try again!" },
];

async function fetchWithRetry(url, options, label) {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.status === 429) {
        const errText = await res.text();
        if (attempt >= maxAttempts) throw new Error(`HTTP 429: ${errText}`);
        const waitMs = 4000 * attempt;
        console.warn(`[Retry ${attempt}/${maxAttempts}] ${label}: 429 rate limit, waiting ${waitMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      }
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt >= maxAttempts) throw err;
      console.warn(`[Retry ${attempt}/${maxAttempts}] ${label}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

async function main() {
  const cmd = process.argv[2] || "generate";
  const force = process.argv.includes("--force");

  const missingSfx = SFX_ITEMS.filter((item) => force || !fs.existsSync(path.join(SFX_DIR, item.file)));
  const missingPirate = PIRATE_LINES.filter((item) => force || !fs.existsSync(path.join(PIRATE_DIR, item.category, item.file)));

  if (cmd === "check") {
    console.log(`\n── Sunken Treasure Audio Check ──`);
    console.log(`SFX:    ${SFX_ITEMS.length - missingSfx.length}/${SFX_ITEMS.length} present (${missingSfx.length} missing)`);
    console.log(`Pirate: ${PIRATE_LINES.length - missingPirate.length}/${PIRATE_LINES.length} present (${missingPirate.length} missing)`);
    return;
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    console.error("Missing ELEVENLABS_API_KEY environment variable.");
    process.exit(1);
  }

  fs.mkdirSync(SFX_DIR, { recursive: true });
  for (const cat of ["chest", "gold", "gem", "wrong"]) {
    fs.mkdirSync(path.join(PIRATE_DIR, cat), { recursive: true });
  }

  const { hasFfmpeg, normalizeMp3File } = await import(pathToFileURL(NORMALIZE_HELPER).href);
  const ffmpegAvailable = await hasFfmpeg();

  console.log(`\n[Sunken Treasure] Generating ${missingSfx.length} SFX + ${missingPirate.length} pirate voice lines...`);

  for (let i = 0; i < missingSfx.length; i++) {
    const item = missingSfx[i];
    const target = path.join(SFX_DIR, item.file);
    const buf = await fetchWithRetry(
      "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": apiKey },
        body: JSON.stringify({
          text: item.text,
          model_id: "eleven_text_to_sound_v3",
          duration_seconds: item.duration_seconds,
          prompt_influence: item.prompt_influence,
        }),
      },
      item.file
    );
    fs.writeFileSync(target, buf);
    console.log(`[SFX ${i + 1}/${missingSfx.length}] ${item.file} (${Math.round(buf.length / 1024)} KB)`);
    await new Promise((r) => setTimeout(r, 250));
  }

  for (let i = 0; i < missingPirate.length; i++) {
    const item = missingPirate[i];
    const voiceId = PIRATE_VOICES[item.voice];
    const target = path.join(PIRATE_DIR, item.category, item.file);
    const buf = await fetchWithRetry(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": apiKey },
        body: JSON.stringify({
          text: item.text,
          model_id: ELEVENLABS_MODEL_ID,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            speed: ELEVENLABS_SPEED,
          },
          pronunciation_dictionary_locators: [
            {
              pronunciation_dictionary_id: ELEVENLABS_PRONUNCIATION_DICT_ID,
              version_id: ELEVENLABS_PRONUNCIATION_VERSION_ID,
            },
          ],
        }),
      },
      item.file
    );
    fs.writeFileSync(target, buf);
    if (ffmpegAvailable) {
      await normalizeMp3File(target);
    }
    const size = fs.statSync(target).size;
    console.log(`[Pirate ${i + 1}/${missingPirate.length}] ${item.category}/${item.file} (${item.voice}) (${Math.round(size / 1024)} KB)`);
    await new Promise((r) => setTimeout(r, 200));
  }

  console.log("\n✅ Sunken Treasure audio generation complete!");
}

main().catch((err) => {
  console.error("\n[Sunken Treasure Audio] Error:", err.message);
  process.exit(1);
});
