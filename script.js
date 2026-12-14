"use strict"

// Sample vocabulary words - can be modified as needed
// const selectedWordSet = [
//   "anchor",
//   "beach",
//   "coral",
//   "dolphin",
//   "eel",
//   "fish",
//   "gull",
//   "harbor",
//   "island",
//   "jellyfish",
//   "kelp",
//   "lighthouse",
//   "mermaid",
//   "narwhal",
//   "ocean",
//   "pearl",
//   "quay",
//   "reef",
//   "shell",
//   "tide",
//   "umbrella",
//   "vessel",
//   "wave",
//   "xiphosura",
//   "yacht",
//   "zebra fish",
//   "seaweed",
//   "turtle",
//   "starfish",
//   "seahorse",
//   "subway",
// ]
const showUsedCellsCheckbox = document.getElementById("show-used-cells") // used for debugging
let cardsRemaining = 0
let currentPlayerIndex = 0
let gameActive = true
let isDraggingEnabled = false
let lastGamePlayerOrder = []
let lastWinSound = null
let lastWrongSound = null
let players = []
let playerStats = {}
let sessionStatus = false
let currentLoadedClassName = null
const initialPageParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "")
const hasExplicitInitialUrl = Boolean(
  initialPageParams.get("series") ||
  initialPageParams.get("book") ||
  (initialPageParams.get("level") && initialPageParams.get("unit"))
)
let hasInitialUrlWordSet = false

function getPrimarySeriesFromUnits(canonicalUnits, profileCurriculumId = null) {
  if (profileCurriculumId) {
    return window.SharedClassSync ? window.SharedClassSync.toSeriesSlug(profileCurriculumId) : profileCurriculumId
  }
  if (!Array.isArray(canonicalUnits) || canonicalUnits.length === 0) {
    return "smart-phonics"
  }
  const counts = {}
  for (const u of canonicalUnits) {
    const c = window.SharedClassSync ? window.SharedClassSync.toCanonicalUnit(u) : null
    const series = c?.series || "smart-phonics"
    counts[series] = (counts[series] || 0) + 1
  }
  let maxSeries = "smart-phonics"
  let maxCount = 0
  for (const [series, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count
      maxSeries = series
    }
  }
  return maxSeries
}

function applyHighestUnitToTreasureHunt(canonicalUnits, profileCurriculumId = null) {
  if (!Array.isArray(canonicalUnits) || canonicalUnits.length === 0) return
  const highest = window.SharedClassSync ? window.SharedClassSync.getHighestUnit(canonicalUnits) : null
  if (!highest) return

  const primarySeries = getPrimarySeriesFromUnits(canonicalUnits, profileCurriculumId || highest.series)
  const seriesSelect = document.getElementById("series-select")
  if (seriesSelect) {
    seriesSelect.value = primarySeries
    localStorage.setItem("sunken_treasure_selected_series", primarySeries)
  }
  populateWordSetDropdown(primarySeries)

  const thValue = window.SharedClassSync.toTreasureHunt(highest)
  const wordSetDropdown = document.getElementById("word-set-dropdown")
  if (wordSetDropdown && thValue) {
    const optionExists = Array.from(wordSetDropdown.options).some((opt) => opt.value === thValue)
    if (optionExists) {
      wordSetDropdown.value = thValue
      wordSetDropdown.dataset.lastValue = thValue
      const parts = thValue.split(":")
      const level = parts.length === 3 ? parts[1] : parts[0]
      const unit = parts.length === 3 ? parts[2] : parts[1]
      if (typeof updateUrlParameters === "function") updateUrlParameters(level, unit, primarySeries)
      if (typeof createGameboard === "function") createGameboard()
      if (typeof updatePlayerDisplay === "function") updatePlayerDisplay()
    }
  }
}

function autoSaveCurrentClassUnitTreasureHunt() {
  if (typeof window.SharedClassSync === "undefined") return
  const wordSetDropdown = document.getElementById("word-set-dropdown")
  if (!wordSetDropdown || !wordSetDropdown.value || wordSetDropdown.value.startsWith("custom:") || wordSetDropdown.value === "manage-sets") return
  const canonical = window.SharedClassSync.toCanonicalUnit(wordSetDropdown.value)
  if (canonical) {
    const seriesSelect = document.getElementById("series-select")
    const curId = seriesSelect?.value || canonical.series || "smart-phonics"
    if (currentLoadedClassName) {
      let profiles = {}
      try {
        profiles = JSON.parse(localStorage.getItem(window.SharedClassSync.SHARED_CLASS_PROFILES_KEY) || "{}")
      } catch {}
      const existingUnits = (profiles[currentLoadedClassName] && profiles[currentLoadedClassName].units) || []
      const targetSeries = window.SharedClassSync.toSeriesSlug
        ? window.SharedClassSync.toSeriesSlug(curId)
        : curId
      const sameSeriesUnits = existingUnits.filter((u) => {
        const c = window.SharedClassSync.toCanonicalUnit(u)
        return !c || c.series === targetSeries
      })
      const unitSet = new Set(sameSeriesUnits)
      unitSet.add(canonical.id)
      window.SharedClassSync.saveClassUnits(currentLoadedClassName, Array.from(unitSet), curId)
    } else if (typeof window.SharedClassSync.saveActiveUnits === "function") {
      window.SharedClassSync.saveActiveUnits([canonical.id], curId, null)
    }
  }
}

function escapeHTML(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/[&<>"']/g, (m) => {
    const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return chars[m] || m;
  });
}
let treasuresRemaining = 0
let usedPlayerOrders = []
const englishVoices = [
  { name: "Jessica", voice_id: "cgSgspJ2msm6clMCkdW9" },
  { name: "Laura", voice_id: "FGY2WhTYpPnrIDTdsKH5" },
  { name: "Sarah", voice_id: "EXAVITQu4vr4xnSDxMaL" },
  { name: "Bella", voice_id: "hpp4J3VqNfWAUOO0d1Us" },
  { name: "Matilda", voice_id: "XrExE9yKIg1WjnnlVkGX" },
  { name: "Arabella", voice_id: "Z3R5wn05IrDiVCyEkUrK" },
  { name: "River", voice_id: "SAz9YHcvj6GT2YYXdXww" },
  { name: "Chris", voice_id: "iP95p4xoKVk53GoZ742B" },
  { name: "Liam", voice_id: "TX3LPaxmHKxFdv7VOQHJ" },
  { name: "Eric", voice_id: "cjVigY5qzO86Huf0OWal" },
  { name: "Callum", voice_id: "N2lVS1w4EtoT3dr4eOWO" },
  { name: "Brian", voice_id: "nPczCjzI2devNBz1zQrb" },
  { name: "Bill", voice_id: "pqHfZKP75CvOlQylNhV4" },
  { name: "Will", voice_id: "bIHbv24MWmeRgasZH58o" },
  { name: "Roger", voice_id: "CwhRBWXzGAHq8TQ4Fs17" }
]
let playerDetails = {}
let currentTurnCellClicked = false
let playingTurnAudio = null
let pendingTurnAnnouncementTimeout = null
let activeGameSound = null
let userApiKey = ""
const winSounds = [
  new Audio("sounds/win/land-ho.mp3"),
  new Audio("sounds/win/shiver-me-timbers.mp3"),
  new Audio("sounds/win/there-she-blows.mp3"),
  new Audio("sounds/win/There's Something-You-Dont-See-Every-Day.mp3"),
  new Audio("sounds/win/well-blow-me-down.mp3"),
]
const pirateChestSounds = [
  new Audio("sounds/pirate/chest/chest-ahoy.mp3"),
  new Audio("sounds/pirate/chest/chest-jackpot.mp3"),
  new Audio("sounds/pirate/chest/chest-shiver.mp3"),
  new Audio("sounds/pirate/chest/chest-blimey.mp3"),
  new Audio("sounds/pirate/chest/chest-all-hands.mp3"),
  new Audio("sounds/pirate/chest/chest-fifty-gold.mp3"),
]
const pirateGoldSounds = [
  new Audio("sounds/pirate/gold/gold-sweet.mp3"),
  new Audio("sounds/pirate/gold/gold-clink.mp3"),
  new Audio("sounds/pirate/gold/gold-matey.mp3"),
  new Audio("sounds/pirate/gold/gold-sunken.mp3"),
  new Audio("sounds/pirate/gold/gold-thirty.mp3"),
]
const pirateGemSounds = [
  new Audio("sounds/pirate/gem/gem-sparkling.mp3"),
  new Audio("sounds/pirate/gem/gem-shiny.mp3"),
  new Audio("sounds/pirate/gem/gem-good-eye.mp3"),
  new Audio("sounds/pirate/gem/gem-ten-points.mp3"),
  new Audio("sounds/pirate/gem/gem-deep.mp3"),
]
const chestWinSounds = [...pirateChestSounds, ...winSounds]
const goldWinSounds = [...pirateGoldSounds, ...winSounds]
const gemWinSounds = [...pirateGemSounds, ...winSounds]

const wrongSounds = [
  new Audio("sounds/wrong/arrgh.mp3"),
  new Audio("sounds/wrong/arrgh2.mp3"),
  new Audio("sounds/wrong/arrgh3.mp3"),
  new Audio("sounds/wrong/blimey.mp3"),
  new Audio("sounds/wrong/heeve-ho.mp3"),
  new Audio("sounds/wrong/Look-At-Me-I'm-Flying-Oh-Wait-Maybe-Not.mp3"),
  new Audio("sounds/wrong/walk-the-plank.mp3"),
  new Audio("sounds/wrong/walk-the-plank2.mp3"),
  new Audio("sounds/wrong/yo-ho-ho.mp3"),
  new Audio("sounds/wrong/yo-ho-ho2.mp3"),
  new Audio("sounds/pirate/wrong/wrong-seaweed.mp3"),
  new Audio("sounds/pirate/wrong/wrong-bubbles.mp3"),
  new Audio("sounds/pirate/wrong/wrong-splish.mp3"),
  new Audio("sounds/pirate/wrong/wrong-keep-searching.mp3"),
  new Audio("sounds/pirate/wrong/wrong-another-spot.mp3"),
  new Audio("sounds/pirate/wrong/wrong-crab.mp3"),
]

const sfxSounds = {
  gem: new Audio("sounds/sfx/gem-sparkle.mp3"),
  goldBag: new Audio("sounds/sfx/coin-bag-clink.mp3"),
  chest: new Audio("sounds/sfx/chest-jackpot.mp3"),
  levelUp: new Audio("sounds/sfx/level-up.mp3"),
  splash: new Audio("sounds/sfx/underwater-splash.mp3"),
  emptyBubble: new Audio("sounds/sfx/empty-bubble.mp3"),
  gameOver: new Audio("sounds/sfx/game-over-fanfare.mp3"),
}

const soundPoolQueues = new Map()
const soundPoolLastPlayed = new Map()

let roundStartStats = null

// Define treasure types with their properties
const TREASURE_TYPES = {
  CHEST: {
    id: "chest",
    points: 50,
    images: ["pics/treasure-chest.svg"],
  },
  GOLD_BAG: {
    id: "goldBag",
    points: 30,
    images: [
      "pics/gold-bag.png",
      "pics/gold-sack-ripped.png",
      "pics/gold-sack-open.svg",
    ],
  },
  GEM: {
    id: "gem",
    points: 10,
    images: [
      "pics/gem-blue.png",
      "pics/gem-blue-2.png",
      "pics/gem-green.png",
      "pics/gem-green-2.png",
      "pics/gem-multicolored.png",
      "pics/gem-orange-2.png",
      "pics/gem-orange.png",
      "pics/gem-pink.png",
      "pics/gem-purple.png",
      "pics/gem-purple-2.png",
      "pics/gem-red.png",
      "pics/gem-red-2.png",
      "pics/gem-silver.png",
      "pics/gem-turquise.png",
      "pics/gem-yellow.png",
    ],
  },
}
const usedTreasureImages = {
  chest: [],
  gem: [],
  goldBag: [],
}

const STORAGE_KEY_CUSTOM_SETS = "treasureHunt_customSets"

function saveCustomWordSet(name, words) {
  const sets = getCustomWordSets()
  sets[name] = {
    words,
    createdAt: new Date().toISOString(),
  }
  localStorage.setItem(STORAGE_KEY_CUSTOM_SETS, JSON.stringify(sets))
}

function getCustomWordSets() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_CUSTOM_SETS) || "{}")
  } catch (e) {
    console.error("Error parsing custom word sets from localStorage:", e)
    return {}
  }
}

function deleteCustomWordSet(name) {
  const sets = getCustomWordSets()
  delete sets[name]
  localStorage.setItem(STORAGE_KEY_CUSTOM_SETS, JSON.stringify(sets))
}

function showCustomWordSetsModal() {
  const sets = getCustomWordSets()

  const customSetsModal = document.getElementById("custom-sets-modal")
  customSetsModal.classList.add("visible")

  displayCustomSets()
}

function hideCustomWordSetsModal() {
  const customSetsModal = document.getElementById("custom-sets-modal")
  customSetsModal.classList.remove("visible")

  const nameInput = document.getElementById("new-set-name")
  const wordsArea = document.getElementById("new-set-words")
  const saveButton = document.getElementById("save-set-btn")

  // Reset form
  nameInput.value = ""
  wordsArea.value = ""
  saveButton.textContent = "Save New Set"
  delete saveButton.dataset.originalName
}

function displayCustomSets() {
  const setsList = document.getElementById("sets-list")
  const sets = getCustomWordSets()

  setsList.innerHTML = Object.entries(sets)
    .map(
      ([name, data]) => `
          <div class="set-item">
            <span class="set-name" data-set="${escapeHTML(name)}">${escapeHTML(name)} (${data.words.length} words)</span>
            <div class="saved-set-delete" title="Delete" data-set="${escapeHTML(name)}">
              <i class="trash-icon fa-regular fa-trash-can" aria-hidden="true" role="img"></i>
            </div>
          </div>
          `
    )
    .join("")
}

function setupCustomSetsListeners() {
  const saveButton = document.getElementById("save-set-btn")
  const nameInput = document.getElementById("new-set-name")
  const wordsArea = document.getElementById("new-set-words")
  const setsList = document.getElementById("sets-list")
  const closeSetsBtn = document.getElementById("close-sets-btn")

  saveButton.addEventListener("click", () => {
    const name = nameInput.value.trim()
    const words = wordsArea.value
      .split(/[,\n]/)
      .map((w) => w.trim())
      .filter((w) => w)

    if (name && words.length) {
      const originalName = saveButton.dataset.originalName
      if (originalName) {
        // Delete the original name if we renamed/updated it
        deleteCustomWordSet(originalName)
        delete saveButton.dataset.originalName
      } else {
        // If it's a new set, overwrite if name matches existing
        deleteCustomWordSet(name)
      }

      saveCustomWordSet(name, words)
      displayCustomSets()
      populateWordSetDropdown()

      // Reset form
      nameInput.value = ""
      wordsArea.value = ""
      saveButton.textContent = "Save New Set"
    }
  })

  setsList.addEventListener("click", (e) => {
    const deleteBtn = e.target.closest(".saved-set-delete")
    if (deleteBtn) {
      const setName = deleteBtn.dataset.set
      deleteCustomWordSet(setName)
      displayCustomSets()
      populateWordSetDropdown()
    }

    if (e.target.classList.contains("set-name")) {
      const setName = e.target.dataset.set
      const sets = getCustomWordSets()
      const set = sets[setName]

      nameInput.value = setName
      wordsArea.value = set.words.join("\n")

      saveButton.textContent = "Update Set"
      saveButton.dataset.originalName = setName
    }
  })

  closeSetsBtn.addEventListener("click", () => {
    hideCustomWordSetsModal()
  })
}

function showManageBooksModal() {
  const modal = document.getElementById("manage-books-modal")
  if (!modal) return
  renderSunkenManageBooksList()
  modal.classList.add("visible")
}

function hideManageBooksModal() {
  const modal = document.getElementById("manage-books-modal")
  if (!modal) return
  modal.classList.remove("visible")
}

function renderSunkenManageBooksList() {
  const list = document.getElementById("manage-books-list")
  if (!list) return
  list.innerHTML = ""

  const allSeriesEntries = (smartPhonicsWordBank.series && Object.keys(smartPhonicsWordBank.series).length > 0)
    ? Object.entries(smartPhonicsWordBank.series)
    : [["smart-phonics", { name: "Smart Phonics", levels: smartPhonicsWordBank }]];

  const visibleCount = allSeriesEntries.filter(([slug]) => window.SharedClassSync ? !window.SharedClassSync.isBookHidden(slug) : true).length

  allSeriesEntries.forEach(([slug, obj]) => {
    const isVisible = window.SharedClassSync ? !window.SharedClassSync.isBookHidden(slug) : true
    const isLastRemaining = isVisible && visibleCount <= 1

    const label = document.createElement("label")
    label.style.cssText = "display: flex; align-items: center; justify-content: space-between; padding: 0.6rem 0.8rem; background: var(--card-bg, #f8fafc); border: 1px solid var(--border-color, #e2e8f0); border-radius: 8px; cursor: pointer;"
    if (isLastRemaining) {
      label.title = "At least one book must remain visible."
    }

    const textSpan = document.createElement("span")
    textSpan.textContent = obj.name || (window.SharedClassSync ? window.SharedClassSync.toSeriesDisplayName(slug) : slug)
    textSpan.style.fontWeight = "600"

    const chk = document.createElement("input")
    chk.type = "checkbox"
    chk.checked = isVisible
    chk.disabled = isLastRemaining
    chk.style.cursor = isLastRemaining ? "not-allowed" : "pointer"
    chk.style.width = "18px"
    chk.style.height = "18px"

    chk.addEventListener("change", async () => {
      let currentHidden = window.SharedClassSync ? [...window.SharedClassSync.getHiddenBooks()] : []
      const slugNorm = window.SharedClassSync ? window.SharedClassSync.toSeriesSlug(slug) : slug
      if (chk.checked) {
        currentHidden = currentHidden.filter((s) => s !== slugNorm)
      } else {
        if (!currentHidden.includes(slugNorm)) {
          currentHidden.push(slugNorm)
        }
      }
      if (window.SharedClassSync) {
        await window.SharedClassSync.setHiddenBooks(currentHidden)
      }

      // If active series is now hidden, switch to first visible
      let currentActiveSeries = localStorage.getItem("sunken_treasure_selected_series") || "smart-phonics"
      const remainingVisible = allSeriesEntries.filter(([s]) => window.SharedClassSync ? !window.SharedClassSync.isBookHidden(s) : true)
      if (!chk.checked && (currentActiveSeries === slug || window.SharedClassSync?.isBookHidden(currentActiveSeries)) && remainingVisible.length > 0) {
        currentActiveSeries = remainingVisible[0][0]
        localStorage.setItem("sunken_treasure_selected_series", currentActiveSeries)
        populateSeriesDropdown()
        populateWordSetDropdown(currentActiveSeries)
        const wordSetDropdown = document.getElementById("word-set-dropdown")
        const parts = (wordSetDropdown?.value || "").split(":")
        const level = parts.length === 3 ? parts[1] : parts[0]
        const unit = parts.length === 3 ? parts[2] : parts[1]
        updateUrlParameters(level, unit, currentActiveSeries)
        createGameboard()
        updatePlayerDisplay()
      } else {
        populateSeriesDropdown()
        populateWordSetDropdown(currentActiveSeries)
      }

      renderSunkenManageBooksList()
    })

    label.appendChild(textSpan)
    label.appendChild(chk)
    list.appendChild(label)
  })
}

function setupManageBooksListeners() {
  const closeBtn = document.getElementById("close-manage-books-btn")
  if (closeBtn) {
    closeBtn.addEventListener("click", hideManageBooksModal)
  }
}

function shufflePlayers() {
  if (players.length <= 1) return

  const currentOrder = [...players]
  let isValidShuffle = false

  // Safety break to prevent infinite loops (though unlikely with Fisher-Yates)
  let attempts = 0
  const maxAttempts = 50

  // Convert to Set for faster lookup
  const usedOrderSet = new Set(usedPlayerOrders)

  while (!isValidShuffle && attempts < maxAttempts) {
    attempts++

    // Standard Fisher-Yates shuffle
    for (let i = players.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[players[i], players[j]] = [players[j], players[i]]
    }

    // Rule 1: Visual feedback - Must change from current screen
    const isSameAsCurrent = players.every((p, i) => p === currentOrder[i])

    // Rule 2: Exhaustion - Must not have been used in this session
    const newOrderKey = getPlayerOrderKey(players)
    const isUsedOrder = usedOrderSet.has(newOrderKey)

    if (!isSameAsCurrent && !isUsedOrder) {
      isValidShuffle = true
    }
  }

  // If we couldn't find a unique order (all combos exhausted), reset and start over
  if (!isValidShuffle) {
    console.warn("All player orders exhausted. Resetting pool.")
    usedPlayerOrders = []

    // Re-seed the new list with the LAST game played
    // so we don't accidentally repeat the game we just finished immediately after a reset.
    if (lastGamePlayerOrder && lastGamePlayerOrder.length > 0) {
      usedPlayerOrders.push(getPlayerOrderKey(lastGamePlayerOrder))
    }

    // Note: We keep the shuffled result we have now, effectively starting the new cycle
  }

  currentPlayerIndex = 0
  stopAllTurnVoices()
  if (pendingTurnAnnouncementTimeout) {
    clearTimeout(pendingTurnAnnouncementTimeout)
    pendingTurnAnnouncementTimeout = null
  }
  savePlayersToLocalStorage()
  updatePlayerDisplay()

  console.log("Players shuffled:", players)
}

function enablePlayerDragging() {
  const playerDisplay = document.getElementById("player-display")
  isDraggingEnabled = true

  console.log("Player dragging enabled")

  playerDisplay.querySelectorAll(".player-info").forEach((item) => {
    item.draggable = true
    item.addEventListener("dragstart", handleDragStart)
    item.addEventListener("dragover", handleDragOver)
    item.addEventListener("drop", handleDrop)
    item.classList.add("draggable")
  })
}

function disablePlayerDragging() {
  const playerDisplay = document.getElementById("player-display")
  isDraggingEnabled = false

  console.log("Player dragging disabled")

  // Hide drag and shuffle buttons
  const dragBtn = document.getElementById("drag-btn")
  const shuffleBtn = document.getElementById("shuffle-btn")
  if (shuffleBtn) shuffleBtn.classList.remove("visible")
  if (dragBtn) dragBtn.classList.remove("visible")

  playerDisplay.querySelectorAll(".player-info").forEach((item) => {
    item.draggable = false
    item.removeEventListener("dragstart", handleDragStart)
    item.removeEventListener("dragover", handleDragOver)
    item.removeEventListener("drop", handleDrop)
    item.classList.remove("draggable")
  })
}

function handleDragStart(e) {
  e.dataTransfer.setData("text/plain", e.target.dataset.player)
}

function handleDragOver(e) {
  e.preventDefault()
}

function handleDrop(e) {
  e.preventDefault()
  const draggedPlayer = e.dataTransfer.getData("text/plain")
  const dropTarget = e.target.closest(".player-info")

  if (dropTarget) {
    const draggedIndex = players.indexOf(draggedPlayer)
    const dropIndex = players.indexOf(dropTarget.dataset.player)

    console.log(
      `Reordering players: Moving ${draggedPlayer} to position ${dropIndex + 1}`
    )

    // Reorder array
    players.splice(draggedIndex, 1)
    players.splice(dropIndex, 0, draggedPlayer)

    // console.log("New player order:", players)

    currentPlayerIndex = 0
    stopAllTurnVoices()
    if (pendingTurnAnnouncementTimeout) {
      clearTimeout(pendingTurnAnnouncementTimeout)
      pendingTurnAnnouncementTimeout = null
    }
    savePlayersToLocalStorage()
    updatePlayerDisplay()
  }
}

function getPlayerOrderKey(playerArray) {
  // Creates a unique string for the current order (e.g., "Alice|Bob|Charlie")
  return playerArray.join("|")
}

// Calculate player level using a quadratic formula
// Provides quick initial leveling with gradually increasing point requirements
function calculatePlayerLevel(totalPointsAllTime) {
  // New formula: Points = 5n^2 + 35n - 40
  const a = 5 // Coefficient of n^2
  const b = 35 // Coefficient of n
  const c = -40 // Constant term

  const discriminant = Math.sqrt(b * b - 4 * a * (c - totalPointsAllTime))
  const level = Math.floor((-b + discriminant) / (2 * a))
  return level

  // Minimum Points Required for Each Level:
  // Level | Minimum Points | Verification
  // -------------------------------------
  //     1 |             0 | Level 0 → 1
  //     2 |            50 | Level 1 → 2
  //     3 |           110 | Level 2 → 3
  //     4 |           180 | Level 3 → 4
  //     5 |           260 | Level 4 → 5
  //     6 |           350 | Level 5 → 6
  //     7 |           450 | Level 6 → 7
  //     8 |           560 | Level 7 → 8
  //     9 |           680 | Level 8 → 9
  //    10 |           810 | Level 9 → 10
}

function showLevelUpNotification(player, newLevel) {
  // Create notification element
  const notification = document.createElement("div")
  notification.classList.add("level-up-notification")
  notification.innerHTML = `
    <h3>Level Up!</h3>
    <p>${escapeHTML(player)} is now Level ${newLevel}</p>
  `

  // Add to game container or create a specific notification area
  const gameContainer = document.querySelector(".game-container")
  gameContainer.appendChild(notification)

  playSfxSound(sfxSounds.levelUp, 0.75)
  if (!window.isSoundsMuted) {
    setTimeout(() => {
      if (!window.isSoundsMuted) {
        window.SharedClassSync?.playFeedbackAudio?.("praise", { enabled: true })
      }
    }, 700)
  }

  // Automatically remove notification after a few seconds
  setTimeout(() => {
    notification.remove()
  }, 3000)
}

// Initialize statistics for a new player
function initializePlayerStats(playerName) {
  return {
    // Track overall points and game performance
    currentGamePoints: 0,
    totalPointsAllTime: 0,
    playerLevel: 1,
    totalGamesPlayed: 0,
    totalGamesWon: 0,
    winPercentage: 0,

    // Track treasures found by type
    treasuresFound: {
      chest: 0,
      goldBag: 0,
      gem: 0,
      total: 0,
    },
    // Track points earned from each treasure type
    pointsPerTreasureType: {
      chest: 0,
      goldBag: 0,
      gem: 0,
    },

    // Track performance against other players
    versusStats: {},

    // Track current game session statistics
    currentSessionStats: {
      gamesPlayed: 0,
      gamesWon: 0,
      totalSessionPoints: 0,
      winPercentage: 0,

      treasuresFound: {
        chest: 0,
        goldBag: 0,
        gem: 0,
        total: 0,
      },

      pointsPerTreasureType: {
        chest: 0,
        goldBag: 0,
        gem: 0,
      },
    },
  }
}

// Update player stats when a treasure is found
function updateTreasureStats(player, treasureType, points) {
  if (players.length === 0) {
    return
  }

  const stats = playerStats[player]

  // Increment treasure-specific counters
  stats.treasuresFound[treasureType]++
  stats.treasuresFound.total++
  stats.pointsPerTreasureType[treasureType] += points

  stats.currentSessionStats.treasuresFound[treasureType]++
  stats.currentSessionStats.treasuresFound.total++
  stats.currentSessionStats.pointsPerTreasureType[treasureType] += points

  // Update point totals
  stats.currentGamePoints += points // Current game's points
  stats.totalPointsAllTime += points // All-time accumulated points
  stats.currentSessionStats.totalSessionPoints += points // Points earned in current game session

  const previousLevel = stats.playerLevel

  // Recalculate player level based on total points
  stats.playerLevel = calculatePlayerLevel(stats.totalPointsAllTime)

  // Check if level has increased
  if (stats.playerLevel > previousLevel) {
    // Create and show level up notification

    // showLevelUpNotification(player, stats.playerLevel)

    console.log(
      player,
      "leveled up to",
      stats.playerLevel,
      "with",
      stats.totalPointsAllTime,
      "points"
    )
  }
}

// Update player stats at the end of a game
function updatePlayerStats(winner) {
  if (players.length === 0) {
    return
  }

  players.forEach((player) => {
    const stats = playerStats[player]

    // Increment game play counters
    stats.totalGamesPlayed++
    stats.currentSessionStats.gamesPlayed++

    // Update win statistics if player won
    if (winner.includes(player)) {
      stats.totalGamesWon++
      stats.currentSessionStats.gamesWon++
    }

    // Calculate win percentages
    stats.winPercentage = Math.round(
      (stats.totalGamesWon / stats.totalGamesPlayed) * 100
    )
    stats.currentSessionStats.winPercentage = Math.round(
      (stats.currentSessionStats.gamesWon /
        stats.currentSessionStats.gamesPlayed) *
        100
    )

    // Track performance against other players
    players.forEach((opponent) => {
      if (opponent !== player) {
        // Initialize versus stats if not exists
        if (!stats.versusStats[opponent]) {
          stats.versusStats[opponent] = {
            gamesPlayed: 0,
            gamesWon: 0,
            winPercentage: 0,
          }
        }

        // Update games played
        stats.versusStats[opponent].gamesPlayed++

        // Update wins if player won
        if (winner.includes(player)) {
          stats.versusStats[opponent].gamesWon++
          stats.versusStats[opponent].winPercentage = Math.round(
            (stats.versusStats[opponent].gamesWon /
              stats.versusStats[opponent].gamesPlayed) *
              100
          )
        }
      }
    })
  })

  // Save updated stats to persistent storage
  savePlayerStats()

  if (leaderboardPullDeferred) {
    leaderboardPullDeferred = false
    pullLeaderboardFromCloud({ force: true })
  }
}

// Calculate number of treasures based on max words
function calculateTreasureCount(maxWords) {
  const CHEST = 1 // Always 1 chest

  switch (maxWords) {
    case 5: // 3 total
      return {
        CHEST,
        GOLD_BAG: 1,
        GEM: 1,
      }
    case 10: // 4 total
      return {
        CHEST,
        GOLD_BAG: 1,
        GEM: 2,
      }
    case 15: // 5 total
      return {
        CHEST,
        GOLD_BAG: 1,
        GEM: 3,
      }
    case 20: // 6 total
      return {
        CHEST,
        GOLD_BAG: 2,
        GEM: 3,
      }
    case 25: // 7 total
      return {
        CHEST,
        GOLD_BAG: 2,
        GEM: 4,
      }
    case 30: // 8 total
      return {
        CHEST,
        GOLD_BAG: 2,
        GEM: 5,
      }
    case 35: // 9 total
      return {
        CHEST,
        GOLD_BAG: 3,
        GEM: 5,
      }
    case 40: // 10 total
      return {
        CHEST,
        GOLD_BAG: 3,
        GEM: 6,
      }
    default:
      console.warn(`Unexpected maxWords: ${maxWords}, defaulting to 25`)
      return {
        CHEST,
        GOLD_BAG: 2,
        GEM: 4,
      }
  }
}

// Create a treasure div
function createTreasureDiv(treasureType, availableCells) {
  // Randomly select a cell for the treasure
  const treasureCellIndex = Math.floor(Math.random() * availableCells.length)
  const treasureCell = availableCells.splice(treasureCellIndex, 1)[0]

  // Create treasure div element
  const treasureDiv = document.createElement("div")
  treasureDiv.id = `treasure-${treasureType.id}-${Math.random()
    .toString(36)
    .substr(2, 9)}`
  treasureDiv.className = "treasure-div"
  treasureDiv.dataset.points = treasureType.points
  treasureDiv.dataset.type = treasureType.id

  // Create and set treasure image
  const treasureImage = document.createElement("img")
  treasureImage.className = "treasure-image"
  treasureImage.alt = `${treasureType.id} treasure`

  // Get unused images
  let unusedImages = treasureType.images.filter(
    (img) => !usedTreasureImages[treasureType.id].includes(img)
  )

  // If all images have been used, reset the tracking array
  if (unusedImages.length === 0) {
    usedTreasureImages[treasureType.id] = []
    unusedImages = treasureType.images
  }

  // Select random image from unused images
  const randomIndex = Math.floor(Math.random() * unusedImages.length)
  const selectedImage = unusedImages[randomIndex]

  // Track the used image
  usedTreasureImages[treasureType.id].push(selectedImage)

  treasureImage.src = selectedImage

  // Set width based on treasure type
  if (treasureImage.src.endsWith("gem-green.png")) {
    treasureImage.style.width = "45%"
  } else if (treasureImage.src.endsWith("gem-green-2.png")) {
    treasureImage.style.width = "40%"
  } else if (treasureImage.src.endsWith("gem-blue.png")) {
    treasureImage.style.width = "40%"
  } else if (treasureImage.src.endsWith("gem-purple.png")) {
    treasureImage.style.width = "45%"
  } else if (treasureImage.src.endsWith("gem-multicolored.png")) {
    treasureImage.style.width = "60%"
  } else if (treasureType.id === "gem") {
    treasureImage.style.width = "50%"
  }

  if (treasureImage.src.endsWith("gold-sack-ripped.png")) {
    treasureImage.style.width = "50%"
  } else if (treasureImage.src.endsWith("gold-sack-open.svg")) {
    treasureImage.style.width = "75%"
  } else if (treasureType.id === "goldBag") {
    treasureImage.style.width = "90%"
  }

  if (treasureType.id === "chest") {
    treasureImage.style.width = "90%"
  }

  treasureDiv.appendChild(treasureImage)
  treasureDiv.style.setProperty("--cell", treasureCell)
  treasureDiv.dataset.cell = treasureCell

  // Add treasure to game board
  const gameBoard = document.getElementById("game-board")
  gameBoard.appendChild(treasureDiv)

  return treasureCell
}

// used for debugging - updates the grid columns using the input
function setupGridColumnControl() {
  const gridColumnsInput = document.getElementById("grid-columns")
  const gameBoard = document.getElementById("game-board")

  if (gridColumnsInput && gameBoard) {
    gridColumnsInput.addEventListener("change", () => {
      const newGridColumns = parseInt(gridColumnsInput.value)
      gameBoard.style.setProperty("--grid-columns", newGridColumns)
    })
  }
}

// used for debugging - counts the number of cards used in the grid
function updateWordCardCount(count) {
  const wordCardCountElement = document.getElementById("word-card-count")
  if (wordCardCountElement) {
    wordCardCountElement.textContent = `Total Word Cards: ${count}`
  }
}

// Fisher-Yates shuffle algorithm
function shuffleArray(array) {
  const shuffled = [...array]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}
// Preload sounds
function preloadSounds(soundsArray) {
  soundsArray.forEach((sound) => {
    sound.load()
  })
}

// Mute sounds
function setupSoundMuteControl() {
  const muteCheckbox = document.getElementById("mute-sounds-checkbox")

  if (muteCheckbox) {
    muteCheckbox.addEventListener("change", () => {
      const isMuted = muteCheckbox.checked

      // You might want to add a global mute flag
      window.isSoundsMuted = isMuted

      // Optionally save to localStorage
      localStorage.setItem("treasureHuntMuted", JSON.stringify(isMuted))
    })

    // Initialize mute state from localStorage
    const savedMuteState = localStorage.getItem("treasureHuntMuted")
    if (savedMuteState !== null) {
      try {
        const isMuted = JSON.parse(savedMuteState)
        muteCheckbox.checked = isMuted
        window.isSoundsMuted = isMuted
      } catch (e) {
        console.error("Error parsing mute state from localStorage:", e)
        muteCheckbox.checked = false
        window.isSoundsMuted = false
      }
    } else {
      // Ensure it's unchecked by default if no saved state
      muteCheckbox.checked = false
      window.isSoundsMuted = false
    }
  }
}

// Safe sound play function
function playSoundSafely(sound) {
  if (sound instanceof HTMLAudioElement && !window.isSoundsMuted) {
    activeGameSound = sound
    sound.play().catch((error) => {
      // Silently handle any playback errors
      console.error("Sound play error:", error)
    })
  }
}

function playSfxSound(sound, volume = 0.7) {
  if (sound instanceof HTMLAudioElement && !window.isSoundsMuted) {
    try {
      sound.currentTime = 0
      sound.volume = volume
    } catch (e) {}
    sound.play().catch((error) => {
      console.error("SFX play error:", error)
    })
  }
}

function updatePlayerDetails() {
  players.forEach((playerName, index) => {
    if (!playerDetails[playerName]) {
      const voiceId = englishVoices[index % englishVoices.length].voice_id
      playerDetails[playerName] = {
        voiceId: voiceId,
        turnAudio: null
      }
    }
  })
}

const ELEVENLABS_PRONUNCIATION_DICT_ID = "sKcMTMc7IZdOIqGSuKGL"
const ELEVENLABS_PRONUNCIATION_VERSION_ID = "3mTzTQzzgwh88Eo3YcRd"

async function fetchElevenLabsAudio(text, voiceId) {
  if (!userApiKey) return null

  const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`
  const payload = {
    text: text,
    model_id: "eleven_v4_turbo",
    voice_settings: {
      stability: 0.5,
      similarity_boost: 0.75,
      speed: 0.85
    },
    pronunciation_dictionary_locators: [
      {
        pronunciation_dictionary_id: ELEVENLABS_PRONUNCIATION_DICT_ID,
        version_id: ELEVENLABS_PRONUNCIATION_VERSION_ID
      }
    ]
  }

  try {
    let response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": userApiKey
      },
      body: JSON.stringify(payload)
    })

    // Fallback: if dictionary locator is not accessible on this account, retry without it
    if (!response.ok && payload.pronunciation_dictionary_locators) {
      delete payload.pronunciation_dictionary_locators
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": userApiKey
        },
        body: JSON.stringify(payload)
      })
    }

    if (response.ok) {
      const blob = await response.blob()
      const blobUrl = URL.createObjectURL(blob)
      return new Audio(blobUrl)
    } else {
      console.error(`ElevenLabs generation failed for "${text}":`, response.statusText)
    }
  } catch (e) {
    console.error(`Error generating ElevenLabs audio for "${text}":`, e)
  }
  return null
}

function stopAllTurnVoices() {
  if (playingTurnAudio) {
    try {
      playingTurnAudio.pause()
      playingTurnAudio.currentTime = 0
    } catch (e) {}
    playingTurnAudio = null
  }
  if (typeof window !== "undefined") {
    window.SharedClassSync?.stopWinnerAudio?.()
    window.SharedClassSync?.stopFeedbackAudio?.()
  }
}

function resetCachedTurnVoices() {
  Object.keys(playerDetails).forEach((playerName) => {
    const details = playerDetails[playerName]
    if (details.turnAudio) {
      try {
        URL.revokeObjectURL(details.turnAudio.src)
      } catch (e) {}
      details.turnAudio = null
    }
  })
  clearDynamicTurnCache()
}

const dynamicPlayerTurnCache = new Map()

function getDynamicTurnEntry(playerName) {
  const key = String(playerName || "").trim().toLowerCase()
  if (!key) return null
  if (!dynamicPlayerTurnCache.has(key)) {
    dynamicPlayerTurnCache.set(key, {
      audios: [],
      usedVoiceIds: [],
      playedIndices: new Set(),
      lastPlayedIndex: -1,
      pendingPromise: null
    })
  }
  return dynamicPlayerTurnCache.get(key)
}

async function generateNextDynamicTurnAudio(playerName, preferredVoiceId = null) {
  const entry = getDynamicTurnEntry(playerName)
  if (!entry) return null
  if (entry.pendingPromise) return entry.pendingPromise

  const spec = window.SharedClassSync?.getNextDynamicTurnSpec?.(
    playerName,
    entry.usedVoiceIds,
    entry.audios.length,
    preferredVoiceId
  )
  if (!spec) return null

  entry.pendingPromise = (async () => {
    try {
      const audio = await fetchElevenLabsAudio(spec.text, spec.voiceId)
      if (audio) {
        entry.usedVoiceIds.push(spec.voiceId)
        entry.audios.push(audio)
        return audio
      }
    } finally {
      entry.pendingPromise = null
    }
    return null
  })()

  return entry.pendingPromise
}

function pickDynamicTurnAudio(playerName) {
  const entry = getDynamicTurnEntry(playerName)
  if (!entry || entry.audios.length === 0) return null
  let candidates = entry.audios.map((_, i) => i).filter((i) => !entry.playedIndices.has(i))
  if (candidates.length === 0) {
    entry.playedIndices.clear()
    candidates = entry.audios.map((_, i) => i).filter((i) => i !== entry.lastPlayedIndex)
    if (candidates.length === 0) candidates = [0]
  }
  const chosenIdx = candidates[Math.floor(Math.random() * candidates.length)]
  entry.playedIndices.add(chosenIdx)
  entry.lastPlayedIndex = chosenIdx
  return entry.audios[chosenIdx]
}

function clearDynamicTurnCache() {
  for (const entry of dynamicPlayerTurnCache.values()) {
    for (const audio of entry.audios) {
      if (audio?.src && audio.src.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(audio.src)
        } catch (e) {}
      }
    }
  }
  dynamicPlayerTurnCache.clear()
}

function getPlayerTurnAudioUrls(playerName) {
  if (typeof window !== "undefined" && window.SharedClassSync?.getPlayerTurnAudioUrls) {
    return window.SharedClassSync.getPlayerTurnAudioUrls(playerName);
  }
  const clean = String(playerName || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
  if (!clean) return [];
  return [
    `https://all-english-media.allenglish.link/audio/players/${clean}_v1.mp3`,
    `https://all-english-media.allenglish.link/audio/players/${clean}_v2.mp3`,
    `https://all-english-media.allenglish.link/audio/players/${clean}_v3.mp3`,
    `https://all-english-media.allenglish.link/audio/players/${clean}_v4.mp3`,
    `https://all-english-media.allenglish.link/audio/players/${clean}_v5.mp3`,
    `https://all-english-media.allenglish.link/audio/players/${clean}_v6.mp3`
  ];
}

async function precachePlayerTurnAudios() {
  updatePlayerDetails()
  if (players.length === 0) return

  try {
    await window.SharedClassSync?.loadPlayerAudioManifest?.()
  } catch (e) {}

  if (players.length === 0) return

  // 1. Preload pre-recorded CDN audio variations for all players
  for (const playerName of players) {
    const details = playerDetails[playerName]
    const urls = getPlayerTurnAudioUrls(playerName)
    if (details && (!details.preloadedTurnAudios || (urls.length > 0 && details.preloadedTurnAudios.length !== urls.length))) {
      details.preloadedTurnAudios = []
      urls.forEach((url) => {
        try {
          const a = new Audio()
          a.preload = "auto"
          a.src = url
          a.load()
          details.preloadedTurnAudios.push(a)
        } catch (e) {}
      })
    }
  }

  // 2. Fallback: Lazy-seed variation #1 via ElevenLabs only for players without pre-recorded CDN audio
  if (!userApiKey) return

  for (const playerName of players) {
    const details = playerDetails[playerName]
    if (!details || (details.preloadedTurnAudios && details.preloadedTurnAudios.length > 0)) continue

    const entry = getDynamicTurnEntry(playerName)
    if (entry && entry.audios.length === 0) {
      await generateNextDynamicTurnAudio(playerName, details.voiceId)
    }
  }
}

async function announceCurrentPlayerTurn() {
  if (window.isSoundsMuted || players.length === 0) return

  const activePlayerName = players[currentPlayerIndex]
  if (!activePlayerName) return

  const targetPlayerName = activePlayerName

  // If player clicked a cell before the announcement is made, skip it
  if (currentTurnCellClicked) return

  // If activeGameSound is playing, wait for it to finish
  if (activeGameSound && !activeGameSound.paused && !activeGameSound.ended) {
    await new Promise((resolve) => {
      const onEnded = () => {
        activeGameSound.removeEventListener("ended", onEnded)
        activeGameSound.removeEventListener("error", onEnded)
        resolve()
      }
      activeGameSound.addEventListener("ended", onEnded)
      activeGameSound.addEventListener("error", onEnded)
    })
  }

  // Final check before playing
  if (window.isSoundsMuted || currentTurnCellClicked || players[currentPlayerIndex] !== targetPlayerName) return

  updatePlayerDetails()
  const details = playerDetails[activePlayerName]
  if (!details) return

  stopAllTurnVoices()

  // 1. Try pre-recorded CDN audio variation first (random 1 of 3)
  if (!details.preloadedTurnAudios) {
    details.preloadedTurnAudios = []
    const urls = getPlayerTurnAudioUrls(activePlayerName)
    urls.forEach((url) => {
      try {
        const a = new Audio()
        a.preload = "auto"
        a.src = url
        details.preloadedTurnAudios.push(a)
      } catch (e) {}
    })
  }

  if (details.preloadedTurnAudios && details.preloadedTurnAudios.length > 0) {
    const candidateAudio = details.preloadedTurnAudios[Math.floor(Math.random() * details.preloadedTurnAudios.length)]
    if (candidateAudio) {
      candidateAudio.currentTime = 0
      playingTurnAudio = candidateAudio

      try {
        if (currentTurnCellClicked || players[currentPlayerIndex] !== targetPlayerName) return
        await candidateAudio.play()
        return
      } catch (e) {
        console.debug("Pre-recorded audio playback fallback:", e.message)
      }
    }
  }

  // 2. Fallback: lazy multi-variation ElevenLabs caching (Option B)
  const cachedDynamic = pickDynamicTurnAudio(activePlayerName)
  if (cachedDynamic) {
    cachedDynamic.currentTime = 0
    playingTurnAudio = cachedDynamic
    if (currentTurnCellClicked || players[currentPlayerIndex] !== targetPlayerName) return
    cachedDynamic.play().catch((e) => console.error("Error playing turn audio:", e))
    if (userApiKey) {
      generateNextDynamicTurnAudio(activePlayerName, details.voiceId).catch(() => {})
    }
    return
  }

  // 3. Fallback: generate first dynamic ElevenLabs variation on demand if key configured
  if (userApiKey) {
    const audio = await generateNextDynamicTurnAudio(activePlayerName, details.voiceId)
    if (audio) {
      const entry = getDynamicTurnEntry(activePlayerName)
      if (entry && entry.audios.length > 0) {
        entry.playedIndices.add(0)
        entry.lastPlayedIndex = 0
      }
      if (currentTurnCellClicked || players[currentPlayerIndex] !== targetPlayerName) return
      playingTurnAudio = audio
      audio.play().catch((e) => console.error("Error playing turn audio:", e))
      generateNextDynamicTurnAudio(activePlayerName, details.voiceId).catch(() => {})
    }
  }
}

function replayCurrentPlayerTurn() {
  if (window.isSoundsMuted || players.length === 0) return
  if (currentTurnCellClicked) return

  stopAllTurnVoices()
  if (pendingTurnAnnouncementTimeout) {
    clearTimeout(pendingTurnAnnouncementTimeout)
    pendingTurnAnnouncementTimeout = null
  }
  announceCurrentPlayerTurn()
}

function announceCurrentPlayerTurnWithDelay(delay) {
  if (pendingTurnAnnouncementTimeout) {
    clearTimeout(pendingTurnAnnouncementTimeout)
    pendingTurnAnnouncementTimeout = null
  }

  const targetPlayerName = players[currentPlayerIndex]

  pendingTurnAnnouncementTimeout = setTimeout(() => {
    if (currentTurnCellClicked || players[currentPlayerIndex] !== targetPlayerName) return
    announceCurrentPlayerTurn()
  }, delay)
}

function resetFirstPlayerTurn() {
  if (players.length > 0) {
    currentPlayerIndex = 0
    updatePlayerDisplay()
    currentTurnCellClicked = false
    stopAllTurnVoices()
    if (pendingTurnAnnouncementTimeout) {
      clearTimeout(pendingTurnAnnouncementTimeout)
      pendingTurnAnnouncementTimeout = null
    }
    precachePlayerTurnAudios()
  }
}

function resetAndAnnounceFirstPlayerTurn() {
  resetFirstPlayerTurn()
}

// Play a sound from a queued list
function playNextSoundInQueue(soundsArray) {
  if (!Array.isArray(soundsArray) || soundsArray.length === 0) return
  let queueArray = soundPoolQueues.get(soundsArray)
  if (!queueArray) {
    queueArray = shuffleArray([...soundsArray])
    soundPoolQueues.set(soundsArray, queueArray)
  }
  const sound = getNextSound(soundsArray, queueArray)
  playSoundSafely(sound)
}

// Get next sound from queue, reshuffle if empty & don't repeat last sound
function getNextSound(soundsArray, queueArray) {
  if (queueArray.length === 0) {
    // Queue is empty, reshuffle all sounds
    queueArray.push(...shuffleArray(soundsArray))

    // Get last played sound for this type
    const lastSound = soundPoolLastPlayed.get(soundsArray) || null

    // The next sound to be played is at the END of the array (because we use pop)
    const nextIndex = queueArray.length - 1

    // If the next sound matches the last played sound, swap it with a random other one
    if (queueArray[nextIndex] === lastSound && queueArray.length > 1) {
      const randomIndex = Math.floor(Math.random() * nextIndex)
      ;[queueArray[nextIndex], queueArray[randomIndex]] = [
        queueArray[randomIndex],
        queueArray[nextIndex],
      ]
    }
  }

  const nextSound = queueArray.pop()

  // Update last played sound
  soundPoolLastPlayed.set(soundsArray, nextSound)

  return nextSound
}

function createBubbles(numBubbles = 15) {
  const gameBoard = document.getElementById("game-board")

  if (!gameBoard) return

  for (let i = 0; i < numBubbles; i++) {
    const bubble = document.createElement("div")
    bubble.classList.add("bubble")

    // Randomize size
    const size = Math.random() * 30 + 10
    bubble.style.width = `${size}px`
    bubble.style.height = `${size}px`

    // Position near the clicked area
    bubble.style.left = `${Math.random() * 100}%`
    bubble.style.top = `${Math.random() * 100}%`

    // Randomize animation duration
    bubble.style.animationDuration = `${Math.random() * 3 + 2}s`

    gameBoard.appendChild(bubble)

    // Remove bubble after animation
    bubble.addEventListener("animationend", () => {
      bubble.remove()
    })
  }
}

// Initialize or load player stats
function loadPlayerStats() {
  const savedStats = localStorage.getItem("treasureHuntPlayerStats")
  if (savedStats) {
    try {
      playerStats = JSON.parse(savedStats)
      // Restore sessionStatus if games have been played in the current session
      const hasPlayed = Object.values(playerStats).some(
        (stats) => stats.currentSessionStats && stats.currentSessionStats.gamesPlayed > 0
      )
      if (hasPlayed) {
        sessionStatus = true
      }
      refreshObservedAllTimeHashes()
    } catch (e) {
      console.error("Error parsing player stats from localStorage:", e)
      playerStats = {}
    }
  }
}

// Save player stats to localStorage
function savePlayerStats() {
  stampChangedAllTimeStats()
  localStorage.setItem("treasureHuntPlayerStats", JSON.stringify(playerStats))
  queueLeaderboardPush()
}

// --- Leaderboard Cloud Sync (Convex) ---
const LEADERBOARD_CLOUD_KEY = "treasureHuntPlayerStatsCloud"
const LEADERBOARD_GAME_ID = "sunken-treasure"
const LEADERBOARD_PUSH_DEBOUNCE_MS = 1500
const LEADERBOARD_PULL_THROTTLE_MS = 30000

let lastObservedAllTimeHashes = {}
let leaderboardPushTimer = null
let leaderboardPushInFlight = false
let leaderboardPushPending = false
let leaderboardPullInFlight = null
let leaderboardPullDeferred = false
let lastLeaderboardPullAt = 0

function isLeaderboardSyncEnabled() {
  if (!window.SharedClassSync?.getSyncConfig) return false
  if (
    typeof window.SharedClassSync.convexQuery !== "function" ||
    typeof window.SharedClassSync.convexMutation !== "function"
  ) {
    return false
  }
  const cfg = window.SharedClassSync.getSyncConfig()
  return Boolean(cfg && cfg.syncCode)
}

function canonicalJsonStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJsonStringify(item)).join(",") + "]"
  }
  const keys = Object.keys(value).sort()
  return (
    "{" +
    keys
      .filter((k) => value[k] !== undefined)
      .map((k) => JSON.stringify(k) + ":" + canonicalJsonStringify(value[k]))
      .join(",") +
    "}"
  )
}

function hashAllTimeStats(allTimeObj) {
  const str = canonicalJsonStringify(allTimeObj)
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 ^= ch
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= ch + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")
}

function extractAllTimeStats(stats) {
  if (!stats || typeof stats !== "object") return {}
  const copy = JSON.parse(JSON.stringify(stats))
  delete copy.currentSessionStats
  delete copy.currentGamePoints
  delete copy.lastUpdated
  return copy
}

function refreshObservedAllTimeHashes() {
  const next = {}
  Object.keys(playerStats).forEach((name) => {
    if (playerStats[name]) {
      next[name] = hashAllTimeStats(extractAllTimeStats(playerStats[name]))
    }
  })
  lastObservedAllTimeHashes = next
}

function loadLeaderboardCloudState(syncCode) {
  const empty = {
    syncCode: syncCode || "",
    reconciled: false,
    players: {},
    pendingDeletes: {},
  }
  if (!syncCode) return empty
  try {
    const raw = localStorage.getItem(LEADERBOARD_CLOUD_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.syncCode !== syncCode) return empty
    return {
      syncCode,
      reconciled: Boolean(parsed.reconciled),
      players: parsed.players && typeof parsed.players === "object" ? parsed.players : {},
      pendingDeletes:
        parsed.pendingDeletes && typeof parsed.pendingDeletes === "object"
          ? parsed.pendingDeletes
          : {},
    }
  } catch {
    return empty
  }
}

function saveLeaderboardCloudState(state) {
  try {
    localStorage.setItem(LEADERBOARD_CLOUD_KEY, JSON.stringify(state))
  } catch (e) {
    console.warn("Unable to save leaderboard cloud state:", e)
  }
}

function clearLeaderboardCloudState() {
  try {
    localStorage.removeItem(LEADERBOARD_CLOUD_KEY)
  } catch {}
}

function stampChangedAllTimeStats() {
  const cfg = window.SharedClassSync?.getSyncConfig ? window.SharedClassSync.getSyncConfig() : null
  const cloudState = cfg?.syncCode ? loadLeaderboardCloudState(cfg.syncCode) : null
  const now = Date.now()

  Object.keys(playerStats).forEach((name) => {
    const stats = playerStats[name]
    if (!stats) return
    const h = hashAllTimeStats(extractAllTimeStats(stats))
    if (lastObservedAllTimeHashes[name] !== h) {
      const prevCloudTs = cloudState?.players?.[name]?.updatedAt || 0
      const prevDeleteTs = cloudState?.pendingDeletes?.[name] || 0
      stats.lastUpdated = Math.max(now, prevCloudTs + 1, prevDeleteTs + 1)
      lastObservedAllTimeHashes[name] = h
    }
  })

  Object.keys(lastObservedAllTimeHashes).forEach((name) => {
    if (!playerStats[name]) {
      delete lastObservedAllTimeHashes[name]
    }
  })
}

function readCommittedPlayerStats() {
  try {
    const raw = localStorage.getItem("treasureHuntPlayerStats")
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

function recordLocalChangesInCloudState(cloudState, sourceStats = playerStats) {
  let modified = false
  const now = Date.now()

  Object.keys(cloudState.players).forEach((name) => {
    if (!sourceStats[name]) {
      const prevTs = cloudState.players[name]?.updatedAt || 0
      cloudState.pendingDeletes[name] = Math.max(now, prevTs + 1)
      delete cloudState.players[name]
      modified = true
    }
  })

  Object.keys(sourceStats).forEach((name) => {
    if (cloudState.pendingDeletes[name] !== undefined) {
      const stats = sourceStats[name]
      const ts = stats?.lastUpdated || now
      if (ts > cloudState.pendingDeletes[name]) {
        delete cloudState.pendingDeletes[name]
        modified = true
      }
    }
  })

  if (modified) {
    saveLeaderboardCloudState(cloudState)
  }
}

function isGameMidPlay() {
  if (!Array.isArray(players) || players.length === 0) return false
  if (typeof treasuresRemaining !== "number" || treasuresRemaining <= 0) return false
  return players.some((p) => (playerStats[p]?.currentGamePoints || 0) > 0)
}

function applyCloudAllTimeStats(playerName, cloudStatsObj, updatedAt) {
  const existing = playerStats[playerName]
  const baseDefaults = initializePlayerStats(playerName)
  const sanitized = extractAllTimeStats(cloudStatsObj)
  const merged = {
    ...baseDefaults,
    ...sanitized,
    currentGamePoints: existing ? existing.currentGamePoints || 0 : 0,
    currentSessionStats: existing?.currentSessionStats || baseDefaults.currentSessionStats,
    lastUpdated: updatedAt || Date.now(),
  }
  merged.playerLevel = calculatePlayerLevel(merged.totalPointsAllTime || 0)
  playerStats[playerName] = merged
}

function queueLeaderboardPush() {
  if (!isLeaderboardSyncEnabled()) return
  const cfg = window.SharedClassSync.getSyncConfig()
  const cloudState = loadLeaderboardCloudState(cfg.syncCode)
  recordLocalChangesInCloudState(cloudState, readCommittedPlayerStats())

  if (leaderboardPushTimer) {
    clearTimeout(leaderboardPushTimer)
  }
  leaderboardPushTimer = setTimeout(() => {
    leaderboardPushTimer = null
    pushLeaderboardToCloud()
  }, LEADERBOARD_PUSH_DEBOUNCE_MS)
}

async function pushLeaderboardToCloud({ keepalive = false } = {}) {
  if (!isLeaderboardSyncEnabled()) return
  if (leaderboardPushInFlight) {
    leaderboardPushPending = true
    return
  }

  const cfg = window.SharedClassSync.getSyncConfig()
  let cloudState = loadLeaderboardCloudState(cfg.syncCode)

  if (!cloudState.reconciled) {
    if (keepalive) return
    await pullLeaderboardFromCloud({ force: true })
    cloudState = loadLeaderboardCloudState(cfg.syncCode)
    if (!cloudState.reconciled) return
  }

  const committedStats = readCommittedPlayerStats()
  recordLocalChangesInCloudState(cloudState, committedStats)

  const upserts = []
  const now = Date.now()
  Object.keys(committedStats).forEach((name) => {
    const stats = committedStats[name]
    if (!stats) return
    const allTime = extractAllTimeStats(stats)
    const h = hashAllTimeStats(allTime)
    const synced = cloudState.players[name]
    if (!synced && (stats.totalGamesPlayed || 0) === 0 && (stats.totalPointsAllTime || 0) === 0) {
      return
    }
    if (!synced || synced.hash !== h) {
      const updatedAt = Math.max(stats.lastUpdated || now, (synced?.updatedAt || 0) + 1)
      upserts.push({
        playerName: name,
        statsJson: JSON.stringify(allTime),
        updatedAt,
        _hash: h,
      })
    }
  })

  const deletes = Object.entries(cloudState.pendingDeletes).map(([playerName, deletedAt]) => ({
    playerName,
    deletedAt,
  }))

  if (upserts.length === 0 && deletes.length === 0) return

  leaderboardPushInFlight = true
  try {
    const CHUNK = 200
    const maxLoops = Math.max(
      Math.ceil(upserts.length / CHUNK),
      Math.ceil(deletes.length / CHUNK)
    )

    for (let i = 0; i < maxLoops; i++) {
      const upsertBatch = upserts.slice(i * CHUNK, (i + 1) * CHUNK)
      const deleteBatch = deletes.slice(i * CHUNK, (i + 1) * CHUNK)
      const res = await window.SharedClassSync.convexMutation(
        "leaderboard:saveGameStats",
        {
          syncCode: cfg.syncCode,
          pin: cfg.pin || undefined,
          game: LEADERBOARD_GAME_ID,
          upserts: upsertBatch.map(({ playerName, statsJson, updatedAt }) => ({
            playerName,
            statsJson,
            updatedAt,
          })),
          deletes: deleteBatch,
        },
        { keepalive }
      )

      if (!res || !res.ok) {
        console.warn("[LeaderboardSync] Push failed:", res?.message || res)
        return
      }

      upsertBatch.forEach((u) => {
        cloudState.players[u.playerName] = { hash: u._hash, updatedAt: u.updatedAt }
      })
      deleteBatch.forEach((d) => {
        delete cloudState.pendingDeletes[d.playerName]
      })
      saveLeaderboardCloudState(cloudState)
    }
  } catch (err) {
    console.warn("[LeaderboardSync] Push error:", err)
  } finally {
    leaderboardPushInFlight = false
    if (leaderboardPushPending) {
      leaderboardPushPending = false
      queueLeaderboardPush()
    }
  }
}

async function pullLeaderboardFromCloud({ force = false } = {}) {
  if (!isLeaderboardSyncEnabled()) return false

  if (isGameMidPlay()) {
    leaderboardPullDeferred = true
    return false
  }

  const now = Date.now()
  if (!force && now - lastLeaderboardPullAt < LEADERBOARD_PULL_THROTTLE_MS) {
    return false
  }

  if (leaderboardPullInFlight) {
    return leaderboardPullInFlight
  }

  leaderboardPullInFlight = (async () => {
    try {
      const cfg = window.SharedClassSync.getSyncConfig()
      const res = await window.SharedClassSync.convexQuery("leaderboard:getGameStats", {
        syncCode: cfg.syncCode,
        pin: cfg.pin || undefined,
        game: LEADERBOARD_GAME_ID,
      })

      if (!res || !res.ok || !Array.isArray(res.players)) {
        return false
      }

      lastLeaderboardPullAt = Date.now()
      const cloudState = loadLeaderboardCloudState(cfg.syncCode)
      const isFirstReconcile = !cloudState.reconciled

      let localChanged = false
      let playersChanged = false
      let needsPush = false
      const cloudByName = new Map()

      const removeDeletedPlayer = (name) => {
        delete playerStats[name]
        if (Array.isArray(players) && players.includes(name)) {
          players = players.filter((p) => p !== name)
          playersChanged = true
        }
      }

      res.players.forEach((row) => {
        if (row && row.playerName) {
          cloudByName.set(row.playerName, row)
        }
      })

      if (isFirstReconcile) {
        // First connect for this Sync Code: more games played wins (tie -> more points)
        cloudByName.forEach((row, name) => {
          const local = playerStats[name]
          if (row.deletedAt !== undefined) {
            if (local) {
              const localGames = local.totalGamesPlayed || 0
              const localPts = local.totalPointsAllTime || 0
              if (localGames === 0 && localPts === 0) {
                removeDeletedPlayer(name)
                localChanged = true
              } else {
                local.lastUpdated = Math.max(Date.now(), (row.deletedAt || 0) + 1)
                needsPush = true
              }
            }
            return
          }

          let cloudObj = null
          try {
            cloudObj = JSON.parse(row.statsJson)
          } catch {
            return
          }
          if (!cloudObj || typeof cloudObj !== "object") return

          const cloudAllTime = extractAllTimeStats(cloudObj)
          const cloudHash = hashAllTimeStats(cloudAllTime)

          if (!local) {
            applyCloudAllTimeStats(name, cloudAllTime, row.updatedAt)
            cloudState.players[name] = { hash: cloudHash, updatedAt: row.updatedAt }
            localChanged = true
          } else {
            const localGames = local.totalGamesPlayed || 0
            const cloudGames = cloudAllTime.totalGamesPlayed || 0
            const localPts = local.totalPointsAllTime || 0
            const cloudPts = cloudAllTime.totalPointsAllTime || 0
            const cloudWins =
              cloudGames > localGames || (cloudGames === localGames && cloudPts >= localPts)

            if (cloudWins) {
              applyCloudAllTimeStats(name, cloudAllTime, row.updatedAt)
              cloudState.players[name] = { hash: cloudHash, updatedAt: row.updatedAt }
              localChanged = true
            } else {
              local.lastUpdated = Math.max(Date.now(), (row.updatedAt || 0) + 1)
              needsPush = true
            }
          }
        })

        // Any local-only players with actual stats get pushed
        Object.keys(playerStats).forEach((name) => {
          if (!cloudByName.has(name)) {
            const st = playerStats[name]
            if ((st?.totalGamesPlayed || 0) === 0 && (st?.totalPointsAllTime || 0) === 0) {
              return
            }
            if (!st.lastUpdated) {
              st.lastUpdated = Date.now()
            }
            needsPush = true
          }
        })

        cloudState.reconciled = true
        saveLeaderboardCloudState(cloudState)
      } else {
        // Subsequent sync: per-player timestamp / dirty-state merge
        cloudByName.forEach((row, name) => {
          const synced = cloudState.players[name]
          const local = playerStats[name]
          const localHash = local ? hashAllTimeStats(extractAllTimeStats(local)) : null
          const isLocalDirty = Boolean(local && (!synced || localHash !== synced.hash))
          const effectiveCloudTs = Math.max(row.updatedAt || 0, row.deletedAt || 0)

          const pendingDeleteTs = cloudState.pendingDeletes[name]
          if (pendingDeleteTs !== undefined) {
            if (effectiveCloudTs <= pendingDeleteTs) {
              needsPush = true
              return
            }
            delete cloudState.pendingDeletes[name]
          }

          if (row.deletedAt !== undefined) {
            if (local) {
              const localTs = local.lastUpdated || 0
              if (!isLocalDirty || localTs <= row.deletedAt) {
                removeDeletedPlayer(name)
                delete cloudState.players[name]
                localChanged = true
              } else {
                needsPush = true
              }
            } else if (synced) {
              delete cloudState.players[name]
            }
            return
          }

          let cloudObj = null
          try {
            cloudObj = JSON.parse(row.statsJson)
          } catch {
            return
          }
          if (!cloudObj || typeof cloudObj !== "object") return

          const cloudAllTime = extractAllTimeStats(cloudObj)
          const cloudHash = hashAllTimeStats(cloudAllTime)

          if (!local) {
            applyCloudAllTimeStats(name, cloudAllTime, row.updatedAt)
            cloudState.players[name] = { hash: cloudHash, updatedAt: row.updatedAt }
            localChanged = true
          } else if (!isLocalDirty) {
            if (cloudHash !== localHash) {
              applyCloudAllTimeStats(name, cloudAllTime, row.updatedAt)
              localChanged = true
            }
            cloudState.players[name] = { hash: cloudHash, updatedAt: row.updatedAt }
          } else {
            const localTs = local.lastUpdated || 0
            if (row.updatedAt > localTs) {
              applyCloudAllTimeStats(name, cloudAllTime, row.updatedAt)
              cloudState.players[name] = { hash: cloudHash, updatedAt: row.updatedAt }
              localChanged = true
            } else {
              needsPush = true
            }
          }
        })

        // Detect any dirty locals or pending deletes that need pushing
        Object.keys(playerStats).forEach((name) => {
          const st = playerStats[name]
          const synced = cloudState.players[name]
          if (!synced && (st?.totalGamesPlayed || 0) === 0 && (st?.totalPointsAllTime || 0) === 0) {
            return
          }
          const h = hashAllTimeStats(extractAllTimeStats(st))
          if (!synced || synced.hash !== h) {
            needsPush = true
          }
        })
        if (Object.keys(cloudState.pendingDeletes).length > 0) {
          needsPush = true
        }

        saveLeaderboardCloudState(cloudState)
      }

      if (localChanged) {
        refreshObservedAllTimeHashes()
        localStorage.setItem("treasureHuntPlayerStats", JSON.stringify(playerStats))
        if (playersChanged) {
          if (currentPlayerIndex >= players.length) {
            currentPlayerIndex = 0
          }
          if (typeof savePlayersToLocalStorage === "function") {
            savePlayersToLocalStorage()
          }
        }
        if (!isGameMidPlay() && typeof roundStartStats !== "undefined" && roundStartStats !== null) {
          roundStartStats = JSON.parse(JSON.stringify(playerStats))
        }
        if (typeof updatePlayerDisplay === "function") {
          updatePlayerDisplay()
        }
        const statsModal = document.getElementById("stats-modal")
        if (statsModal && statsModal.classList.contains("visible")) {
          renderPlayerStatsModalTable()
        }
      }

      if (needsPush) {
        queueLeaderboardPush()
      }

      return localChanged
    } catch (err) {
      console.warn("[LeaderboardSync] Pull error:", err)
      return false
    } finally {
      leaderboardPullInFlight = null
    }
  })()

  return leaderboardPullInFlight
}

function resetAllSessionStats() {
  sessionStatus = false
  console.log("Session expired: Resetting session stats for ALL players.")

  // Iterate over the entire playerStats object, not just the active players array
  Object.keys(playerStats).forEach((player) => {
    if (playerStats[player]) {
      playerStats[player].currentSessionStats = {
        gamesPlayed: 0,
        gamesWon: 0,
        totalSessionPoints: 0,
        winPercentage: 0,
        treasuresFound: { chest: 0, goldBag: 0, gem: 0, total: 0 },
        pointsPerTreasureType: { chest: 0, goldBag: 0, gem: 0 },
      }
    }
  })

  // Save the cleaned stats to storage immediately
  savePlayerStats()
}

function checkSessionExpiration() {
  const storedData = localStorage.getItem("treasureHuntPlayerData")
  if (!storedData) return false

  try {
    const playerData = JSON.parse(storedData)
    const currentTime = Date.now()
    const CLASS_DURATION = 60 * 60 * 1000
    const timestamp = playerData.timestamp || 0
    if (currentTime - timestamp >= CLASS_DURATION) {
      console.log("Session expired. Resetting session stats.")
      resetAllSessionStats()

      // Only clear shared active players if the cross-app active session is ALSO expired
      const activeSession = window.SharedClassSync?.getActiveSession?.()
      const sessionUpdatedAt = activeSession?.updatedAt || 0
      if (!sessionUpdatedAt || (currentTime - sessionUpdatedAt >= CLASS_DURATION)) {
        if (window.SharedClassSync?.clearActivePlayers) {
          window.SharedClassSync.clearActivePlayers()
        } else {
          localStorage.removeItem(SHARED_ACTIVE_PLAYERS_KEY)
          const { url, token } = getUpstashCredentials()
          if (url && token) {
            syncToUpstash(SHARED_ACTIVE_PLAYERS_KEY, [])
          }
        }
      }
      return true
    }
  } catch (e) {
    console.error("Error checking session expiration:", e)
  }
  return false
}

function populateSeriesDropdown() {
  const seriesSelect = document.getElementById("series-select")
  if (!seriesSelect) return

  const allSeriesEntries = (smartPhonicsWordBank.series && Object.keys(smartPhonicsWordBank.series).length > 0)
    ? Object.entries(smartPhonicsWordBank.series)
    : [["smart-phonics", { name: "Smart Phonics", levels: smartPhonicsWordBank }]];

  let visibleEntries = allSeriesEntries.filter(([slug]) => window.SharedClassSync ? !window.SharedClassSync.isBookHidden(slug) : true)
  if (visibleEntries.length === 0 && allSeriesEntries.length > 0) {
    visibleEntries = [allSeriesEntries[0]]
  }

  seriesSelect.innerHTML = ""
  visibleEntries.forEach(([slug, obj]) => {
    const opt = document.createElement("option")
    opt.value = slug
    opt.textContent = obj.name || (window.SharedClassSync ? window.SharedClassSync.toSeriesDisplayName(slug) : slug)
    seriesSelect.appendChild(opt)
  })

  // Ensure current active series has an option
  let activeSeries = localStorage.getItem("sunken_treasure_selected_series") || "smart-phonics"
  if (activeSeries && !Array.from(seriesSelect.options).some((o) => o.value === activeSeries)) {
    const matched = allSeriesEntries.find(([slug]) => slug === activeSeries)
    if (matched) {
      const opt = document.createElement("option")
      opt.value = activeSeries
      opt.textContent = matched[1].name || (window.SharedClassSync ? window.SharedClassSync.toSeriesDisplayName(activeSeries) : activeSeries)
      seriesSelect.appendChild(opt)
    } else if (visibleEntries.length > 0) {
      activeSeries = visibleEntries[0][0]
      localStorage.setItem("sunken_treasure_selected_series", activeSeries)
    }
  }

  // Add manage books option if total curriculum books > 1
  if (allSeriesEntries.length > 1) {
    const manageOpt = document.createElement("option")
    manageOpt.value = "manage-books"
    manageOpt.textContent = "⚙️ Manage Books..."
    seriesSelect.appendChild(manageOpt)
  }

  const bookOptionsCount = Array.from(seriesSelect.options).filter((o) => o.value !== "manage-books").length
  seriesSelect.style.display = bookOptionsCount > 1 ? "" : "none"
}

function populateWordSetDropdown(targetSeriesKey = null) {
  const unitDropdown = document.getElementById("word-set-dropdown")
  if (!unitDropdown) return

  const allSeriesEntries = (smartPhonicsWordBank.series && Object.keys(smartPhonicsWordBank.series).length > 0)
    ? Object.entries(smartPhonicsWordBank.series)
    : [["smart-phonics", { name: "Smart Phonics", levels: smartPhonicsWordBank }]];

  let visibleEntries = allSeriesEntries.filter(([slug]) => window.SharedClassSync ? !window.SharedClassSync.isBookHidden(slug) : true)
  if (visibleEntries.length === 0 && allSeriesEntries.length > 0) {
    visibleEntries = [allSeriesEntries[0]]
  }

  const seriesSelect = document.getElementById("series-select")
  let seriesKey = targetSeriesKey || (seriesSelect ? seriesSelect.value : null) || localStorage.getItem("sunken_treasure_selected_series") || "smart-phonics"
  if (seriesKey === "manage-books") {
    seriesKey = localStorage.getItem("sunken_treasure_selected_series") || "smart-phonics"
  }
  if (window.SharedClassSync?.isBookHidden(seriesKey) && !targetSeriesKey && visibleEntries.length > 0) {
    seriesKey = visibleEntries[0][0]
    localStorage.setItem("sunken_treasure_selected_series", seriesKey)
  }

  if (seriesSelect && seriesKey) {
    if (!Array.from(seriesSelect.options).some((o) => o.value === seriesKey)) {
      const matched = allSeriesEntries.find(([slug]) => slug === seriesKey)
      const opt = document.createElement("option")
      opt.value = seriesKey
      opt.textContent = matched ? (matched[1].name || seriesKey) : (window.SharedClassSync ? window.SharedClassSync.toSeriesDisplayName(seriesKey) : seriesKey)
      seriesSelect.appendChild(opt)
    }
    seriesSelect.value = seriesKey
    const bookOptionsCount = Array.from(seriesSelect.options).filter((o) => o.value !== "manage-books").length
    seriesSelect.style.display = bookOptionsCount > 1 ? "" : "none"
  }

  unitDropdown.innerHTML = ""
  const allUnits = []

  const createSeparator = () => {
    const sep = document.createElement("option")
    sep.disabled = true
    sep.value = ""
    sep.textContent = "───────"
    return sep
  }

  const seriesObj = (smartPhonicsWordBank.series && smartPhonicsWordBank.series[seriesKey])
    ? smartPhonicsWordBank.series[seriesKey]
    : (smartPhonicsWordBank.series ? Object.values(smartPhonicsWordBank.series)[0] : { name: "Smart Phonics", levels: smartPhonicsWordBank })

  const levels = seriesObj?.levels || seriesObj || {}
  const levelKeys = Object.keys(levels).filter((k) => k.startsWith("level"))

  levelKeys.forEach((level, lIndex) => {
    const unitsInLevel = Object.keys(levels[level])
    unitsInLevel.forEach((unit) => {
      const targetSound = levels[level][unit].targetSound || ""
      const option = document.createElement("option")
      option.value = seriesKey === "smart-phonics" ? `${level}:${unit}` : `${seriesKey}:${level}:${unit}`
      option.textContent = `Level ${level.replace("level", "")} - Unit ${unit.replace("unit", "")} (${targetSound})`
      allUnits.push(option.value)
      unitDropdown.appendChild(option)
    })
    if (lIndex < levelKeys.length - 1) {
      unitDropdown.appendChild(createSeparator())
    }
  })

  // Add separator
  unitDropdown.appendChild(createSeparator())

  // Add manage custom word sets option
  const manageOption = document.createElement("option")
  manageOption.value = "manage-sets"
  manageOption.textContent = "📝 Manage Custom Word Sets..."
  unitDropdown.appendChild(manageOption)

  // Add manage books option if total curriculum books > 1
  if (allSeriesEntries.length > 1) {
    const manageBooksOption = document.createElement("option")
    manageBooksOption.value = "manage-books"
    manageBooksOption.textContent = "📚 Manage Books..."
    unitDropdown.appendChild(manageBooksOption)
  }

  // Add custom word sets
  const customSets = getCustomWordSets()
  Object.keys(customSets).forEach((setName) => {
    const option = document.createElement("option")
    option.value = `custom:${setName}:0` // Add unit placeholder
    option.textContent = `Custom: ${setName}`
    unitDropdown.appendChild(option)
  })

  // Handle URL parameters first
  const urlParams = getUrlParameters()
  if (urlParams.level && urlParams.unit) {
    const level = `${urlParams.level}`
    const unit = `${urlParams.unit}`

    if (validateWordSetSelection(level, unit, seriesKey)) {
      let defaultValue
      if (level === "custom") {
        defaultValue = `custom:${unit}:0`
      } else {
        defaultValue = seriesKey === "smart-phonics" ? `${level}:${unit}` : `${seriesKey}:${level}:${unit}`
      }

      unitDropdown.value = defaultValue
      unitDropdown.dataset.lastValue = defaultValue
      hasInitialUrlWordSet = true
      return
    }
  }

  // Only select random if we didn't set a value from URL params
  if (allUnits.length > 0) {
    const randomIndex = Math.floor(Math.random() * allUnits.length)
    const selectedUnit = allUnits[randomIndex]
    unitDropdown.value = selectedUnit
    unitDropdown.dataset.lastValue = selectedUnit // Set initial lastValue

    // Update URL with the random selection ONLY if explicit URL params were provided
    if (hasExplicitInitialUrl) {
      const parts = selectedUnit.split(":")
      const randomLevel = parts.length === 3 ? parts[1] : parts[0]
      const randomUnit = parts.length === 3 ? parts[2] : parts[1]
      updateUrlParameters(randomLevel, randomUnit, seriesKey)
    }
  }
}

function populateMaxWordsDropdown() {
  const maxWordsDropdown = document.getElementById("max-words")

  // Clear existing options
  maxWordsDropdown.innerHTML = ""

  const savedTotalWords = localStorage.getItem("maxWords")
  const defaultTotalWords = savedTotalWords ? parseInt(savedTotalWords) : 25

  // Create options from 5 to 40, incrementing by 5
  for (let i = 5; i <= 40; i += 5) {
    const option = document.createElement("option")
    option.value = i
    option.textContent = `${i}`

    if (i === defaultTotalWords) {
      option.selected = true
    }

    maxWordsDropdown.appendChild(option)
  }

  // Add event listener to save selected value to localStorage
  maxWordsDropdown.addEventListener("change", () => {
    localStorage.setItem("maxWords", maxWordsDropdown.value)
  })
}

function addUnavailableCells(
  cell,
  unavailableCells,
  availableCells,
  gridColumns,
  gridRows
) {
  const offsets = [
    // The cell itself
    //
    1, // to the right
    2, // 2 cells to the right
    3, // 3 cells to the right
    4, // 4 cells to the right
    5, // 5 cells to the right
    6, // 6 cells to the right
    gridColumns, // directly below
    gridColumns + 1, // bottom-right diagonal
    gridColumns + 2, // bottom-right diagonal + 1 cell
    gridColumns + 3, // bottom-right diagonal + 2 cells
    gridColumns + 4, // bottom-right diagonal + 3 cells
    gridColumns * 2, // 2 rows below
    gridColumns * 2 + 1, // 2 rows below + 1 cell to the right
    gridColumns * 2 + 2, // 2 rows below + 2 cells to the right
    gridColumns * 2 + 3, // 2 rows below + 3 cells to the right
    gridColumns * 2 + 4,

    // above cell and to the left
    -gridColumns, // directly above
    -gridColumns + 1, // top-right diagonal
    -gridColumns + 2, // top-right diagonal + 1 cell
    -gridColumns + 3, // top-right diagonal + 2 cells
    -gridColumns + 4, // top-right diagonal + 3 cells
    -gridColumns - 1, // top-left diagonal
    -gridColumns - 2, // top-left diagonal - 1 cell
    -gridColumns - 3, // top-left diagonal - 2 cells
    -gridColumns - 4, // top-left diagonal - 3 cells
    -gridColumns * 2, // two rows directly above
    -gridColumns * 2 + 1, // top-right diagonal
    -gridColumns * 2 + 2, // top-right diagonal + 1 cell
    -gridColumns * 2 + 3, // top-right diagonal + 2 cells
    -gridColumns * 2 + 4, // top-right diagonal + 3 cells
    -gridColumns * 2 - 1, // top-left diagonal
    -gridColumns * 2 - 2, // top-left diagonal - 1 cell
    -gridColumns * 2 - 3, // top-left diagonal - 2 cells
    -gridColumns * 2 - 4, // top-left diagonal - 3 cells
    -gridColumns * 3, // two rows directly above
    -gridColumns * 3 + 1, // top-right diagonal
    -gridColumns * 3 + 2, // top-right diagonal + 1 cell
    -gridColumns * 3 + 3, // top-right diagonal + 2 cells
    -gridColumns * 3 + 4, // top-right diagonal + 3 cells
    -gridColumns * 3 - 1, // top-left diagonal
    -gridColumns * 3 - 2, // top-left diagonal - 1 cell
    -gridColumns * 3 - 3, // top-left diagonal - 2 cells
    -gridColumns * 3 - 4, // top-left diagonal - 3 cells

    // to the middle left
    -1, // to the left
    -2, // 2 cells to the left
    -3, // 3 cells to the left
    -4, // 4 cells to the left
    -5, // 5 cells to the left
    -6, // 6 cells to the left

    gridColumns - 1, // bottom-left diagonal
    gridColumns - 2, // bottom-left diagonal - 1 cell
    gridColumns - 3, // bottom-left diagonal - 2 cells
    gridColumns - 4, // bottom-left diagonal - 3 cells
    // gridColumns - 5, // bottom-left diagonal - 4 cells
    gridColumns * 2 - 1, // 2 rows below - 1 cell
    gridColumns * 2 - 2, // 2 rows below - 2 cells
    gridColumns * 2 - 3, // 2 rows below - 3 cells
    gridColumns * 2 - 4, // 2 rows below - 4 cells
    // gridColumns * 2 - 5, // 2 rows below - 5 cells

    // below the cell
    gridColumns * 3, // 3 rows below
    gridColumns * 3 + 1, // 3 rows below + 1 cell to the right
    gridColumns * 3 - 1, // 3 rows below - 1 cell to the left
    gridColumns * 3 + 2, // 3 rows below + 2 cells to the right
  ]

  const gameBoard = document.getElementById("game-board")

  offsets.forEach((offset) => {
    const surroundingCell = cell + offset

    // Check if the surrounding cell is within grid bounds
    if (
      surroundingCell >= 0 &&
      surroundingCell < gridColumns * gridRows &&
      !unavailableCells.has(surroundingCell) && // prevent multiple divs being created
      availableCells.includes(surroundingCell) && // check if cell is still available
      // Ensure we don't wrap around rows
      Math.abs((surroundingCell % gridColumns) - (cell % gridColumns)) <= 6
    ) {
      // Add the surrounding cell from unavailableCells
      unavailableCells.add(surroundingCell)
      // Remove the surrounding cell from availableCells
      const index = availableCells.indexOf(surroundingCell)
      if (index > -1) {
        availableCells.splice(index, 1)
      }

      // Create visual element for used cell for debugging
      if (showUsedCellsCheckbox && showUsedCellsCheckbox.checked) {
        const usedCellDiv = document.createElement("div")
        usedCellDiv.className = "unavailable-cell"
        usedCellDiv.style.gridColumn = `${(surroundingCell % gridColumns) + 1}`
        usedCellDiv.style.gridRow = `${
          Math.floor(surroundingCell / gridColumns) + 1
        }`
        gameBoard.appendChild(usedCellDiv)
      }
    }
  })
  // Create visual element for used cell for debugging
  if (showUsedCellsCheckbox && showUsedCellsCheckbox.checked) {
    const usedCellDiv = document.createElement("div")
    usedCellDiv.className = "unavailable-cell-main"
    usedCellDiv.style.gridColumn = `${(cell % gridColumns) + 1}`
    usedCellDiv.style.gridRow = `${Math.floor(cell / gridColumns) + 1}`
    gameBoard.appendChild(usedCellDiv)
  }
  // Add the surrounding cell from unavailableCells
  unavailableCells.add(cell)
  // Remove the surrounding cell from availableCells
  const index = availableCells.indexOf(cell)
  if (index > -1) {
    availableCells.splice(index, 1)
  }
}

function handleWordClick(wordCard, currentCell) {
  if (!gameActive || wordCard.classList.contains("clicked")) return
  gameActive = false

  // Silence active turn announcement and prevent any pending ones
  currentTurnCellClicked = true
  stopAllTurnVoices()
  if (pendingTurnAnnouncementTimeout) {
    clearTimeout(pendingTurnAnnouncementTimeout)
    pendingTurnAnnouncementTimeout = null
  }

  // Hide reordering buttons on first card click
  if (isDraggingEnabled) {
    const shuffleBtn = document.getElementById("shuffle-btn")
    const dragBtn = document.getElementById("drag-btn")
    if (shuffleBtn) shuffleBtn.classList.remove("visible")
    if (dragBtn) dragBtn.classList.remove("visible")
    disablePlayerDragging()
  }

  createBubbles(8)
  playSfxSound(sfxSounds.splash, 0.45)

  wordCard.classList.add("clicked")

  // Find the treasure div for this specific cell
  const treasureDiv = document.querySelector(
    `.treasure-div[data-cell="${currentCell}"]`
  )

  // Check if current cell is a treasure cell
  if (treasureDiv) {
    const treasureType = treasureDiv.dataset.type
    const points = parseInt(treasureDiv.dataset.points)

    const currentPlayer = players[currentPlayerIndex] || "You"

    console.log(
      currentPlayer,
      "found a",
      treasureType,
      "worth",
      points,
      "points!"
    )

    const tierSfx = sfxSounds[treasureType] || sfxSounds.gem
    playSfxSound(tierSfx, 0.75)

    const tierCalloutPool =
      treasureType === "chest"
        ? chestWinSounds
        : treasureType === "goldBag"
        ? goldWinSounds
        : gemWinSounds

    // Play pirate voice callout after treasure SFX
    setTimeout(() => {
      playNextSoundInQueue(tierCalloutPool)
    }, 700)

    // Reveal treasure
    setTimeout(() => {
      treasureDiv.style.display = "flex"

      // Delay popup creation to sync with treasure appearance
      setTimeout(() => {
        // Create and show points popup
        const popup = document.createElement("div")
        popup.className = "points-popup"
        popup.textContent = `+${points}`

        // Position popup above the treasure
        const treasureRect = treasureDiv.getBoundingClientRect()
        popup.style.left = `${
          treasureRect.left + treasureRect.width / 2 - 50
        }px`
        popup.style.top = `${treasureRect.top - 70}px`

        // Add popup to document
        document.body.appendChild(popup)

        // Remove popup after animation
        setTimeout(() => {
          popup.remove()
        }, 4000)
      }, 500) // Wait for half of treasureAppear animation

      updateTreasureStats(currentPlayer, treasureType, points)

      setTimeout(() => {
        treasuresRemaining--
        document.getElementById("treasures-remaining").textContent =
          treasuresRemaining.toString()

        cardsRemaining--
        document.getElementById("cards-remaining").textContent =
          cardsRemaining.toString()

        // Check if all treasures are found
        if (treasuresRemaining === 0) {
          console.log("All treasures found!")
          updatePlayerDisplay()
          endGame()
          gameActive = true
        } else {
          // Don't delay if there are no players
          if (players.length > 0) {
            updatePlayerDisplay()
            setTimeout(() => {
              switchToNextPlayer()
              updatePlayerDisplay()
              gameActive = true
            }, 1500)
          } else {
            gameActive = true
          }
        }
      }, 500)
    }, 300)
  } else {
    // Wrong guess made
    setTimeout(() => {
      playSfxSound(sfxSounds.emptyBubble, 0.5)
    }, 250)

    // Hide the word card after a delay
    setTimeout(() => {
      wordCard.style.visibility = "hidden"
    }, 1200)

    // Play wrong sound effect after a delay
    setTimeout(() => {
      playNextSoundInQueue(wrongSounds)
    }, 700)

    setTimeout(() => {
      switchToNextPlayer()
      updatePlayerDisplay()
      gameActive = true

      cardsRemaining--
      document.getElementById("cards-remaining").textContent =
        cardsRemaining.toString()
    }, 1000)
  }
}

// Determine the winner and end the game
function endGame() {
  let winner

  if (players.length > 0) {
    sessionStatus = true

    // Find player with most points
    winner = players.reduce((acc, currentPlayer) => {
      const currentPoints = playerStats[currentPlayer].currentGamePoints
      const maxPoints = acc.length
        ? playerStats[acc[0]].currentGamePoints
        : -Infinity

      if (currentPoints > maxPoints) {
        return [currentPlayer]
      }
      if (currentPoints === maxPoints) {
        return [...acc, currentPlayer]
      }
      return acc
    }, [])
  }

  playSfxSound(sfxSounds.gameOver, 0.8)

  // Update all players' stats
  updatePlayerStats(winner)

  // Update the "Restore Point" now that the game is officially over.
  // This saves your win so the "New Game" button won't erase it.
  if (typeof roundStartStats !== "undefined") {
    roundStartStats = JSON.parse(JSON.stringify(playerStats))
  }

  // Update last game order
  if (players.length > 0) {
    lastGamePlayerOrder = [...players]

    const currentOrderKey = getPlayerOrderKey(players)
    // Only add if not already in list (sanity check)
    if (!usedPlayerOrders.includes(currentOrderKey)) {
      usedPlayerOrders.push(currentOrderKey)
    }

    savePlayersToLocalStorage()
  }

  // Show completion modal
  setTimeout(() => {
    showCompletionModal(winner)
    if (Array.isArray(winner) && winner.length > 0 && !window.isSoundsMuted) {
      window.SharedClassSync?.playWinnerAnnouncement?.(winner, { enabled: true })
    }
  }, 2000)
}

function updateUrlParameters(level, unit, series = null) {
  const newUrl = new URL(window.location.href)
  const seriesSelect = document.getElementById("series-select")
  const currentSeries = series || (seriesSelect ? seriesSelect.value : null) || "smart-phonics"

  if (currentSeries && currentSeries !== "smart-phonics") {
    newUrl.searchParams.set("series", currentSeries)
  } else {
    newUrl.searchParams.delete("series")
    newUrl.searchParams.delete("book")
  }

  if (level === "custom") {
    // Handle custom sets (level is "custom", unit is the Set Name)
    newUrl.searchParams.set("level", "custom")
    newUrl.searchParams.set("unit", unit)
  } else {
    // Handle standard phonics sets
    // Remove 'level' and 'unit' prefixes for the URL
    const cleanLevel = level.replace("level", "")
    const cleanUnit = unit.replace("unit", "")

    newUrl.searchParams.set("level", cleanLevel)
    newUrl.searchParams.set("unit", cleanUnit)
  }

  // Update the URL in the browser's address bar without reloading the page
  window.history.pushState({}, "", newUrl)
}

function getUrlParameters() {
  const urlParams = new URLSearchParams(window.location.search)
  const rawLevel = urlParams.get("level")
  const rawUnit = urlParams.get("unit")
  const rawSeries = urlParams.get("series") || urlParams.get("book")

  if (!rawLevel || !rawUnit) {
    return { level: null, unit: null, series: rawSeries }
  }

  const isCustomSet = rawLevel === "custom"

  return {
    // If it's custom, return as-is. If standard, prepend 'level'/'unit' for internal use.
    level: isCustomSet ? rawLevel : `level${rawLevel.replace(/^level/i, "")}`,
    unit: isCustomSet ? rawUnit : `unit${rawUnit.replace(/^unit/i, "")}`,
    series: rawSeries,
  }
}


function getActiveWordBank(series = "smart-phonics") {
  const sKey = (window.SharedClassSync && window.SharedClassSync.toSeriesSlug)
    ? window.SharedClassSync.toSeriesSlug(series)
    : series;
  if (smartPhonicsWordBank.series && smartPhonicsWordBank.series[sKey]) {
    return smartPhonicsWordBank.series[sKey].levels;
  }
  return smartPhonicsWordBank;
}

function validateWordSetSelection(level, unit, series = "smart-phonics") {
  function isCustomSet(level) {
    // Check for both URL format ("custom") and Dropdown format ("custom:...")
    return level === "custom" || level.startsWith("custom:")
  }

  // Check for custom word sets
  if (isCustomSet(level)) {
    // Extract set name based on which format we received
    const setName = level === "custom" ? unit : level.split(":")[1]

    const customSets = getCustomWordSets()
    if (!customSets[setName]) {
      console.warn(`Custom word set "${setName}" not found. Using default.`)
      return false
    }
    return true
  }

  // Check if the specified level and unit exist in the word bank
  const bank = getActiveWordBank(series)
  if (!bank[level] || !bank[level][unit]) {
    console.warn(`Invalid level or unit: ${level}, ${unit}. Using default.`)
    return false
  }
  return true
}

function selectWordsFromWordBank(
  level,
  unit,
  maxWords = 30,
  includeExtraWords = false,
  series = "smart-phonics"
) {
 if (level === "custom") {
   const sets = getCustomWordSets()
   const allWords = sets[unit]?.words || []

   // 1. Shuffle ALL available words first
   const shuffledWords = shuffleArray(allWords)

   // 2. Then slice the number of words needed
   // (This ensures we pick a random selection from the whole list)
   return shuffledWords.slice(0, maxWords)
 }

  // Check if the specified level and unit exist
  const bank = getActiveWordBank(series)
  if (!bank[level] || !bank[level][unit]) {
    console.error(`Invalid level or unit: ${level}, ${unit}`)
    return []
  }

  // Get all units for the current level
  const unitsInLevel = Object.keys(bank[level])

  // Find the current unit's index
  const currentUnitIndex = unitsInLevel.indexOf(unit)

  let selectedWords = []

  // Start with the current unit
  let processingUnitIndex = currentUnitIndex

  // Flag to track word selection phase
  let wordPass = "regular"

  // First pass: Add regular words (and extra words if specified)
  // If not enough words, switch to 'extra' pass
  // Add extra words from units, working backwards
  while (
    processingUnitIndex >= 0 &&
    (!maxWords || selectedWords.length < maxWords)
  ) {
    const processingUnit = unitsInLevel[processingUnitIndex]
    const unitData = bank[level][processingUnit]

    let wordsToAdd = []

    // Determine which words to add based on the current pass
    switch (wordPass) {
      case "regular":
        // Add regular words
        wordsToAdd = shuffleArray(unitData.words)

        // If includeExtraWords is true, also add extra words
        if (includeExtraWords && unitData.extraWords) {
          wordsToAdd = [...wordsToAdd, ...shuffleArray(unitData.extraWords)]
        }

        // If we've gone through all units and still need words, switch to extra words
        if (processingUnitIndex === 0) {
          wordPass = "extra"
          processingUnitIndex = currentUnitIndex // Reset to current unit index
        } else {
          // Move to previous unit
          processingUnitIndex--
        }
        break

      case "extra":
        // Only add extra words if they exist and we're still short on words
        if (unitData.extraWords) {
          wordsToAdd = shuffleArray(unitData.extraWords)
        }

        // If we've gone through all units, we're done
        if (processingUnitIndex === 0) {
          wordPass = "done"
        } else {
          // Move to previous unit
          processingUnitIndex--
        }
        break

      case "done":
        // There are no more words to add

        // If there are more words than needed, slice the array
        if (selectedWords.length > maxWords) {
          selectedWords = selectedWords.slice(0, maxWords)
        }

        return selectedWords
    }

    // Remove duplicates while maintaining order
    const mergedSet = new Set([...selectedWords, ...wordsToAdd])
    // Add words from this unit
    selectedWords = [...mergedSet]
  }

  // If there are more words than needed, slice the array
  if (selectedWords.length > maxWords) {
    selectedWords = selectedWords.slice(0, maxWords)
  }

  return selectedWords
}

function createGameboard(isInitialLoad = false) {
  checkSessionExpiration()
  // console.clear()
  const gameBoard = document.getElementById("game-board")
  const wordSetDropdown = document.getElementById("word-set-dropdown")
  let selectedLevel, selectedUnit

  // Reset player turn to first player
  if (players.length > 0) {
    currentPlayerIndex = 0
    console.log(`First Player is ${players[currentPlayerIndex]}`)

    players.forEach((player) => {
      playerStats[player].currentGamePoints = 0
    })

    // This creates a "clean slate" restore point for this specific game
    roundStartStats = JSON.parse(JSON.stringify(playerStats))

    // Show Buttons
    const showLeaderboardBtn = document.getElementById("leaderboard-btn")
    const shuffleBtn = document.getElementById("shuffle-btn")
    const dragBtn = document.getElementById("drag-btn")

    showLeaderboardBtn.classList.add("visible")
    shuffleBtn.classList.add("visible")
    dragBtn.classList.add("visible")

    updatePlayerDisplay()

    enablePlayerDragging()

    // Precache player turn audios silently; first player turn is announced when "Start" is clicked
    currentTurnCellClicked = false
    stopAllTurnVoices()
    if (pendingTurnAnnouncementTimeout) {
      clearTimeout(pendingTurnAnnouncementTimeout)
      pendingTurnAnnouncementTimeout = null
    }
    precachePlayerTurnAudios()
  }

  // Reset used images tracking
  Object.keys(usedTreasureImages).forEach((treasureType) => {
    usedTreasureImages[treasureType] = []
  })

  const seriesSelect = document.getElementById("series-select")
  let selectedSeries = seriesSelect?.value || "smart-phonics"
  if (wordSetDropdown.value.startsWith("custom:")) {
    selectedLevel = "custom"
    selectedUnit = wordSetDropdown.value.split(":")[1] // Get set name
  } else {
    const parts = wordSetDropdown.value.split(":")
    if (parts.length === 3) {
      selectedSeries = parts[0]
      selectedLevel = parts[1]
      selectedUnit = parts[2]
    } else {
      ;[selectedLevel, selectedUnit] = parts
    }
  }

  // Get extra words checkbox state
  const includeExtraWordsCheckbox = document.getElementById(
    "include-extra-words"
  )
  const includeExtraWords = includeExtraWordsCheckbox.checked

  // Get total words from dropdown
  const maxWordsSelect = document.getElementById("max-words")
  const maxWords = parseInt(maxWordsSelect.value)

  const selectedWordSet = selectWordsFromWordBank(
    selectedLevel, // level
    selectedUnit, // current unit
    maxWords, // total words desired
    includeExtraWords, // include extra words
    selectedSeries // series
  )


  const computedStyle = window.getComputedStyle(gameBoard)

  // Get gridRatio from CSS variable
  const gridRatio = parseFloat(computedStyle.getPropertyValue("--grid-ratio"))

  // Get gridColumns from inline style or CSS variables
  const gridColumnsInline = gameBoard.style.getPropertyValue("--grid-columns")
  const gridColumns = gridColumnsInline
    ? parseInt(gridColumnsInline, 10)
    : parseInt(computedStyle.getPropertyValue("--grid-columns"), 10)

  const gridRows = Math.round(gridColumns / gridRatio)

  // used for debugging - Update the grid-columns input value
  const gridColumnsInput = document.getElementById("grid-columns")
  if (gridColumnsInput) {
    gridColumnsInput.value = gridColumns
  }

  gameBoard.innerHTML = ""
  const unavailableCells = new Set()

  // Create an array of all available cells
  const availableCells = Array.from(
    { length: gridColumns * gridRows },
    (_, i) => i
  ).filter(
    (cell) =>
      cell % gridColumns < gridColumns - 4 && // Prevent placement in the last 4 columns
      Math.floor(cell / gridColumns) < gridRows - 2 // Prevent placement in the last 2 rows
  )

  const effectiveMaxWords =
    selectedWordSet.length < maxWords
      ? Math.max(5, Math.floor(selectedWordSet.length / 5) * 5 || 5)
      : maxWords
  const treasureCounts = calculateTreasureCount(effectiveMaxWords)

  // Treasure to Place in the treasureDiv cells
  const treasuresToPlace = [
    { type: TREASURE_TYPES.CHEST, count: treasureCounts.CHEST },
    { type: TREASURE_TYPES.GOLD_BAG, count: treasureCounts.GOLD_BAG },
    { type: TREASURE_TYPES.GEM, count: treasureCounts.GEM },
  ]

  // Track total treasures placed
  let totalTreasuresPlaced = 0

  // Create the treasure Divs
  treasuresToPlace.forEach((treasureConfig) => {
    for (let i = 0; i < treasureConfig.count; i++) {
      // Stop if we've reached max treasures, no available cells, or no more words
      if (availableCells.length === 0 || totalTreasuresPlaced >= selectedWordSet.length) break

      const treasureCell = createTreasureDiv(
        treasureConfig.type,
        availableCells
      )

      addUnavailableCells(
        treasureCell,
        unavailableCells,
        availableCells,
        gridColumns,
        gridRows
      )

      totalTreasuresPlaced++
    }
  })

  // First, assign a word to each treasure cell
  const treasureCells = document.querySelectorAll(".treasure-div")

  treasureCells.forEach((treasureDiv) => {
    const treasureCell = parseInt(treasureDiv.style.getPropertyValue("--cell"))

    // Find a word to place on this treasure cell
    const wordIndex = Math.floor(Math.random() * selectedWordSet.length)
    const word = selectedWordSet.splice(wordIndex, 1)[0]
    if (!word) return

    const wordCard = document.createElement("div")
    wordCard.className = "word-card"
    wordCard.textContent = word

    // Position in grid
    wordCard.style.setProperty("--cell", treasureCell)

    wordCard.addEventListener("click", () =>
      handleWordClick(wordCard, treasureCell)
    )
    gameBoard.appendChild(wordCard)
  })

  // Next, place remaining words in available cells
  selectedWordSet.forEach((word, index) => {
    if (!word) return
    // If no available cells, log and skip
    if (availableCells.length === 0) {
      // console.log(`No more available cells. Skipping word: ${word}`)
      return
    }

    // Randomly select from remaining available cells
    const cellIndex = Math.floor(Math.random() * availableCells.length)
    const cell = availableCells.splice(cellIndex, 1)[0]

    addUnavailableCells(
      cell,
      unavailableCells,
      availableCells,
      gridColumns,
      gridRows
    )

    const wordCard = document.createElement("div")
    wordCard.className = "word-card"
    wordCard.textContent = word

    // Position in grid
    wordCard.style.setProperty("--cell", cell)

    wordCard.addEventListener("click", () => handleWordClick(wordCard, cell))
    gameBoard.appendChild(wordCard)
  })

  // used for debugging - After creating word cards, update the count (for debug)
  const wordCards = document.querySelectorAll(".word-card")

  updateWordCardCount(wordCards.length)
  console.log("Word Cards Created:", wordCards.length)

  cardsRemaining = wordCards.length
  document.getElementById("cards-remaining").textContent = cardsRemaining

  treasuresRemaining = totalTreasuresPlaced
  document.getElementById("treasures-remaining").textContent =
    treasuresRemaining.toString()

  // Create bubbles
  createBubbles(25)
}

function createPlayerStatsTables(playersList) {
  const container = document.createElement("div")

  // Create main stats table
  const mainTable = document.createElement("table")
  mainTable.innerHTML = `
    <thead>
      <tr>
        <th class="rank-header">#</th>
        <th>Player</th>
        <th>Total Points</th>
        <th>Games Won</th>
        <th>Games Played</th>
        <th>Win %</th>
        <th class="actions-header">Actions</th>
      </tr>
    </thead>
    <tbody>
      ${playersList
        .map((player, index) => {
          const stat = playerStats[player]
          const isCurrentPlayer = players.includes(player)

          return `
          <tr class="player-group-${index % 2 === 0 ? "even" : "odd"}">
            <td class="rank-cell">${index + 1}</td>
            <td class="${isCurrentPlayer ? "current-player-cell" : ""}">
                ${escapeHTML(player)}
            </td>
            <td>${stat.totalPointsAllTime || 0}</td>
            <td>${stat.totalGamesWon || 0}</td>
            <td>${stat.totalGamesPlayed || 0}</td>
            <td>${stat.winPercentage || 0}%</td>
            <td class="actions-cell">
                <button class="action-btn rename" data-player="${escapeHTML(player)}" title="Rename">
                    <i class="fa-solid fa-pen-to-square"></i>
                </button>
                <button class="action-btn merge" data-player="${escapeHTML(player)}" title="Merge Stats">
                    <i class="fa-solid fa-code-merge"></i>
                </button>
                <button class="action-btn delete" data-player="${escapeHTML(player)}" title="Delete">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </td>
          </tr>
        `
        })
        .join("")}
    </tbody>
  `

  // Create treasure stats section
  const treasureSection = document.createElement("div")
  treasureSection.innerHTML = "<h3>Treasure Stats</h3>"

  const treasureTable = document.createElement("table")
  treasureTable.innerHTML = `
    <thead>
      <tr>
        <th class="rank-header">#</th> <th></th>
        <th>Total<br>Treasures</th>
        <th><img class="table-treasure-icon" src="pics/treasure-chest.svg" alt="Chests Found"></th>
        <th><img class="table-treasure-icon-goldbag" src="pics/gold-sack-ripped.png" alt="Gold Bags Found"></th>
        <th><img class="table-treasure-icon" src="pics/gem-turquise.png" alt="Gems Found"></th>
        <th><img class="table-treasure-icon" src="pics/treasure-chest.svg" alt="Chest">Points</th>
        <th><img class="table-treasure-icon-goldbag" src="pics/gold-sack-ripped.png" alt="Gold Bag">Points</th>
        <th><img class="table-treasure-icon" src="pics/gem-turquise.png" alt="Gem">Points</th>
      </tr>
    </thead>
    <tbody>
      ${playersList
        .map((player, index) => {
          const stat = playerStats[player]
          const isCurrentPlayer = players.includes(player)

          return `
          <tr class="player-group-${index % 2 === 0 ? "even" : "odd"}">
            <td class="rank-cell">${index + 1}</td> <td class="${
            isCurrentPlayer ? "current-player-cell" : ""
          }">
                ${escapeHTML(player)}
            </td>
            <td>${stat.treasuresFound.total || 0}</td>
            <td>${stat.treasuresFound.chest || 0}</td>
            <td>${stat.treasuresFound.goldBag || 0}</td>
            <td>${stat.treasuresFound.gem || 0}</td>
            <td>${stat.pointsPerTreasureType.chest || 0}</td>
            <td>${stat.pointsPerTreasureType.goldBag || 0}</td>
            <td>${stat.pointsPerTreasureType.gem || 0}</td>
          </tr>
        `
        })
        .join("")}
    </tbody>
  `

  container.appendChild(mainTable)
  treasureSection.appendChild(treasureTable)
  container.appendChild(treasureSection)

  return container
}

function createSessionStatsTables(playersList) {
  const container = document.createElement("div")

  // Create session stats table
  const sessionMainTable = document.createElement("table")
  sessionMainTable.innerHTML = `
    <thead>
      <tr>
        <th class="rank-header">#</th>
        <th>Player</th>
        <th>Session Points</th>
        <th>Game Points</th>
        <th>Games Won</th>
        <th>Games Played</th>
        <th>Win %</th>
      </tr>
    </thead>
    <tbody>
      ${playersList
        .map((player, index) => {
          const stat = playerStats[player]
          return `
          <tr class="player-group-${index % 2 === 0 ? "even" : "odd"}">
            <td class="rank-cell">${index + 1}</td>
            <td>${escapeHTML(player)}</td>
            <td>${stat.currentSessionStats.totalSessionPoints || 0}</td>
            <td>${stat.currentGamePoints || 0}</td>
            <td>${stat.currentSessionStats.gamesWon || 0}</td>
            <td>${stat.currentSessionStats.gamesPlayed || 0}</td>
            <td>${stat.currentSessionStats.winPercentage || 0}%</td>
          </tr>
        `
        })
        .join("")}
    </tbody>
  `

  // Create treasure stats section
  const treasureSection = document.createElement("div")
  treasureSection.innerHTML = "<h3>Treasure Stats</h3>"

  const treasureTable = document.createElement("table")
  treasureTable.innerHTML = `
    <thead>
      <tr>
        <th class="rank-header">#</th> <th></th>
        <th>Total<br>Treasures</th>
        <th><img class="table-treasure-icon" src="pics/treasure-chest.svg" alt="Chests Found"></th>
        <th><img class="table-treasure-icon-goldbag" src="pics/gold-sack-ripped.png" alt="Gold Bags Found"></th>
        <th><img class="table-treasure-icon" src="pics/gem-turquise.png" alt="Gems Found"></th>
        <th><img class="table-treasure-icon" src="pics/treasure-chest.svg" alt="Chest">Points</th>
        <th><img class="table-treasure-icon-goldbag" src="pics/gold-sack-ripped.png" alt="Gold Bag">Points</th>
        <th><img class="table-treasure-icon" src="pics/gem-turquise.png" alt="Gem">Points</th>
      </tr>
    </thead>
    <tbody>
      ${playersList
        .map((player, index) => {
          const stat = playerStats[player].currentSessionStats
          return `
          <tr class="player-group-${index % 2 === 0 ? "even" : "odd"}">
            <td class="rank-cell">${index + 1}</td> <td>${escapeHTML(player)}</td>
            <td>${stat.treasuresFound.total || 0}</td>
            <td>${stat.treasuresFound.chest || 0}</td>
            <td>${stat.treasuresFound.goldBag || 0}</td>
            <td>${stat.treasuresFound.gem || 0}</td>
            <td>${stat.pointsPerTreasureType.chest || 0}</td>
            <td>${stat.pointsPerTreasureType.goldBag || 0}</td>
            <td>${stat.pointsPerTreasureType.gem || 0}</td>
          </tr>
        `
        })
        .join("")}
    </tbody>
  `

  container.appendChild(sessionMainTable)
  treasureSection.appendChild(treasureTable)
  container.appendChild(treasureSection)

  return container
}

function showCompletionModal(winner) {
  const completionModal = document.getElementById("completion-modal")
  const winnerNameSpan = document.getElementById("winner-name")

  if (winner) {
    const completionModalStats = document.getElementById(
      "completion-stats-container"
    )

    // Set winner's name based on number of winners
    winnerNameSpan.textContent =
      winner.length > 1
        ? `It's a tie between ${winner.join(" and ")}!`
        : `${winner[0]} is the winner!`

    // Clear existing stats
    completionModalStats.innerHTML = ""

    // Get all players from playerStats and sort by total points
    const sortedPlayers = [...players].sort((a, b) => {
      // Sort by total session points, if tie then by current game points
      const aSessionPoints =
        playerStats[a].currentSessionStats.totalSessionPoints || 0
      const bSessionPoints =
        playerStats[b].currentSessionStats.totalSessionPoints || 0

      if (bSessionPoints === aSessionPoints) {
        const aGamePoints = playerStats[a].currentGamePoints || 0
        const bGamePoints = playerStats[b].currentGamePoints || 0
        return bGamePoints - aGamePoints
      }

      return bSessionPoints - aSessionPoints
    })

    // Show session stats for current players
    const statsTables = createSessionStatsTables(sortedPlayers)
    completionModalStats.appendChild(statsTables)
  } else {
    winnerNameSpan.textContent = `Congratulations, You found all the treasures!`
  }

  // Show modal
  completionModal.classList.add("visible")
}

function hideCompletionModal() {
  const modal = document.getElementById("completion-modal")
  modal.classList.remove("visible")
}

function showPlayersModal() {
  const playersModal = document.getElementById("players-modal")
  playersModal.classList.add("visible")
}

function hidePlayersModal() {
  const playersModal = document.getElementById("players-modal")
  playersModal.classList.remove("visible")
}

function renderPlayerStatsModalTable() {
  const statsContainer = document.getElementById("player-stats-container")
  if (!statsContainer) return

  statsContainer.innerHTML = ""

  // Get all players from playerStats and sort by total points
  const allPlayers = Object.keys(playerStats).sort((a, b) => {
    // Sort by total points, if tie then by games won
    const aPoints = playerStats[a].totalPointsAllTime || 0
    const bPoints = playerStats[b].totalPointsAllTime || 0

    if (bPoints === aPoints) {
      const aGamesWon = playerStats[a].totalGamesWon || 0
      const bGamesWon = playerStats[b].totalGamesWon || 0
      return bGamesWon - aGamesWon
    }

    return bPoints - aPoints
  })

  const statsTables = createPlayerStatsTables(allPlayers)
  statsContainer.appendChild(statsTables)
}

// Display detailed player stats
function showPlayerStatsModal() {
  const statsModal = document.getElementById("stats-modal")
  const statsContainer = document.getElementById("player-stats-container")

  // RESET EDIT MODE
  const editModeCheckbox = document.getElementById("stats-edit-mode")
  if (editModeCheckbox) {
    editModeCheckbox.checked = false // Uncheck box
    statsContainer.classList.remove("edit-mode-active") // Remove class
  }

  renderPlayerStatsModalTable()

  // Show modal
  statsModal.classList.add("visible")

  pullLeaderboardFromCloud({ force: true })
}

function hidePlayerStatsModal() {
  const statsModal = document.getElementById("stats-modal")
  statsModal.classList.remove("visible")
}

function savePlayers() {
  console.log("Starting savePlayers function...")

  const textarea = document.getElementById("players-textarea")

  const playerInput = textarea.value.trim()

  // Split by comma or newline
  const splitPlayers = playerInput.split(/[,\n]/)
  // Trim whitespace
  const trimmedPlayers = splitPlayers.map((name) => name.trim())
  // Filter out empty names
  const filteredPlayers = trimmedPlayers.filter((name) => name !== "")
  // Remove duplicates
  players = [...new Set(filteredPlayers)]

  console.log("Player list:", players)

  savePlayersToLocalStorage()

  // Ensure stats are initialized for each player
  players.forEach((player) => {
    if (!playerStats[player]) {
      console.log("Initializing player stats for", player)
      playerStats[player] = initializePlayerStats(player)
    }
  })

  // This is commented out because I didn't want to reset stats when editing players
  // resetAllSessionStats()
  hidePlayersModal()
  createGameboard()
  updatePlayerDisplay()
}

function savePlayersToLocalStorage() {
  // Save to localStorage
  try {
    const playerData = {
      players: players,
      timestamp: Date.now(),
      lastGamePlayerOrder: lastGamePlayerOrder,
      usedPlayerOrders: usedPlayerOrders,
    }
    localStorage.setItem("treasureHuntPlayerData", JSON.stringify(playerData))
    console.log("Players successfully saved to localStorage")
    saveActiveSessionPlayers(players)
  } catch (error) {
    console.error("Error saving players to localStorage:", error)
    alert("Unable to save players. Local storage might be full or disabled.")
  }
}

function loadSavedPlayers() {
  const isExpired = checkSessionExpiration()

  let names = []
  if (!isExpired) {
    if (window.SharedClassSync?.getActivePlayers) {
      names = window.SharedClassSync.getActivePlayers() || []
    } else {
      const sharedActive = localStorage.getItem(SHARED_ACTIVE_PLAYERS_KEY)
      if (sharedActive) {
        try {
          const parsed = JSON.parse(sharedActive)
          if (Array.isArray(parsed) && parsed.length > 0) {
            names = parsed
          }
        } catch (e) {
          console.error("Error parsing shared active players:", e)
        }
      }
    }
  }

  const storedData = localStorage.getItem("treasureHuntPlayerData")
  let playerData = {}
  if (storedData) {
    try {
      playerData = JSON.parse(storedData)
    } catch (e) {
      console.error("Error parsing player data from localStorage:", e)
    }
  }

  if (names.length > 0) {
    players = names
    lastGamePlayerOrder = playerData.lastGamePlayerOrder || []
    usedPlayerOrders = playerData.usedPlayerOrders || []
  } else if (storedData) {
    players = playerData.players || []
    lastGamePlayerOrder = playerData.lastGamePlayerOrder || []
    usedPlayerOrders = playerData.usedPlayerOrders || []
  }

  if (players.length > 0) {
    players.forEach((player) => {
      if (!playerStats[player]) {
        playerStats[player] = initializePlayerStats(player)
      }
    })

    const addPlayersBtn = document.getElementById("add-players-btn")
    if (addPlayersBtn) {
      addPlayersBtn.textContent = "Edit Players"
    }

    usedPlayerOrders = []
    lastGamePlayerOrder = []
  }

  const namesToPrefill = players.length > 0 ? players : (playerData.players || [])
  if (namesToPrefill.length > 0) {
    // Pre-fill textarea with active players (or saved players fallback)
    const textarea = document.getElementById("players-textarea")
    if (textarea) {
      textarea.value = namesToPrefill.join(", ")
      console.log("Saved players prefilled in textarea:", textarea.value)
    }
  }
}

function updatePlayerDisplay() {
  const playerDisplayElement = document.getElementById("player-display")

  if (players.length === 0) {
    // 1. Clear the names from the screen
    playerDisplayElement.innerHTML = ""
    playerDisplayElement.style.flexBasis = "auto"

    // 2. Hide the player control buttons
    document.getElementById("leaderboard-btn").classList.remove("visible")
    document.getElementById("shuffle-btn").classList.remove("visible")
    document.getElementById("drag-btn").classList.remove("visible")

    // 3. Reset the main button text back to "Add Players"
    const addPlayersBtn = document.getElementById("add-players-btn")
    if (addPlayersBtn) {
      addPlayersBtn.textContent = "Add Players"
    }

    return
  }

  // add flex-basis: 100% so it's on a new line
  playerDisplayElement.style.flexBasis = "100%"

  // Check if players have changed by comparing current elements with players array
  const currentPlayerElements = Array.from(playerDisplayElement.children)
  const playersHaveChanged =
    currentPlayerElements.length !== players.length ||
    currentPlayerElements.some(
      (element) => !players.includes(element.dataset.player)
    ) // checks if any displayed player isn't in players array

  // First time creation of player elements if they don't exist or if players have changed
  if (playerDisplayElement.children.length === 0 || playersHaveChanged) {
    // Clear existing elements if players have changed
    playerDisplayElement.innerHTML = ""
    players.forEach((player, index) => {
      const playerElement = document.createElement("div")
      playerElement.classList.add("player-info")
      playerElement.dataset.player = player

      playerElement.innerHTML = `
        <span class="player-name">${escapeHTML(player)}</span>
        <span class="player-level"></span>
        <span class="player-session-score" style="display: none;"></span>
        <span class="bullet" style="display: none;">•</span>
        <span class="player-score"></span>
      `

      playerDisplayElement.appendChild(playerElement)
    })

    enablePlayerDragging()
  } else if (
    // checks if any player is in a new position
    currentPlayerElements.some(
      (element, index) => element.dataset.player !== players[index]
    )
  ) {
    // Just reorder existing elements without recreating
    players.forEach((player, index) => {
      const playerElement = playerDisplayElement.querySelector(
        `[data-player="${CSS.escape(player)}"]`
      )
      playerDisplayElement.appendChild(playerElement)
    })
  }
  // Update stats and active state
  players.forEach((player, index) => {
    const playerElement = playerDisplayElement.querySelector(
      `[data-player="${CSS.escape(player)}"]`
    )
    if (playerElement) {
      const playerStat = playerStats[player]
      if (!playerStat) return
      const playerLevel = playerStat.playerLevel
      const currentGamePoints = playerStat.currentGamePoints
      const currentSessionPoints =
        playerStat.currentSessionStats.totalSessionPoints

      // Update stats
      playerElement.querySelector(
        ".player-score"
      ).textContent = `${currentGamePoints}`
      if (sessionStatus) {
        playerElement.querySelector(".bullet").style.display = "inline"
        playerElement.querySelector(".player-session-score").style.display =
          "inline"
        playerElement.querySelector(
          ".player-session-score"
        ).textContent = `${currentSessionPoints}`
      }
      // playerElement.querySelector(
      //   ".player-level"
      // ).textContent = `Lvl ${playerLevel}`

      // Update active state
      if (index === currentPlayerIndex) {
        playerElement.classList.add("active")
        playerElement.title = "Click to replay turn announcement"
      } else {
        playerElement.classList.remove("active")
        playerElement.removeAttribute("title")
      }
    }
  })
}

function switchToNextPlayer() {
  if (players.length === 0) {
    return
  }

  currentPlayerIndex = (currentPlayerIndex + 1) % players.length

  // Announce the next player's turn
  currentTurnCellClicked = false
  stopAllTurnVoices()
  if (pendingTurnAnnouncementTimeout) {
    clearTimeout(pendingTurnAnnouncementTimeout)
    pendingTurnAnnouncementTimeout = null
  }
  announceCurrentPlayerTurnWithDelay(100)
}
// Preload when the page loads
window.addEventListener("load", () => {
  preloadSounds(winSounds)
  preloadSounds(wrongSounds)
})

// --- DELETE LOGIC ---
function deletePlayer(player) {
  if (
    confirm(
      `Are you sure you want to delete "${player}"? This cannot be undone.`
    )
  ) {
    // Remove from players array
    players = players.filter((p) => p !== player)

    // Remove from stats
    delete playerStats[player]

    // Revoke cached turn audio
    if (playerDetails[player]) {
      if (playerDetails[player].turnAudio) {
        try {
          URL.revokeObjectURL(playerDetails[player].turnAudio.src)
        } catch (e) {}
      }
      delete playerDetails[player]
    }

    savePlayersToLocalStorage()
    savePlayerStats()
    updatePlayerDisplay()

    // Refresh the modal if it's open
    showPlayerStatsModal()
  }
}

// --- RENAME LOGIC ---
let playerToRename = null

function openRenameModal(player) {
  playerToRename = player
  const modal = document.getElementById("rename-player-modal")
  document.getElementById("rename-target-name").textContent = player
  document.getElementById("rename-new-name").value = player // Pre-fill
  modal.classList.add("visible")
}

function handleRename() {
  if (!playerToRename) return

  const newName = document.getElementById("rename-new-name").value.trim()

  if (!newName || newName === playerToRename) {
    document.getElementById("rename-player-modal").classList.remove("visible")
    return
  }

  if (playerStats[newName]) {
    alert(
      `Player "${newName}" already exists. Please use the "Merge" button if you want to combine them.`
    )
    return
  }

  // 1. Create new stats entry
  playerStats[newName] = playerStats[playerToRename]

  // 2. Remove old stats entry
  delete playerStats[playerToRename]

  // Update playerDetails if it exists
  if (playerDetails[playerToRename]) {
    playerDetails[newName] = playerDetails[playerToRename]
    delete playerDetails[playerToRename]
  }

  // 3. Update players array (maintain position)
  const index = players.indexOf(playerToRename)
  if (index !== -1) {
    players[index] = newName
  }

  // 4. Update active player index if needed
  if (players.length > 0 && players[currentPlayerIndex] === newName) {
    // Index stays the same, just name changed
  }

  savePlayersToLocalStorage()
  savePlayerStats()
  updatePlayerDisplay()

  document.getElementById("rename-player-modal").classList.remove("visible")
  showPlayerStatsModal() // Refresh table
}

// --- MERGE LOGIC ---
let playerToMerge = null

function openMergeModal(player) {
  playerToMerge = player
  const modal = document.getElementById("merge-player-modal")
  document.getElementById("merge-source-name").textContent = player
  document.getElementById("merge-source-name-display").textContent = player

  const select = document.getElementById("merge-target-select")
  select.innerHTML = ""

  // Populate select with all other players
  Object.keys(playerStats).forEach((p) => {
    if (p !== player) {
      const option = document.createElement("option")
      option.value = p
      option.textContent = p
      select.appendChild(option)
    }
  })

  if (select.options.length === 0) {
    alert("No other players to merge with!")
    return
  }

  modal.classList.add("visible")
}

function handleMerge() {
  if (!playerToMerge) return

  const targetPlayer = document.getElementById("merge-target-select").value
  const sourceStats = playerStats[playerToMerge]
  const targetStats = playerStats[targetPlayer]

  if (!sourceStats || !targetStats) return

  // 1. Sum Numeric Stats
  targetStats.totalPointsAllTime += sourceStats.totalPointsAllTime
  targetStats.totalGamesPlayed += sourceStats.totalGamesPlayed
  targetStats.totalGamesWon += sourceStats.totalGamesWon

  // 2. Sum Treasure Stats
  targetStats.treasuresFound.chest += sourceStats.treasuresFound.chest
  targetStats.treasuresFound.goldBag += sourceStats.treasuresFound.goldBag
  targetStats.treasuresFound.gem += sourceStats.treasuresFound.gem
  targetStats.treasuresFound.total += sourceStats.treasuresFound.total

  targetStats.pointsPerTreasureType.chest +=
    sourceStats.pointsPerTreasureType.chest
  targetStats.pointsPerTreasureType.goldBag +=
    sourceStats.pointsPerTreasureType.goldBag
  targetStats.pointsPerTreasureType.gem += sourceStats.pointsPerTreasureType.gem

  // 3. Recalculate Derived Stats
  targetStats.playerLevel = calculatePlayerLevel(targetStats.totalPointsAllTime)
  targetStats.winPercentage =
    targetStats.totalGamesPlayed > 0
      ? Math.round(
          (targetStats.totalGamesWon / targetStats.totalGamesPlayed) * 100
        )
      : 0

  // 4. Delete Source
  delete playerStats[playerToMerge]
  players = players.filter((p) => p !== playerToMerge)

  // Revoke merged player's audio
  if (playerDetails[playerToMerge]) {
    if (playerDetails[playerToMerge].turnAudio) {
      try {
        URL.revokeObjectURL(playerDetails[playerToMerge].turnAudio.src)
      } catch (e) {}
    }
    delete playerDetails[playerToMerge]
  }

  // Adjust current player index if we deleted a player before the current turn
  if (currentPlayerIndex >= players.length) {
    currentPlayerIndex = 0
  }

  // 5. Save & Update
  savePlayersToLocalStorage()
  savePlayerStats()
  updatePlayerDisplay()

  document.getElementById("merge-player-modal").classList.remove("visible")
  showPlayerStatsModal() // Refresh table
}

function setupEventListeners() {
  // Helper to revert stats to the start of the round (prevents points from abandoned games)
  const revertToRoundStart = () => {
    if (roundStartStats) {
      playerStats = JSON.parse(JSON.stringify(roundStartStats))
      savePlayerStats()
    }
  }

  // for debugging - Add an event listener to clear existing used cell divs when unchecked
  // Only add the event listener if the checkbox exists
  if (showUsedCellsCheckbox) {
    showUsedCellsCheckbox.addEventListener("change", () => {
      if (!showUsedCellsCheckbox.checked) {
        const gameBoard = document.getElementById("game-board")
        const usedCellDivs = gameBoard.querySelectorAll(
          ".unavailable-cell, .unavailable-cell-main"
        )
        usedCellDivs.forEach((div) => div.remove())
      } else createGameboard()
    })
  }

  // Go back to previous player when backspace key is pressed
  document.addEventListener("keydown", function (event) {
    // Check if backspace key is pressed (key code 8)
    if (event.key === "Backspace") {
      // Allow normal backspace in input and textarea fields
      const activeTag = document.activeElement.tagName
      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || document.activeElement.isContentEditable) {
        return
      }

      if (players.length === 0) {
        return
      }

      // Prevent default backspace behavior
      event.preventDefault()

      // Switch to previous player
      currentPlayerIndex =
        (currentPlayerIndex - 1 + players.length) % players.length

      updatePlayerDisplay()

      // Announce turn since it was reverted
      currentTurnCellClicked = false
      stopAllTurnVoices()
      if (pendingTurnAnnouncementTimeout) {
        clearTimeout(pendingTurnAnnouncementTimeout)
        pendingTurnAnnouncementTimeout = null
      }
      announceCurrentPlayerTurnWithDelay(500)
    }
  })

  // Update URL parameters when word set changes
  const wordSetDropdown = document.getElementById("word-set-dropdown")
  wordSetDropdown.addEventListener("change", (event) => {
    if (event.target.value === "manage-sets") {
      // Reset dropdown to previous selection
      event.target.value = event.target.dataset.lastValue || "level2:unit1"
      showCustomWordSetsModal()
      return
    }

    if (event.target.value === "manage-books") {
      event.target.value = event.target.dataset.lastValue || "level2:unit1"
      showManageBooksModal()
      return
    }

    revertToRoundStart()

    event.target.dataset.lastValue = event.target.value

    const parts = event.target.value.split(":")
    const seriesSelect = document.getElementById("series-select")
    let targetSeries = seriesSelect?.value || "smart-phonics"
    let level = parts[0]
    let unit = parts[1]
    if (parts.length === 3) {
      targetSeries = parts[0]
      level = parts[1]
      unit = parts[2]
    }
    updateUrlParameters(level, unit, targetSeries)
    createGameboard()
    updatePlayerDisplay()
    autoSaveCurrentClassUnitTreasureHunt()
  })

  // Series Select Event Listener
  const seriesSelect = document.getElementById("series-select")
  if (seriesSelect) {
    seriesSelect.addEventListener("change", (e) => {
      if (e.target.value === "manage-books") {
        e.target.value = localStorage.getItem("sunken_treasure_selected_series") || "smart-phonics"
        showManageBooksModal()
        return
      }
      const selectedSeries = e.target.value
      localStorage.setItem("sunken_treasure_selected_series", selectedSeries)
      revertToRoundStart()
      populateWordSetDropdown(selectedSeries)
      const parts = (wordSetDropdown.value || "").split(":")
      const level = parts.length === 3 ? parts[1] : parts[0]
      const unit = parts.length === 3 ? parts[2] : parts[1]
      updateUrlParameters(level, unit, selectedSeries)
      createGameboard()
      updatePlayerDisplay()
      autoSaveCurrentClassUnitTreasureHunt()
    })
  }

  // Max Words Select Event Listener
  const maxWordsSelect = document.getElementById("max-words")
  maxWordsSelect.addEventListener("change", () => {
    revertToRoundStart()
    createGameboard()
  })

  // Extra Words Checkbox Event Listener
  const includeExtraWordsCheckbox = document.getElementById(
    "include-extra-words"
  )
  includeExtraWordsCheckbox.addEventListener("change", () => {
    revertToRoundStart()
    createGameboard()
  })

  // Stats Buttons Event Listenerers
  const showStatsBtn = document.getElementById("leaderboard-btn")
  showStatsBtn.addEventListener("click", showPlayerStatsModal)
  const closeStatsBtn = document.getElementById("close-stats-btn")
  closeStatsBtn.addEventListener("click", hidePlayerStatsModal)

  // Event delegation for leaderboard action buttons
  const statsContainer = document.getElementById("player-stats-container")
  if (statsContainer) {
    statsContainer.addEventListener("click", (e) => {
      const btn = e.target.closest(".action-btn")
      if (!btn) return
      
      const player = btn.dataset.player
      if (btn.classList.contains("rename")) {
        openRenameModal(player)
      } else if (btn.classList.contains("merge")) {
        openMergeModal(player)
      } else if (btn.classList.contains("delete")) {
        deletePlayer(player)
      }
    })
  }

  // Replay turn announcement when clicking on the active player only
  const playerDisplay = document.getElementById("player-display")
  if (playerDisplay) {
    playerDisplay.addEventListener("click", (e) => {
      const playerEl = e.target.closest(".player-info")
      if (!playerEl) return

      if (playerEl.classList.contains("active")) {
        replayCurrentPlayerTurn()
      }
    })
  }

  // Add/Save Player Buttons Event Listeners
  const addPlayersBtn = document.getElementById("add-players-btn")
  const savePlayersBtn = document.getElementById("save-players-btn")
  const cancelPlayersBtn = document.getElementById("cancel-players-btn")
  addPlayersBtn.addEventListener("click", showPlayersModal)
  savePlayersBtn.addEventListener("click", () => {
    const addPlayersBtn = document.getElementById("add-players-btn")
    addPlayersBtn.textContent = "Edit Players"

    savePlayers()
  })
  cancelPlayersBtn.addEventListener("click", hidePlayersModal)

  // Play Again button event listener
  const playAgainBtn = document.getElementById("play-again-btn")
  playAgainBtn.addEventListener("click", () => {
    hideCompletionModal()
    // Reset current game
    createGameboard()
    updatePlayerDisplay()
  })

  // Reset Game Button Listener
  document.getElementById("reset-game-btn").addEventListener("click", () => {
    revertToRoundStart()
    updatePlayerDisplay()
    createGameboard()
  })

  // Allow clicking outside the modals to close them
  const completionModal = document.getElementById("completion-modal")
  const statsModal = document.getElementById("stats-modal")
  const playersModal = document.getElementById("players-modal")
  const customSetsModal = document.getElementById("custom-sets-modal")
  const renameModal = document.getElementById("rename-player-modal")
  const mergeModal = document.getElementById("merge-player-modal")

  completionModal.addEventListener("click", (e) => {
    if (e.target.id === "completion-modal") {
      hideCompletionModal()
    }
  })
  statsModal.addEventListener("click", (e) => {
    if (e.target.id === "stats-modal") {
      hidePlayerStatsModal()
    }
  })
  playersModal.addEventListener("click", (e) => {
    if (e.target.id === "players-modal") {
      hidePlayersModal()
    }
  })
  customSetsModal.addEventListener("click", (e) => {
    if (e.target.id === "custom-sets-modal") {
      hideCustomWordSetsModal()
    }
  })

  // Shuffle and Drag button event listeners (moved from index.html inline onclick)
  const shuffleBtn = document.getElementById("shuffle-btn")
  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", shufflePlayers)
  }
  const dragBtn = document.getElementById("drag-btn")
  if (dragBtn) {
    dragBtn.addEventListener("click", () => {
      disablePlayerDragging()
      announceCurrentPlayerTurnWithDelay(200)
    })
  }

  // Add escape key support to modals
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      // Check if ANY modal is currently visible
      const isAnyModalOpen =
        completionModal.classList.contains("visible") ||
        statsModal.classList.contains("visible") ||
        playersModal.classList.contains("visible") ||
        customSetsModal.classList.contains("visible") ||
        (renameModal && renameModal.classList.contains("visible")) ||
        (mergeModal && mergeModal.classList.contains("visible"))

      if (!isAnyModalOpen) return

      // Hide everything
      hideCompletionModal()
      hidePlayerStatsModal()
      hidePlayersModal()
      hideCustomWordSetsModal()
      if (renameModal) renameModal.classList.remove("visible")
      if (mergeModal) mergeModal.classList.remove("visible")

      // Reset current game
      // createGameboard()
    }
  })

  // Rename Modal Listeners
  document
    .getElementById("confirm-rename-btn")
    .addEventListener("click", handleRename)
  document.getElementById("cancel-rename-btn").addEventListener("click", () => {
    document.getElementById("rename-player-modal").classList.remove("visible")
  })

  // Merge Modal Listeners
  document
    .getElementById("confirm-merge-btn")
    .addEventListener("click", handleMerge)
  document.getElementById("cancel-merge-btn").addEventListener("click", () => {
    document.getElementById("merge-player-modal").classList.remove("visible")
  })

  // Edit Mode Toggle Listener
  const editModeCheckbox = document.getElementById("stats-edit-mode")
  editModeCheckbox.addEventListener("change", (e) => {
    const container = document.getElementById("player-stats-container")
    if (e.target.checked) {
      container.classList.add("edit-mode-active")
    } else {
      container.classList.remove("edit-mode-active")
    }
  })

  renameModal.addEventListener("click", (e) => {
    if (e.target.id === "rename-player-modal")
      renameModal.classList.remove("visible")
  })
  mergeModal.addEventListener("click", (e) => {
    if (e.target.id === "merge-player-modal")
      mergeModal.classList.remove("visible")
  })
}

// --- UPSTASH REDIS SYNC MANAGEMENT ---
const SHARED_SETS_KEY = "shared_player_sets"
const OLD_SETS_KEY = "phonics_player_sets"
const SHARED_ACTIVE_PLAYERS_KEY = "shared_active_players"
const UPSTASH_URL_KEY = "upstash_redis_url"
const UPSTASH_TOKEN_KEY = "upstash_redis_token"

function getUpstashCredentials() {
  if (window.SharedClassSync?.getCredentials) {
    return window.SharedClassSync.getCredentials()
  }
  return { url: "", token: "" }
}

function getPlayerSets() {
  const setsJSON = localStorage.getItem(SHARED_SETS_KEY) || localStorage.getItem(OLD_SETS_KEY)
  if (setsJSON) {
    try {
      return JSON.parse(setsJSON)
    } catch (e) {
      console.error("Error parsing player sets from localStorage:", e)
    }
  }
  return {}
}

function savePlayerSets(sets) {
  localStorage.setItem(SHARED_SETS_KEY, JSON.stringify(sets))
  syncToUpstash(SHARED_SETS_KEY, sets)
}

function saveActiveSessionPlayers(namesArray, className = currentLoadedClassName) {
  if (window.SharedClassSync?.saveActivePlayers) {
    window.SharedClassSync.saveActivePlayers(namesArray, className)
  } else {
    localStorage.setItem(SHARED_ACTIVE_PLAYERS_KEY, JSON.stringify(namesArray))
    syncToUpstash(SHARED_ACTIVE_PLAYERS_KEY, namesArray)
  }
}

function handleUpstashError(errorMessage) {
  window.SharedClassSync?.clearSyncConfig?.()
  
  const statusEl = document.getElementById("sync-status")
  const syncSummary = document.getElementById("sync-settings-summary")
  const syncDetails = document.getElementById("sync-settings-details")
  
  if (statusEl) {
    statusEl.textContent = errorMessage || "Sync connection error."
    statusEl.style.color = "red"
  }
  if (syncSummary) {
    syncSummary.textContent = "Cloud Sync (Error)"
  }
  if (syncDetails) {
    syncDetails.open = true
  }
}

async function syncToUpstash(key, data) {
  if (window.SharedClassSync?.syncUpstash) {
    await window.SharedClassSync.syncUpstash(key, data)
  }
}

async function fetchFromUpstash(key) {
  if (window.SharedClassSync?.fetchUpstash) {
    return await window.SharedClassSync.fetchUpstash(key)
  }
  return null
}

async function syncWithUpstashOnLoad() {
  const { url, token } = getUpstashCredentials()
  if (!url || !token) return

  const statusEl = document.getElementById("sync-status")
  const syncSummary = document.getElementById("sync-settings-summary")
  if (statusEl) {
    statusEl.textContent = "Syncing..."
    statusEl.style.color = "white"
  }

  try {
    let activeClassMatch = null
    if (typeof window.SharedClassSync !== "undefined") {
      const { playerSets, classProfiles } = await window.SharedClassSync.loadAllClasses()
      populatePlayerSetSelect()
      activeClassMatch = window.SharedClassSync.findActiveScheduledClass(classProfiles)
    }

    // Priority 1: Scheduled active class in session right now
    if (activeClassMatch) {
      currentLoadedClassName = activeClassMatch.className
      const playerSetSelect = document.getElementById("player-set-select")
      if (playerSetSelect) {
        playerSetSelect.value = activeClassMatch.className
      }
      const sets = getPlayerSets()
      const rawNames = sets[activeClassMatch.className]
      if (rawNames && Array.isArray(rawNames)) {
        const names = window.SharedClassSync?.resolveClassRoster
          ? window.SharedClassSync.resolveClassRoster(activeClassMatch.className, rawNames)
          : rawNames
        const playersTextarea = document.getElementById("players-textarea")
        if (playersTextarea) {
          playersTextarea.value = names.join(", ")
        }
        players = [...names]
        saveActiveSessionPlayers(names, activeClassMatch.className)
        savePlayers()
        updatePlayerDisplay()
      }
      // Check whether latestActiveUnits has a fresher unit for this class/session
      const latestActiveUnits = window.SharedClassSync?.getActiveUnits?.()
      let unitsToApply = (activeClassMatch.profile && Array.isArray(activeClassMatch.profile.units) && activeClassMatch.profile.units.length > 0)
        ? activeClassMatch.profile.units
        : null
      let curIdToApply = activeClassMatch.profile?.curriculumId || null
      let profUpdatedAt = activeClassMatch.profile?.updatedAt || 0

      if (
        latestActiveUnits &&
        Array.isArray(latestActiveUnits.units) &&
        latestActiveUnits.units.length > 0 &&
        (latestActiveUnits.updatedAt || 0) > profUpdatedAt &&
        (
          latestActiveUnits.className === activeClassMatch.className ||
          (
            !latestActiveUnits.className &&
            window.SharedClassSync?.isTimestampInCurrentClassSession?.(latestActiveUnits.updatedAt, activeClassMatch.className, activeClassMatch.profile)
          )
        )
      ) {
        unitsToApply = latestActiveUnits.units
        curIdToApply = latestActiveUnits.curriculumId || curIdToApply
      }

      if (unitsToApply && unitsToApply.length > 0) {
        if (!hasInitialUrlWordSet && !hasExplicitInitialUrl) {
          applyHighestUnitToTreasureHunt(unitsToApply, curIdToApply)
        } else {
          console.log(
            `[Sync] URL parameters take precedence over saved units for ${activeClassMatch.className}`
          )
        }
      }
      const deleteBtn = document.getElementById("delete-set-btn")
      if (deleteBtn) deleteBtn.style.display = "inline-block"
    } else {
      // Priority 2: Outside class hours, fall back to active session & latest cross-app units
      const activeUnitsObj = window.SharedClassSync?.getActiveUnits?.()
      const activeSession = window.SharedClassSync?.getActiveSession?.()
      let unitsToApply = null
      let curIdToApply = null
      if (activeSession && activeSession.className) {
        currentLoadedClassName = activeSession.className
        const playerSetSelect = document.getElementById("player-set-select")
        if (playerSetSelect) playerSetSelect.value = activeSession.className
        const deleteBtn = document.getElementById("delete-set-btn")
        if (deleteBtn) deleteBtn.style.display = "inline-block"

        try {
          const rawProfiles = localStorage.getItem(window.SharedClassSync.SHARED_CLASS_PROFILES_KEY)
          const profiles = rawProfiles ? JSON.parse(rawProfiles) : {}
          const prof = profiles[activeSession.className]
          if (prof && Array.isArray(prof.units) && prof.units.length > 0) {
            unitsToApply = prof.units
            curIdToApply = prof.curriculumId || null
          }
          if (
            activeUnitsObj &&
            Array.isArray(activeUnitsObj.units) &&
            activeUnitsObj.units.length > 0 &&
            (activeUnitsObj.updatedAt || 0) > (prof?.updatedAt || 0) &&
            (
              activeUnitsObj.className === activeSession.className ||
              (
                !activeUnitsObj.className &&
                window.SharedClassSync?.isTimestampInCurrentClassSession?.(activeUnitsObj.updatedAt, activeSession.className, prof)
              )
            )
          ) {
            unitsToApply = activeUnitsObj.units
            curIdToApply = activeUnitsObj.curriculumId || curIdToApply
          }
        } catch {}
      } else if (activeUnitsObj && Array.isArray(activeUnitsObj.units) && activeUnitsObj.units.length > 0) {
        unitsToApply = activeUnitsObj.units
        curIdToApply = activeUnitsObj.curriculumId || null
      }

      if (!hasInitialUrlWordSet && !hasExplicitInitialUrl && unitsToApply && unitsToApply.length > 0) {
        applyHighestUnitToTreasureHunt(unitsToApply, curIdToApply)
      }
      if (activeSession && Array.isArray(activeSession.players) && activeSession.players.length > 0) {
        players = [...activeSession.players]
        const playersTextarea = document.getElementById("players-textarea")
        if (playersTextarea) {
          playersTextarea.value = players.join(", ")
        }
        updatePlayerDisplay()
      } else {
        const dbActive = await fetchFromUpstash(SHARED_ACTIVE_PLAYERS_KEY)
        if (dbActive && Array.isArray(dbActive) && dbActive.length > 0) {
          players = [...dbActive]
          const playersTextarea = document.getElementById("players-textarea")
          if (playersTextarea) {
            playersTextarea.value = players.join(", ")
          }
          updatePlayerDisplay()
        }
      }
    }

    if (statusEl) {
      statusEl.textContent = "Synced successfully!"
      statusEl.style.color = "lightgreen"
    }
    if (syncSummary) {
      syncSummary.textContent = "Cloud Sync (Connected)"
    }
  } catch (err) {
    console.error("Error running onload sync:", err)
    if (statusEl) {
      statusEl.textContent = "Sync failed."
      statusEl.style.color = "red"
    }
    if (syncSummary) {
      syncSummary.textContent = "Cloud Sync (Error)"
    }
  }
}

function populatePlayerSetSelect() {
  const select = document.getElementById("player-set-select")
  const deleteBtn = document.getElementById("delete-set-btn")
  if (!select) return

  select.innerHTML = '<option value="">-- Load Saved List --</option>'

  const sets = getPlayerSets()
  Object.keys(sets).sort().forEach((setName) => {
    const opt = document.createElement("option")
    opt.value = setName
    opt.textContent = setName
    select.appendChild(opt)
  })

  if (currentLoadedClassName && sets[currentLoadedClassName]) {
    select.value = currentLoadedClassName
    if (deleteBtn) deleteBtn.style.display = "inline-block"
  } else if (deleteBtn) {
    deleteBtn.style.display = "none"
  }
}

function setupPlayerSetsSyncEventListeners() {
  const playerSetSelect = document.getElementById("player-set-select")
  const deleteSetBtn = document.getElementById("delete-set-btn")
  const newSetNameInput = document.getElementById("new-player-set-name")
  const saveSetBtn = document.getElementById("save-player-set-btn")

  function initScheduleControlsTreasureHunt() {
    const container = document.getElementById("new-player-set-days-container")
    const startTimeInput = document.getElementById("new-player-set-start-time")
    const endTimeInput = document.getElementById("new-player-set-end-time")
    if (!container || !newSetNameInput) return

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    container.innerHTML = ""
    days.forEach((day) => {
      const label = document.createElement("label")
      label.style.cssText = "display: inline-flex; align-items: center; gap: 2px; font-size: 0.75rem; cursor: pointer; color: white;"
      const chk = document.createElement("input")
      chk.type = "checkbox"
      chk.value = day
      chk.className = "new-player-set-day-chk"
      label.appendChild(chk)
      label.appendChild(document.createTextNode(day))
      container.appendChild(label)
    })

    newSetNameInput.addEventListener("input", () => {
      if (typeof window.SharedClassSync !== "undefined") {
        const sched = window.SharedClassSync.parseScheduleFromName(newSetNameInput.value)
        if (sched) {
          if (startTimeInput) startTimeInput.value = sched.startTime
          if (endTimeInput) endTimeInput.value = sched.endTime
          container.querySelectorAll(".new-player-set-day-chk").forEach((chk) => {
            chk.checked = sched.days.includes(chk.value)
          })
        }
      }
    })
  }

  initScheduleControlsTreasureHunt()

  if (playerSetSelect) {
    playerSetSelect.addEventListener("change", () => {
      const selectedSetName = playerSetSelect.value
      currentLoadedClassName = selectedSetName || null
      if (selectedSetName) {
        const sets = getPlayerSets()
        let names = sets[selectedSetName]
        if (!names && window.SharedClassSync?.getActiveSession) {
          const session = window.SharedClassSync.getActiveSession()
          if (session && session.className === selectedSetName && Array.isArray(session.players) && session.players.length > 0) {
            names = session.players
          }
        }
        if (names && Array.isArray(names) && names.length > 0) {
          const playersTextarea = document.getElementById("players-textarea")
          if (playersTextarea) {
            playersTextarea.value = names.join(", ")
          }
          players = [...names]
          saveActiveSessionPlayers(names, selectedSetName)
          savePlayers()
          updatePlayerDisplay()
        }
        // Load highest unit for this class if available (checking fresher active units for this class/session)
        if (typeof window.SharedClassSync !== "undefined") {
          try {
            const rawProfiles = localStorage.getItem(window.SharedClassSync.SHARED_CLASS_PROFILES_KEY)
            const profiles = rawProfiles ? JSON.parse(rawProfiles) : {}
            const prof = profiles[selectedSetName]
            const latestActiveUnits = window.SharedClassSync.getActiveUnits?.()
            let unitsToApply = (prof && Array.isArray(prof.units) && prof.units.length > 0) ? prof.units : null
            let curIdToApply = prof?.curriculumId || null
            if (
              latestActiveUnits &&
              Array.isArray(latestActiveUnits.units) &&
              latestActiveUnits.units.length > 0 &&
              (latestActiveUnits.updatedAt || 0) > (prof?.updatedAt || 0) &&
              (
                latestActiveUnits.className === selectedSetName ||
                (
                  !latestActiveUnits.className &&
                  window.SharedClassSync.isTimestampInCurrentClassSession?.(latestActiveUnits.updatedAt, selectedSetName, prof)
                )
              )
            ) {
              unitsToApply = latestActiveUnits.units
              curIdToApply = latestActiveUnits.curriculumId || curIdToApply
            }
            if (unitsToApply && unitsToApply.length > 0) {
              applyHighestUnitToTreasureHunt(unitsToApply, curIdToApply)
            }
          } catch (e) {
            console.warn("Error applying units in Treasure Hunt:", e)
          }
        }
        if (deleteSetBtn) deleteSetBtn.style.display = "inline-block"
      } else {
        if (deleteSetBtn) deleteSetBtn.style.display = "none"
      }
    })
  }

  if (saveSetBtn && newSetNameInput) {
    saveSetBtn.addEventListener("click", () => {
      const setName = newSetNameInput.value.trim()
      const namesInput = document.getElementById("players-textarea").value.trim()

      if (!setName) {
        alert("Please enter a name for your list.")
        return
      }
      if (!namesInput) {
        alert("Please enter at least one player name before saving.")
        return
      }

      const names = namesInput
        .split(/[,\n]/)
        .map((name) => name.trim())
        .filter((name) => name.length > 0)

      if (names.length === 0) {
        alert("Please enter valid player names.")
        return
      }

      const sets = getPlayerSets()
      sets[setName] = names
      savePlayerSets(sets)

      currentLoadedClassName = setName

      // Save schedule & current unit in SharedClassSync
      if (typeof window.SharedClassSync !== "undefined") {
        const startTimeInput = document.getElementById("new-player-set-start-time")
        const endTimeInput = document.getElementById("new-player-set-end-time")
        const dayChks = document.querySelectorAll(".new-player-set-day-chk:checked")
        const selectedDays = Array.from(dayChks).map((c) => c.value)

        const wordSetDropdown = document.getElementById("word-set-dropdown")
        let canonicals = []
        if (wordSetDropdown && wordSetDropdown.value && !wordSetDropdown.value.startsWith("custom:") && wordSetDropdown.value !== "manage-sets") {
          const canonical = window.SharedClassSync.toCanonicalUnit(wordSetDropdown.value)
          if (canonical) canonicals = [canonical.id]
        }

        const sched = {
          days: selectedDays.length > 0 ? selectedDays : window.SharedClassSync.parseScheduleFromName(setName).days,
          startTime: startTimeInput?.value || "15:00",
          endTime: endTimeInput?.value || "16:00"
        }

        let profiles = {}
        try {
          profiles = JSON.parse(localStorage.getItem(window.SharedClassSync.SHARED_CLASS_PROFILES_KEY) || "{}")
        } catch {}

        const seriesSelect = document.getElementById("series-select")
        const selectedSeries = window.SharedClassSync.toSeriesSlug
          ? window.SharedClassSync.toSeriesSlug(seriesSelect?.value || "smart-phonics")
          : (seriesSelect?.value || "smart-phonics")
        const existingUnits = Array.isArray(profiles[setName]?.units) ? profiles[setName].units : []
        const preservedUnits = existingUnits.filter((u) => {
          const c = window.SharedClassSync.toCanonicalUnit(u)
          return !c || c.series === selectedSeries
        })
        const unitSet = new Set(preservedUnits)
        canonicals.forEach((id) => unitSet.add(id))

        profiles[setName] = {
          schedule: sched,
          units: Array.from(unitSet),
          curriculumId: selectedSeries,
          updatedAt: Date.now()
        }
        localStorage.setItem(window.SharedClassSync.SHARED_CLASS_PROFILES_KEY, JSON.stringify(profiles))
        window.SharedClassSync.syncUpstash(window.SharedClassSync.SHARED_CLASS_PROFILES_KEY, profiles)
      }

      newSetNameInput.value = ""
      populatePlayerSetSelect()
      playerSetSelect.value = setName
      if (deleteSetBtn) deleteSetBtn.style.display = "inline-block"
      alert(`Saved list "${setName}" successfully!`)
    })
  }

  if (deleteSetBtn && playerSetSelect) {
    deleteSetBtn.addEventListener("click", () => {
      const selectedSetName = playerSetSelect.value
      if (!selectedSetName) return

      if (confirm(`Are you sure you want to delete the list "${selectedSetName}"?`)) {
        if (window.SharedClassSync?.deleteClass) {
          window.SharedClassSync.deleteClass(selectedSetName)
        } else {
          const sets = getPlayerSets()
          delete sets[selectedSetName]
          savePlayerSets(sets)
        }

        populatePlayerSetSelect()
        playerSetSelect.value = ""
        deleteSetBtn.style.display = "none"
      }
    })
  }

  // Cloud Sync (Convex Sync Code + Optional 4-Digit PIN) event listeners
  const connectSyncBtn = document.getElementById("connect-sync-btn")
  const createSyncBtn = document.getElementById("create-sync-btn")
  const disconnectSyncBtn = document.getElementById("disconnect-sync-btn")
  const syncStatus = document.getElementById("sync-status")
  const syncDetails = document.getElementById("sync-settings-details")
  const syncSummary = document.getElementById("sync-settings-summary")
  const syncCodeInput = document.getElementById("sync-code-input")
  const syncPinInput = document.getElementById("sync-pin-input")

  const refreshSyncSettingsUI = () => {
    const cfg = window.SharedClassSync?.getSyncConfig ? window.SharedClassSync.getSyncConfig() : { syncCode: "", pin: "" }
    if (syncCodeInput && cfg.syncCode) syncCodeInput.value = cfg.syncCode
    if (syncPinInput && cfg.pin) syncPinInput.value = cfg.pin
    if (disconnectSyncBtn) {
      disconnectSyncBtn.style.display = cfg.syncCode ? "block" : "none"
    }
    if (syncSummary) {
      syncSummary.textContent = cfg.syncCode ? "Cloud Sync (Connected)" : "Cloud Sync"
    }
  }

  if (syncCodeInput && (connectSyncBtn || createSyncBtn)) {
    refreshSyncSettingsUI()

    const handleSyncClick = async (mode) => {
      const code = syncCodeInput.value.trim()
      const pin = (syncPinInput?.value || "").trim()

      if (!code) {
        if (syncStatus) {
          syncStatus.textContent = "Please enter a Sync Code."
          syncStatus.style.color = "red"
        }
        return
      }
      if (pin && !/^\d{4}$/.test(pin)) {
        if (syncStatus) {
          syncStatus.textContent = "PIN must be 4 digits (or left blank)."
          syncStatus.style.color = "red"
        }
        return
      }

      if (syncStatus) {
        syncStatus.textContent = mode === "create" ? "Creating Sync Code..." : "Connecting & Syncing..."
        syncStatus.style.color = "white"
      }
      if (connectSyncBtn) connectSyncBtn.disabled = true
      if (createSyncBtn) createSyncBtn.disabled = true

      try {
        const res = mode === "create"
          ? await window.SharedClassSync.createSyncWorkspace(code, pin)
          : await window.SharedClassSync.connectSyncWorkspace(code, pin)

        if (res && res.ok) {
          refreshSyncSettingsUI()
          if (syncStatus) {
            syncStatus.textContent = `Connected as "${res.snapshot.syncCode}"!`
            syncStatus.style.color = "lightgreen"
          }
          await syncWithUpstashOnLoad()
          await pullLeaderboardFromCloud({ force: true })
          resetFirstPlayerTurn()
          setTimeout(() => {
            if (syncDetails) syncDetails.open = false
          }, 1500)
        } else {
          if (syncStatus) {
            syncStatus.textContent = res?.message || "Sync failed. Please check your Sync Code."
            syncStatus.style.color = "red"
          }
          if (syncSummary) syncSummary.textContent = "Cloud Sync (Error)"
        }
      } catch (err) {
        console.error("Cloud Sync error:", err)
        if (syncStatus) {
          syncStatus.textContent = "Connection failed. Please try again."
          syncStatus.style.color = "red"
        }
      } finally {
        if (connectSyncBtn) connectSyncBtn.disabled = false
        if (createSyncBtn) createSyncBtn.disabled = false
      }
    }

    connectSyncBtn?.addEventListener("click", () => handleSyncClick("connect"))
    createSyncBtn?.addEventListener("click", () => handleSyncClick("create"))
    disconnectSyncBtn?.addEventListener("click", () => {
      if (leaderboardPushTimer) {
        clearTimeout(leaderboardPushTimer)
        leaderboardPushTimer = null
      }
      clearLeaderboardCloudState()
      window.SharedClassSync?.clearSyncConfig?.()
      syncCodeInput.value = ""
      if (syncPinInput) syncPinInput.value = ""
      refreshSyncSettingsUI()
      if (syncStatus) {
        syncStatus.textContent = "Disconnected from Cloud Sync."
        syncStatus.style.color = "white"
      }
    })
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      pullLeaderboardFromCloud({ force: false })
    }
  })

  window.addEventListener("pagehide", () => {
    if (leaderboardPushTimer) {
      clearTimeout(leaderboardPushTimer)
      leaderboardPushTimer = null
      pushLeaderboardToCloud({ keepalive: true })
    }
  })

  window.addEventListener("ae-cloud-sync-updated", () => {
    if (typeof populatePlayerSetSelect === "function") {
      populatePlayerSetSelect()
    }
  })
}

// Call this when the page loads
document.addEventListener("DOMContentLoaded", async () => {
  setupEventListeners()
  setupGridColumnControl() // For Debuging
  loadPlayerStats()
  loadSavedPlayers()
  populateMaxWordsDropdown()
  if (typeof initWordBank === "function") {
    await initWordBank()
  }
  populateSeriesDropdown()

  // Priority Chain: Explicit URL Param -> Active Class (in syncWithUpstashOnLoad) -> localStorage -> Default ('smart-phonics')
  const urlParams = new URLSearchParams(window.location.search)
  const rawUrlSeries = urlParams.get("series") || urlParams.get("book")
  const rawUrlLevel = urlParams.get("level")
  let initialSeries = "smart-phonics"

  if (rawUrlSeries) {
    initialSeries = window.SharedClassSync ? window.SharedClassSync.toSeriesSlug(rawUrlSeries) : rawUrlSeries
  } else if (rawUrlLevel && rawUrlLevel.includes(":")) {
    initialSeries = rawUrlLevel.split(":")[0]
  } else {
    const savedSeries = localStorage.getItem("sunken_treasure_selected_series")
    if (savedSeries) {
      initialSeries = savedSeries
    }
  }

  const seriesSelectEl = document.getElementById("series-select")
  if (seriesSelectEl) {
    seriesSelectEl.value = initialSeries
  }

  populateWordSetDropdown(initialSeries)
  setupSoundMuteControl()
  setupCustomSetsListeners()
  setupManageBooksListeners()

  // Load ElevenLabs API Key
  const elevenlabsApiKeyInput = document.getElementById("elevenlabs-api-key")
  const saveElevenlabsBtn = document.getElementById("save-elevenlabs-btn")
  const elevenlabsStatus = document.getElementById("elevenlabs-status")
  const apiSettingsSummary = document.getElementById("api-settings-summary")
  const apiSettingsDetails = document.getElementById("api-settings-details")

  if (elevenlabsApiKeyInput) {
    const savedKey = localStorage.getItem("elevenlabs_api_key")
    if (savedKey) {
      userApiKey = savedKey
      elevenlabsApiKeyInput.value = userApiKey
      if (apiSettingsSummary) apiSettingsSummary.textContent = "ElevenLabs API Settings (Saved)"
    }
  }

  createGameboard(true)

  populatePlayerSetSelect()
  await syncWithUpstashOnLoad()
  pullLeaderboardFromCloud({ force: true })
  setupPlayerSetsSyncEventListeners()

  resetFirstPlayerTurn()

  if (saveElevenlabsBtn && elevenlabsApiKeyInput) {
    saveElevenlabsBtn.addEventListener("click", async () => {
      const key = elevenlabsApiKeyInput.value.trim()
      if (!key) {
        userApiKey = ""
        localStorage.removeItem("elevenlabs_api_key")
        window.SharedClassSync?.setSharedApiKey?.("")
        if (elevenlabsStatus) {
          elevenlabsStatus.textContent = "API Key cleared."
          elevenlabsStatus.style.color = "lightgreen"
        }
        if (apiSettingsSummary) {
          apiSettingsSummary.textContent = "ElevenLabs API Settings"
        }
        resetCachedTurnVoices()
        return
      }

      if (elevenlabsStatus) {
        elevenlabsStatus.textContent = "Verifying..."
        elevenlabsStatus.style.color = "white"
      }
      saveElevenlabsBtn.disabled = true

      try {
        const response = await fetch("https://api.elevenlabs.io/v1/voices", {
          method: "GET",
          headers: {
            "xi-api-key": key
          }
        })

        if (response.ok) {
          userApiKey = key
          localStorage.setItem("elevenlabs_api_key", userApiKey)
          window.SharedClassSync?.setSharedApiKey?.(userApiKey)
          resetCachedTurnVoices()
          precachePlayerTurnAudios()

          if (elevenlabsStatus) {
            elevenlabsStatus.textContent = "Connected successfully!"
            elevenlabsStatus.style.color = "lightgreen"
          }
          if (apiSettingsSummary) {
            apiSettingsSummary.textContent = "ElevenLabs API Settings (Connected)"
          }

          saveElevenlabsBtn.disabled = false

          setTimeout(() => {
            if (apiSettingsDetails) apiSettingsDetails.open = false
          }, 1500)
        } else {
          throw new Error("Invalid API Key")
        }
      } catch (err) {
        console.error("ElevenLabs verification error:", err)
        if (elevenlabsStatus) {
          elevenlabsStatus.textContent = "Verification failed. Invalid API Key."
          elevenlabsStatus.style.color = "red"
        }
        if (apiSettingsSummary) {
          apiSettingsSummary.textContent = "ElevenLabs API Settings (Error)"
        }
        saveElevenlabsBtn.disabled = false
      }
    })
  }

  const flushVoicesBtn = document.getElementById("flush-voices-btn")
  if (flushVoicesBtn) {
    flushVoicesBtn.addEventListener("click", () => {
      resetCachedTurnVoices()
      precachePlayerTurnAudios()

      if (elevenlabsStatus) {
        elevenlabsStatus.textContent = "Audio cache flushed successfully!"
        elevenlabsStatus.style.color = "lightgreen"
        setTimeout(() => {
          if (elevenlabsStatus.textContent === "Audio cache flushed successfully!") {
            elevenlabsStatus.textContent = ""
          }
        }, 3000)
      }
    })
  }
})
