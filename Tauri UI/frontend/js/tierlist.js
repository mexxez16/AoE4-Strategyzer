// Tierlist functionality
// Tierlists are rendered dynamically (no static tier rows in index.html).
// Supported views: general, personal, and team-game tierlists per
// game size (2v2/3v3/4v4) and role (Boomer, Cav, Infantry, FC, ...).

// Tierlist data structure: slug -> { [tierId]: [civId, ...] }
let tierlistData = {};

// Ordered tier ids per tierlist (S-D by default, custom tiers appended)
let tierOrder = {};

let currentTierlistType = 'general';
let teamGameSize = '2v2';
let oneVsOneMapType = ''; // '' = all map types, otherwise a map type id
let oneVsOneType = '';    // '' = all playstyle types, otherwise a playstyle type
let oneVsOneMapId = '';   // '' = all maps, otherwise a concrete map id
let teamGameRole = 'default';
let draggedCiv = null;
let tierDragDropEnabled = false; // Flag to prevent duplicate event listeners

const DEFAULT_TIERS = ['S', 'A', 'B', 'C', 'D'];

// Tier colors matching the project's gold/blue scheme (S = gold ... D = deep blue)
const DEFAULT_TIER_STYLES = {
    'S': { background: '#f3be6e', color: '#3a2d12' },
    'A': { background: '#c8873f', color: '#fdf6e9' },
    'B': { background: '#7d99b5', color: '#f4f0e6' },
    'C': { background: '#567a9c', color: '#f4f0e6' },
    'D': { background: '#2f4d6b', color: '#f4f0e6' }
};

// Palette cycled through by custom tiers
const CUSTOM_TIER_PALETTE = [
    { background: '#8d6cc8', color: '#f4f0e6' },
    { background: '#4f9d69', color: '#f4f0e6' },
    { background: '#c86a6a', color: '#f4f0e6' },
    { background: '#6cc8bd', color: '#22403c' },
    { background: '#c8a24f', color: '#3a2d12' }
];

const TEAM_GAME_SIZES = ['2v2', '3v3', '4v4'];

const TEAM_GAME_ROLES = [
    { id: 'default', label: 'Allround' },
    { id: 'boomer', label: 'Boomer' },
    { id: 'cav', label: 'Cav' },
    { id: 'infantry', label: 'Infantry' },
    { id: 'fc', label: 'FC' },
    { id: 'mobile-ranged', label: 'Mobile Ranged' },
    { id: 'dark-age', label: 'Dark Age' },
    { id: 'feudal-age', label: 'Feudal Age' }
];

// Slugs: 'general', 'personal', '2v2', '2v2-boomer', ...
function currentSlug() {
    if (currentTierlistType === 'general') return 'general';
    if (currentTierlistType === 'personal') return 'personal';
    if (currentTierlistType === '1v1') return oneVsOneSlug();
    if (currentTierlistType === 'profile') return 'general'; // read-only view
    return teamGameSlug(teamGameSize, teamGameRole);
}

function teamGameSlug(size, role) {
    return size === '2v2' && role === 'default' ? '2v2' : `${size}-${role}`;
}

function tierFileName(slug) {
    return `${slug}-tierlist.json`;
}

function storageKey(slug) {
    return `aoe4-tierlist-${slug}`;
}

// Initialize tierlist
// Note: This function is now async to properly wait for file loading
async function initializeTierlist() {
    // Files are the primary source of truth; localStorage is only a fallback
    // if the files couldn't be loaded (prevents stale data from overriding files)
    const legacyKeys = {
        'general': 'aoe4-tierlist-general',
        'personal': 'aoe4-tierlist-personal',
        '2v2': 'aoe4-tierlist-team-game'
    };

    for (const slug of ['general', 'personal', '2v2']) {
        await loadTierlistFromDisk(slug);

        if (!tierlistData[slug]) {
            // File load failed - fall back to saved data
            const legacyKey = legacyKeys[slug];
            const saved = localStorage.getItem(legacyKey || storageKey(slug));
            if (saved) {
                try {
                    const parsed = JSON.parse(saved);
                    if (parsed && typeof parsed === 'object' && parsed.S !== undefined) {
                        tierlistData[slug] = parsed;
                    }
                } catch (e) {
                    console.warn(`Invalid localStorage data for ${slug} tierlist`);
                }
            }
        }

        // Guarantee data + tier order exist (e.g. first run with no files)
        await ensureTierlistLoaded(slug);
    }

    populateAllTierlists();
}

// Load one tierlist file (legacy team-game-tierlist.json is mapped to 2v2)
// Sets tierlistData[slug]
async function loadTierlistFromDisk(slug) {
    try {
        let fileName = tierFileName(slug);
        let fallbackSlug = null;
        if (slug === '2v2') {
            fallbackSlug = 'team-game'; // legacy pre-role team-game tierlist
        }

        let content = await readFileSystemFile('tierlist', fileName);
        if (!content && fallbackSlug) {
            content = await readFileSystemFile('tierlist', tierFileName(fallbackSlug));
            if (content) fileName = tierFileName(fallbackSlug);
        }
        if (!content) return;

        const data = JSON.parse(content);
        const tiers = data.tiers || data;
        if (tiers && typeof tiers === 'object' && tiers.S !== undefined) {
            tierlistData[slug] = tiers;
            tierOrder[slug] = Array.isArray(data.tierOrder)
                ? data.tierOrder.filter(t => tiers[t] !== undefined)
                : null;
            localStorage.setItem(storageKey(slug), JSON.stringify(tiers));
            console.log(`Loaded tierlist from file: ${fileName}`);
        }
    } catch (error) {
        console.log(`Error loading ${slug} tierlist from file:`, error);
    }
}

// Ensure data + tier order exist for a slug, loading from disk once
async function ensureTierlistLoaded(slug) {
    if (tierlistData[slug] === undefined) {
        await loadTierlistFromDisk(slug);
    }
    if (tierlistData[slug] === undefined) {
        tierlistData[slug] = emptyTiers(slug);
    }
    if (tierOrder[slug] === undefined) {
        tierOrder[slug] = getTierOrder(slug);
    }
}

function getTierOrder(slug) {
    if (Array.isArray(tierOrder[slug]) && tierOrder[slug].length > 0) {
        return tierOrder[slug];
    }
    return [...DEFAULT_TIERS];
}

function emptyTiers(slug) {
    const tiers = {};
    getTierOrder(slug).forEach(tier => { tiers[tier] = []; });
    return tiers;
}

// Show specific tierlist
async function showTierlist(type) {
    currentTierlistType = type;

    // Update buttons
    const activeButton = document.querySelector(`.tierlist-toggle .toggle-btn[data-view="${type}"]`);
    document.querySelectorAll('.tierlist-toggle .toggle-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    if (activeButton) activeButton.classList.add('active');

    // Show/hide tierlists
    const views = {
        'general': document.getElementById('general-tierlist'),
        '1v1': document.getElementById('one-vs-one-tierlist'),
        'team-game': document.getElementById('team-game-tierlist'),
        'personal': document.getElementById('personal-tierlist'),
        'profile': document.getElementById('civ-tierlist-profile')
    };
    Object.entries(views).forEach(([view, el]) => {
        if (el) el.style.display = view === type ? 'block' : 'none';
    });

    // Save/Reset/Export/Import only apply to editable tierlists, not the read-only profile
    const actions = document.querySelector('.tierlist-actions');
    if (actions) actions.style.display = type === 'profile' ? 'none' : '';

    if (type === 'team-game') {
        populateTeamGameControls();
        await ensureTierlistLoaded(currentSlug());
        populateTierlist();
    } else if (type === '1v1') {
        populateOneVsOneControls();
        await ensureTierlistLoaded(currentSlug());
        populateTierlist();
    } else if (type === 'profile') {
        populateProfileCivSelect();
        await loadProfileData();
        renderCivTierlistProfile();
    } else {
        populateTierlist();
    }
}


// Populate the size/role dropdowns of the team-game view (custom dropdowns)
function populateTeamGameControls() {
    const sizeOptions = document.getElementById('team-game-size-options');
    const roleOptions = document.getElementById('team-game-role-options');
    if (!sizeOptions || !roleOptions) return;

    sizeOptions.innerHTML = TEAM_GAME_SIZES.map(size =>
        `<div class="dropdown-option${size === teamGameSize ? ' selected' : ''}" data-value="${size}" onclick="selectTeamGameSize('${size}', '${size}')">${size}</div>`).join('');
    roleOptions.innerHTML = TEAM_GAME_ROLES.map(role =>
        `<div class="dropdown-option${role.id === teamGameRole ? ' selected' : ''}" data-value="${role.id}" onclick="selectTeamGameRole('${role.id}', '${role.label}')">${role.label}</div>`).join('');

    const sizeText = document.getElementById('team-game-size-text');
    const roleText = document.getElementById('team-game-role-text');
    if (sizeText) sizeText.textContent = teamGameSize;
    if (roleText) {
        const role = TEAM_GAME_ROLES.find(r => r.id === teamGameRole);
        roleText.textContent = role ? role.label : teamGameRole;
    }
    const sizeHidden = document.getElementById('team-game-size');
    const roleHidden = document.getElementById('team-game-role');
    if (sizeHidden) sizeHidden.value = teamGameSize;
    if (roleHidden) roleHidden.value = teamGameRole;
}

async function selectTeamGameSize(value, label) {
    const hidden = document.getElementById('team-game-size');
    const text = document.getElementById('team-game-size-text');
    if (hidden) hidden.value = value;
    if (text) text.textContent = label;
    if (typeof closeCustomDropdown === 'function') closeCustomDropdown('team-game-size');
    if (typeof updateDropdownSelectionVisual === 'function') updateDropdownSelectionVisual('team-game-size', value);
    await onTeamGameSettingChange();
}

async function selectTeamGameRole(value, label) {
    const hidden = document.getElementById('team-game-role');
    const text = document.getElementById('team-game-role-text');
    if (hidden) hidden.value = value;
    if (text) text.textContent = label;
    if (typeof closeCustomDropdown === 'function') closeCustomDropdown('team-game-role');
    if (typeof updateDropdownSelectionVisual === 'function') updateDropdownSelectionVisual('team-game-role', value);
    await onTeamGameSettingChange();
}

// Called when the size/role dropdowns change
async function onTeamGameSettingChange() {
    const sizeSelect = document.getElementById('team-game-size');
    const roleSelect = document.getElementById('team-game-role');
    if (!sizeSelect || !roleSelect) return;

    teamGameSize = sizeSelect.value;
    teamGameRole = roleSelect.value;

    await ensureTierlistLoaded(currentSlug());
    renderTierlistView(currentSlug());
}

// Populate all tierlists on startup
function populateAllTierlists() {
    populateTierlist();
}

// Populate specific tierlist display
function populateSpecificTierlist() {
    populateTierlist();
}

// Populate tierlist display (for current view/slug)
function populateTierlist() {
    const slug = currentSlug();
    renderTierlistView(slug);
}

// Which host element renders a slug: general/personal have their own,
// 1v1 (and its map-type subtypes) share one host, team-game slugs share one
function hostIdForSlug(slug) {
    if (slug === 'general') return 'tierlist-host-general';
    if (slug === 'personal') return 'tierlist-host-personal';
    if (slug === '1v1' || slug.startsWith('1v1-')) return 'tierlist-host-1v1';
    return 'tierlist-host-team-game';
}

// Render the tierlist of a slug into its static host element
function renderTierlistView(slug) {
    const hostId = hostIdForSlug(slug);
    const host = document.getElementById(hostId);
    if (!host) return;

    host.innerHTML = '';

    const data = tierlistData[slug] || {};
    const order = getTierOrder(slug);

    const container = document.createElement('div');
    container.className = 'tierlist-container';

    order.forEach(tierId => {
        container.appendChild(createTierRow(slug, tierId));
    });
    container.appendChild(createAddTierRow(slug));

    host.appendChild(container);

    // Unassigned civs section
    const assignedCivs = new Set();
    order.forEach(tier => {
        (data[tier] || []).forEach(civId => assignedCivs.add(civId));
    });

    const unassigned = document.createElement('div');
    unassigned.className = 'unassigned-civs';
    const heading = document.createElement('h3');
    heading.textContent = 'Unassigned Civilizations';
    unassigned.appendChild(heading);
    const unassignedCivs = document.createElement('div');
    unassignedCivs.className = 'tier-civs';
    unassignedCivs.dataset.slug = slug;
    unassignedCivs.dataset.tier = '';
    civilizations.forEach(civ => {
        if (!assignedCivs.has(civ.id)) {
            unassignedCivs.appendChild(createCivChip(civ));
        }
    });
    unassigned.appendChild(unassignedCivs);
    host.appendChild(unassigned);
}

function domPrefix(slug) {
    return slug.replace(/[^a-z0-9-]/gi, '-') + '-';
}

function createTierRow(slug, tierId) {
    const row = document.createElement('div');
    row.className = 'tier-row';
    row.dataset.tier = tierId;

    // Tier label
    const label = document.createElement('div');
    const style = getTierStyle(slug, tierId);
    if (DEFAULT_TIERS.includes(tierId)) {
        label.className = `tier-label tier-${tierId.toLowerCase()}`;
    } else {
        label.className = 'tier-label tier-custom';
        label.style.background = style.background;
        label.style.color = style.color;
    }
    label.textContent = tierId;
    row.appendChild(label);

    // Civ container
    const civs = document.createElement('div');
    civs.className = 'tier-civs';
    civs.id = `${domPrefix(slug)}tier-${tierId.toLowerCase()}`;
    civs.dataset.slug = slug;
    civs.dataset.tier = tierId;
    // Subtle tint of the tier color so the drop zone identifies its tier
    civs.style.backgroundColor = hexToRgba(style.background, 0.16);

    const data = tierlistData[slug];
    (data[tierId] || []).forEach(civId => {
        const civData = civilizations.find(c => c.id === civId);
        if (civData) {
            civs.appendChild(createCivChip(civData));
        }
    });
    row.appendChild(civs);

    // Delete button for custom tiers
    if (!DEFAULT_TIERS.includes(tierId)) {
        const del = document.createElement('button');
        del.className = 'tier-delete-btn';
        del.textContent = '×';
        del.title = `Remove tier "${tierId}"`;
        del.onclick = () => deleteCustomTier(slug, tierId);
        row.appendChild(del);
    }

    return row;
}

// Add-tier control below the last tier row
function createAddTierRow(slug) {
    const row = document.createElement('div');
    row.className = 'add-tier-row';
    const btn = document.createElement('button');
    btn.className = 'btn-secondary add-tier-btn';
    btn.textContent = '+ Add Tier';
    btn.onclick = () => addCustomTier(slug);
    row.appendChild(btn);
    return row;
}

async function addCustomTier(slug) {
    const name = prompt('Name of the new tier (e.g. S+, Fun):');
    if (!name) return;

    const tierId = name.trim().slice(0, 3);
    if (!tierId) return;
    if (tierOrder[slug].some(t => t.toLowerCase() === tierId.toLowerCase())) {
        alert(`Tier "${tierId}" already exists.`);
        return;
    }

    // New tiers are appended after S-D
    tierOrder[slug] = [...tierOrder[slug], tierId];
    tierlistData[slug][tierId] = [];

    await autoSaveTierlist(slug);
    populateTierlist();
}

async function deleteCustomTier(slug, tierId) {
    if (!(await confirmAction(`Remove tier "${tierId}"? Its civilizations become unassigned.`))) return;

    tierOrder[slug] = tierOrder[slug].filter(t => t !== tierId);
    delete tierlistData[slug][tierId];

    await autoSaveTierlist(slug);
    populateTierlist();
}

function getTierStyle(slug, tierId) {
    if (!DEFAULT_TIERS.includes(tierId)) {
        const idx = tierOrder[slug].indexOf(tierId);
        return CUSTOM_TIER_PALETTE[Math.max(idx, 0) % CUSTOM_TIER_PALETTE.length];
    }
    return DEFAULT_TIER_STYLES[tierId] || { background: '#7d99b5', color: '#f4f0e6' };
}

// Hex color (#rgb / #rrggbb) -> rgba() string with the given alpha
function hexToRgba(hex, alpha) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Create civilization chip element (flag only, name as tooltip)
function createCivChip(civData) {
    const chip = document.createElement('div');
    chip.className = 'civ-chip';
    chip.dataset.civId = civData.id;
    chip.title = civData.name;
    chip.draggable = true;

    // Add flag image
    const flagPath = getCivFlag(civData.id);
    if (flagPath) {
        const flagImg = document.createElement('img');
        flagImg.src = flagPath;
        flagImg.className = 'civ-flag';
        flagImg.alt = civData.name;
        // IMPORTANT: Prevent image from being dragged separately
        flagImg.draggable = false;
        chip.appendChild(flagImg);
    }

    // Add civ name
    const nameSpan = document.createElement('span');
    nameSpan.className = 'civ-name';
    nameSpan.textContent = civData.name;
    chip.appendChild(nameSpan);

    return chip;
}

// Enable drag and drop for tierlist
// Uses flag to prevent duplicate event listeners (memory leak fix)
function enableTierDragDrop() {
    // Prevent duplicate event listeners
    if (tierDragDropEnabled) {
        return;
    }
    tierDragDropEnabled = true;

    // Add event listeners to civ chips
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('drop', handleDrop);
    document.addEventListener('dragend', handleDragEnd);
}

// Disable drag and drop for tierlist (cleanup function)
function disableTierDragDrop() {
    if (!tierDragDropEnabled) {
        return;
    }
    tierDragDropEnabled = false;

    document.removeEventListener('dragstart', handleDragStart);
    document.removeEventListener('dragover', handleDragOver);
    document.removeEventListener('drop', handleDrop);
    document.removeEventListener('dragend', handleDragEnd);
}

// Handle drag start
function handleDragStart(e) {
    if (!e.target.classList.contains('civ-chip')) return;

    draggedCiv = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', e.target.innerHTML);
}

// Handle drag over
let draggedOverContainer = null;
function handleDragOver(e) {
    if (!draggedCiv) return false;

    if (e.preventDefault) {
        e.preventDefault();
    }

    e.dataTransfer.dropEffect = 'move';

    // Highlight drop zones via class (theme-aware styling)
    const tierContainer = e.target.closest('.tier-civs');
    if (tierContainer) {
        if (draggedOverContainer && draggedOverContainer !== tierContainer) {
            draggedOverContainer.classList.remove('drop-hover');
        }
        draggedOverContainer = tierContainer;
        tierContainer.classList.add('drop-hover');
    }

    return false;
}

// Handle drop
function handleDrop(e) {
    // IMPORTANT: preventDefault is required for drop to work
    if (e.preventDefault) {
        e.preventDefault();
    }
    if (e.stopPropagation) {
        e.stopPropagation();
    }

    const tierContainer = e.target.closest('.tier-civs');

    if (!tierContainer || !draggedCiv) {
        console.log('handleDrop - No tierContainer or draggedCiv, returning');
        return false;
    }

    // Remove highlight
    tierContainer.classList.remove('drop-hover');

    // Get tier info
    const tierRow = tierContainer.closest('.tier-row');
    const slug = tierContainer.dataset.slug || 'general';
    const tier = tierRow ? tierRow.dataset.tier : null;
    const civId = draggedCiv.dataset.civId;

    // Dropped on a chip? Insert before/after it so positions within a tier
    // can be reordered by drag & drop (left half = before, right half = after)
    let beforeCivId = null;
    const chip = e.target.closest('.civ-chip');
    if (chip && chip !== draggedCiv && chip.parentNode === tierContainer) {
        const rect = chip.getBoundingClientRect();
        if (e.clientX <= rect.left + rect.width / 2) {
            beforeCivId = chip.dataset.civId;
        } else {
            const next = chip.nextElementSibling;
            beforeCivId = (next && next.classList.contains('civ-chip')) ? next.dataset.civId : null;
        }
    }

    // Update data structure
    updateTierlistData(civId, tier, slug, beforeCivId);

    // Move the element to the computed position
    const refChip = beforeCivId
        ? tierContainer.querySelector(`.civ-chip[data-civ-id="${beforeCivId}"]`)
        : null;
    tierContainer.insertBefore(draggedCiv, refChip);

    return false;
}

// Handle drag end
// Performance optimization: Use cached tier containers when available
function handleDragEnd(e) {
    // Remove dragging class - only need to remove from the dragged element
    if (draggedCiv) {
        draggedCiv.classList.remove('dragging');
    }

    // Reset highlights on tier containers
    if (draggedOverContainer) {
        draggedOverContainer.classList.remove('drop-hover');
        draggedOverContainer = null;
    }

    document.querySelectorAll('.tierlist-view .tier-civs.drop-hover').forEach(container => {
        container.classList.remove('drop-hover');
    });

    draggedCiv = null;
}

// Update tierlist data
function updateTierlistData(civId, newTier, slug, beforeCivId = null) {
    const target = slug || currentSlug();
    const currentData = tierlistData[target];
    if (!currentData) return;

    // Remove from all tiers
    Object.keys(currentData).forEach(tier => {
        const index = currentData[tier].indexOf(civId);
        if (index > -1) {
            currentData[tier].splice(index, 1);
        }
    });

    // Add to new tier at the requested position (append when no reference)
    if (newTier && currentData[newTier]) {
        const arr = currentData[newTier];
        const idx = beforeCivId ? arr.indexOf(beforeCivId) : -1;
        if (idx > -1) arr.splice(idx, 0, civId);
        else arr.push(civId);
    }

    // Auto-save
    autoSaveTierlist(target);
}

// Build the JSON payload of a tierlist
function serializeTierlist(slug) {
    return {
        type: slug,
        tierOrder: tierOrder[slug],
        tiers: tierlistData[slug],
        lastUpdated: new Date().toISOString()
    };
}

// Auto-save tierlist to file
// TAURI: File system always available via tauri-adapter.js
async function autoSaveTierlist(slug) {
    const target = slug || currentSlug();
    const data = serializeTierlist(target);
    const jsonContent = JSON.stringify(data, null, 2);

    try {
        await writeFileSystemFile('tierlist', tierFileName(target), jsonContent);
        console.log(`Auto-saved ${tierFileName(target)}`);
    } catch (error) {
        console.error('Auto-save failed:', error);
    }
}

// Save tierlist
// TAURI: File system always available via tauri-adapter.js
async function saveTierlist() {
    const target = currentSlug();
    const data = serializeTierlist(target);
    const jsonContent = JSON.stringify(data, null, 2);
    const fileName = tierFileName(target);

    try {
        await writeFileSystemFile('tierlist', fileName, jsonContent);
        alert(`Tierlist saved as ${fileName}!`);
    } catch (error) {
        console.error('Save failed:', error);
        alert('Error saving tierlist: ' + error.message);
    }
}

// Reset tierlist
async function resetTierlist() {
    if (!(await confirmAction('Are you sure you want to reset the current tierlist? This clears all tiers of the current view.'))) return;

    const slug = currentSlug();
    tierlistData[slug] = {};
    getTierOrder(slug).forEach(tier => { tierlistData[slug][tier] = []; });

    // Clear localStorage
    localStorage.removeItem(storageKey(slug));

    // Repopulate
    populateTierlist();
}

// Export tierlist
function exportTierlist() {
    const slug = currentSlug();
    const jsonContent = JSON.stringify(serializeTierlist(slug), null, 2);
    const blob = new Blob([jsonContent], {type: 'application/json'});
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = tierFileName(slug);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// Import tierlist
function importTierlist() {
    document.getElementById('tierlistFileInput').click();
}

// Handle tierlist file select
function handleTierlistFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            const tiers = data.tiers || data;

            if (tiers && typeof tiers === 'object' && tiers.S !== undefined) {
                let target = data.type;

                // Legacy team-game files have no game size - import as 2v2 default
                if (target === 'team-game') target = '2v2';

                if (tierlistData[target] === undefined) {
                    alert(`Unknown tierlist type in file: ${target}`);
                } else {
                    tierlistData[target] = tiers;
                    tierOrder[target] = Array.isArray(data.tierOrder)
                        ? data.tierOrder.filter(t => tiers[t] !== undefined)
                        : [...DEFAULT_TIERS];

                    localStorage.setItem(storageKey(target), JSON.stringify(tiers));

                    if (target === currentSlug()) {
                        populateTierlist();
                    }
                    autoSaveTierlist(target);
                    alert('Tierlist imported successfully!');
                }
            } else {
                alert('Invalid tierlist file format');
            }
        } catch (err) {
            alert('Error importing tierlist: Invalid JSON format');
        }
    };
    reader.readAsText(file);

    // Clear the input so the same file can be selected again
    event.target.value = '';
}

// ============================================================================
// 1VS1 TIERLIST (civ tiers per map-type subtype, like team game per size/role)
// ============================================================================

const ONE_VS_ONE_MAP_TYPES = [
    { id: '', label: 'General (all maps)' },
    { id: 'land-open', label: 'Land Open Maps' },
    { id: 'land-narrow', label: 'Land Narrow Maps' },
    { id: 'hybrid', label: 'Hybrid Maps' },
    { id: 'water', label: 'Water Maps' }
];

// Playstyle types offered in the 1v1 filter (Custom covers user-defined types)
const PLAYSTYLE_TYPES = [
    'Rush', 'Dark Age Aggression', 'Boom', 'Fast Castle',
    'Fast Imperial', 'Timing Attack', 'Cheese', 'Custom'
];

// Filesystem-safe slug part for a free-text type
function slugifyType(type) {
    return String(type).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// Compose the 1v1 slug from the active filters:
// '1v1' | '1v1-m-<mapType>' | '1v1-t-<type>' | '1v1-map-<mapId>' | combinations
function oneVsOneSlug() {
    const parts = ['1v1'];
    if (oneVsOneMapId) parts.push('map-' + oneVsOneMapId);
    else if (oneVsOneMapType) parts.push('m-' + oneVsOneMapType);
    if (oneVsOneType) parts.push('t-' + slugifyType(oneVsOneType));
    return parts.join('-');
}

// All maps selectable in the 1v1 map filter
function getOv1Maps() {
    if (window.quickMatchMaps && window.quickMatchMaps.length) return window.quickMatchMaps;
    if (typeof getVisibleMaps === 'function') return getVisibleMaps();
    return [];
}

// Populate all filter controls of the 1v1 view
function populateOneVsOneControls() {
    populateOv1MapTypeOptions();
    populateOv1TypeOptions();
    renderOv1MapOptions();
}

// Map Type dropdown of the 1v1 view (custom dropdown)
function populateOv1MapTypeOptions() {
    const container = document.getElementById('ov1-map-type-options');
    if (!container) return;
    container.innerHTML = ONE_VS_ONE_MAP_TYPES.map(t =>
        `<div class="dropdown-option${t.id === oneVsOneMapType ? ' selected' : ''}" data-value="${t.id}" onclick="selectOv1MapType('${t.id}', '${t.label}')">${t.label}</div>`).join('');
    const text = document.getElementById('ov1-map-type-text');
    if (text) {
        const cur = ONE_VS_ONE_MAP_TYPES.find(t => t.id === oneVsOneMapType);
        text.textContent = cur ? cur.label : 'General (all maps)';
    }
    const hidden = document.getElementById('ov1-map-type');
    if (hidden) hidden.value = oneVsOneMapType;
}

async function selectOv1MapType(value, label) {
    const hidden = document.getElementById('ov1-map-type');
    const text = document.getElementById('ov1-map-type-text');
    if (hidden) hidden.value = value;
    if (text) text.textContent = label;
    if (typeof closeCustomDropdown === 'function') closeCustomDropdown('ov1-map-type');
    if (typeof updateDropdownSelectionVisual === 'function') updateDropdownSelectionVisual('ov1-map-type', value);
    oneVsOneMapType = value;
    renderOv1MapOptions();
    await ensureTierlistLoaded(currentSlug());
    renderTierlistView(currentSlug());
}

// Playstyle Type dropdown: fixed types + custom types found in build orders
function populateOv1TypeOptions() {
    const container = document.getElementById('ov1-type-options');
    if (!container) return;
    const found = new Set(PLAYSTYLE_TYPES);
    Object.values(window.buildOrderDatabase || {}).forEach(orders => {
        Object.values(orders || {}).forEach(bo => (bo.types || []).forEach(t => found.add(t)));
    });
    const all = [...found];
    const esc = s => String(s).replace(/'/g, "\\'");
    container.innerHTML =
        `<div class="dropdown-option${oneVsOneType === '' ? ' selected' : ''}" onclick="selectOv1Type('', 'All Types')">All Types</div>` +
        all.map(t => `<div class="dropdown-option${oneVsOneType === t ? ' selected' : ''}" onclick="selectOv1Type('${esc(t)}', '${esc(t)}')">${t}</div>`).join('');
}

async function selectOv1Type(value, label) {
    const hidden = document.getElementById('ov1-type');
    const text = document.getElementById('ov1-type-text');
    if (hidden) hidden.value = value;
    if (text) text.textContent = label;
    if (typeof closeCustomDropdown === 'function') closeCustomDropdown('ov1-type');
    if (typeof updateDropdownSelectionVisual === 'function') updateDropdownSelectionVisual('ov1-type', value);
    oneVsOneType = value;
    await ensureTierlistLoaded(currentSlug());
    renderTierlistView(currentSlug());
}

// Called when the map-type subtype changes (reads the hidden input)
async function onOneVsOneSubtypeChange() {
    const hidden = document.getElementById('ov1-map-type');
    const value = hidden ? hidden.value : '';
    const cur = ONE_VS_ONE_MAP_TYPES.find(t => t.id === value);
    await selectOv1MapType(value, cur ? cur.label : 'General (all maps)');
}

// Map dropdown with search: only maps matching the search text (and map type) are listed
function toggleOv1MapDropdown() {
    const dropdown = document.getElementById('ov1-map-dropdown');
    const options = document.getElementById('ov1-map-options');
    const selected = dropdown && dropdown.querySelector('.dropdown-selected');
    document.querySelectorAll('.dropdown-options.active').forEach(opt => {
        if (opt !== options) {
            opt.classList.remove('active');
            opt.parentElement.querySelector('.dropdown-selected')?.classList.remove('active');
        }
    });
    const willOpen = options && !options.classList.contains('active');
    if (options) options.classList.toggle('active');
    if (selected) selected.classList.toggle('active');
    if (willOpen) renderOv1MapOptions();
}

// Maps for the 1v1 map filter: narrowed by map type, then by the search text.
// Search matches names STARTING with the query first, then names containing it.
function getOv1FilteredMaps() {
    const searchEl = document.getElementById('ov1-map-search');
    const query = (searchEl ? searchEl.value : '').trim().toLowerCase();
    let maps = getOv1Maps().filter(m => m && m.name);
    if (oneVsOneMapType) maps = maps.filter(m => m.type === oneVsOneMapType);
    const byName = (a, b) => a.name.localeCompare(b.name);
    if (query) {
        // "starts with" matches first (each group sorted), then "contains" matches
        const starts = maps.filter(m => m.name.toLowerCase().startsWith(query)).sort(byName);
        const contains = maps.filter(m => !m.name.toLowerCase().startsWith(query) && m.name.toLowerCase().includes(query)).sort(byName);
        return starts.concat(contains);
    }
    return maps.sort(byName);
}

function renderOv1MapOptions() {
    const options = document.getElementById('ov1-map-options');
    if (!options) return;
    const searchEl = document.getElementById('ov1-map-search');
    const query = (searchEl ? searchEl.value : '').trim().toLowerCase();
    const current = oneVsOneMapId;
    const maps = getOv1FilteredMaps();

    const esc = s => String(s).replace(/'/g, "\\'");
    const typeLabelOf = m => (m.type || '').replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase());

    let html =
        `<div class="dropdown-option${current === '' ? ' selected' : ''}" onclick="selectOv1Map('', 'All Maps')">All Maps</div>`;

    // Autocomplete suggestion: the best match is offered directly on top
    if (query && maps.length > 0) {
        const best = maps[0];
        html += `<div class="dropdown-option autocomplete-suggestion" onclick="selectOv1Map('${best.id}', '${esc(best.name)}')">Autocomplete: ${best.name} (${typeLabelOf(best)}) &mdash; Enter</div>`;
    }

    html += maps.map(m =>
        `<div class="dropdown-option${current === m.id ? ' selected' : ''}" onclick="selectOv1Map('${m.id}', '${esc(m.name)}')">${m.name} (${typeLabelOf(m)})</div>`
    ).join('');

    if (maps.length === 0) html += '<div class="dropdown-option disabled">No maps match the search</div>';
    options.innerHTML = html;
}

// Open the map dropdown (used when typing in the search field)
function openOv1MapDropdown() {
    const options = document.getElementById('ov1-map-options');
    const selected = document.querySelector('#ov1-map-dropdown .dropdown-selected');
    if (options) options.classList.add('active');
    if (selected) selected.classList.add('active');
}

// Typing in the map search: re-filter AND open the dropdown (autocomplete feel)
function onOv1MapSearchInput() {
    renderOv1MapOptions();
    openOv1MapDropdown();
}

// Enter in the map search selects the best (first) match
function onOv1MapSearchKeydown(event) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const maps = getOv1FilteredMaps();
    if (maps.length > 0) selectOv1Map(maps[0].id, maps[0].name);
}

async function selectOv1Map(mapId, label) {
    const hidden = document.getElementById('ov1-map');
    const text = document.getElementById('ov1-map-text');
    if (hidden) hidden.value = mapId;
    if (text) text.textContent = label;
    const options = document.getElementById('ov1-map-options');
    const selected = document.querySelector('#ov1-map-dropdown .dropdown-selected');
    if (options) options.classList.remove('active');
    if (selected) selected.classList.remove('active');
    if (typeof updateDropdownSelectionVisual === 'function') updateDropdownSelectionVisual('ov1-map', mapId);
    oneVsOneMapId = mapId;
    await ensureTierlistLoaded(currentSlug());
    renderTierlistView(currentSlug());
}

// ============================================================================
// CIV TIERLIST PROFILE (tier of one civ across all tierlist types & subtypes)
// ============================================================================

// All slugs with a human-readable label, in display order
function profileSlugEntries() {
    const entries = [{ label: 'General Tierlist', slug: 'general' }];
    entries.push({ label: '1vs1 Tierlist — General (all maps)', slug: '1v1' });
    ONE_VS_ONE_MAP_TYPES.slice(1).forEach(t => entries.push({ label: `1vs1 Tierlist — ${t.label}`, slug: `1v1-m-${t.id}` }));
    PLAYSTYLE_TYPES.forEach(t => entries.push({ label: `1vs1 Tierlist — Playstyle: ${t}`, slug: `1v1-t-${slugifyType(t)}` }));
    TEAM_GAME_SIZES.forEach(size => {
        TEAM_GAME_ROLES.forEach(role => {
            entries.push({ label: `Team Game ${size} — ${role.label}`, slug: teamGameSlug(size, role.id) });
        });
    });
    entries.push({ label: 'My Civilization Tierlist (Personal)', slug: 'personal' });
    return entries;
}

function populateProfileCivSelect() {
    const container = document.getElementById('profile-civ-select-options');
    const hidden = document.getElementById('profile-civ-select');
    if (!container || !hidden) return;
    const current = hidden.value;
    const esc = s => String(s).replace(/'/g, "\\'");
    container.innerHTML = `<div class="dropdown-option${current === '' ? ' selected' : ''}" data-value="" onclick="selectProfileCiv('', 'Select civilization...')">Select civilization...</div>` +
        civilizations.map(cv =>
            `<div class="dropdown-option${cv.id === current ? ' selected' : ''}" data-value="${cv.id}" onclick="selectProfileCiv('${cv.id}', '${esc(cv.name)}')">${cv.name}</div>`).join('');
    const text = document.getElementById('profile-civ-select-text');
    if (text) {
        const civ = civilizations.find(cv => cv.id === current);
        text.textContent = civ ? civ.name : 'Select civilization...';
    }
}

async function selectProfileCiv(value, label) {
    const hidden = document.getElementById('profile-civ-select');
    const text = document.getElementById('profile-civ-select-text');
    if (hidden) hidden.value = value;
    if (text) text.textContent = label;
    if (typeof closeCustomDropdown === 'function') closeCustomDropdown('profile-civ-select');
    if (typeof updateDropdownSelectionVisual === 'function') updateDropdownSelectionVisual('profile-civ-select', value);
    await onProfileCivChange();
}

// Load every profile slug once (files are primary, localStorage fallback)
async function loadProfileData() {
    await Promise.all(profileSlugEntries().map(e => ensureTierlistLoaded(e.slug)));
}

// Tier letter of a civ in a slug, or null when unassigned
function tierOfCiv(slug, civId) {
    const data = tierlistData[slug] || {};
    for (const tier of getTierOrder(slug)) {
        if ((data[tier] || []).includes(civId)) return tier;
    }
    return null;
}

function renderCivTierlistProfile() {
    const host = document.getElementById('civ-tierlist-profile-content');
    if (!host) return;
    const civId = document.getElementById('profile-civ-select')?.value || '';
    if (!civId) {
        host.innerHTML = '<p class="no-maps">Select a civilization to see its tier assignments.</p>';
        return;
    }
    const civ = civilizations.find(cv => cv.id === civId);
    const flagPath = typeof getCivFlag === 'function' ? getCivFlag(civId) : null;
    const flagHtml = flagPath ? `<img src="${flagPath}" class="civ-profile-flag" alt="${civ ? civ.name : civId}">` : '';
    const rows = profileSlugEntries().map(e => {
        const tier = tierOfCiv(e.slug, civId);
        let badge;
        if (!tier) {
            badge = '<span class="tier-badge tier-unassigned" title="unassigned">—</span>';
        } else if (DEFAULT_TIERS.includes(tier)) {
            badge = `<span class="tier-badge tier-${tier.toLowerCase()}">${tier}</span>`;
        } else {
            const style = getTierStyle(e.slug, tier);
            badge = `<span class="tier-badge" style="background:${style.background};color:${style.color}">${tier}</span>`;
        }
        return `<div class="civ-profile-row"><span class="civ-profile-label">${e.label}</span>${badge}</div>`;
    }).join('');
    host.innerHTML = `
        <div class="civ-profile-head">${flagHtml}<h3>${civ ? civ.name : civId}</h3></div>
        <div class="civ-profile-rows">${rows}</div>`;
}

async function onProfileCivChange() {
    await loadProfileData();
    renderCivTierlistProfile();
}

// Export functions to global scope
window.showTierlist = showTierlist;
window.onOneVsOneSubtypeChange = onOneVsOneSubtypeChange;
window.selectOv1Type = selectOv1Type;
window.selectOv1Map = selectOv1Map;
window.toggleOv1MapDropdown = toggleOv1MapDropdown;
window.renderOv1MapOptions = renderOv1MapOptions;
window.getOv1FilteredMaps = getOv1FilteredMaps;
window.onOv1MapSearchInput = onOv1MapSearchInput;
window.onOv1MapSearchKeydown = onOv1MapSearchKeydown;
window.openOv1MapDropdown = openOv1MapDropdown;
window.onProfileCivChange = onProfileCivChange;
window.selectProfileCiv = selectProfileCiv;
window.populateProfileCivSelect = populateProfileCivSelect;
window.selectOv1MapType = selectOv1MapType;
window.populateOv1MapTypeOptions = populateOv1MapTypeOptions;
window.selectTeamGameSize = selectTeamGameSize;
window.selectTeamGameRole = selectTeamGameRole;
window.populateTeamGameControls = populateTeamGameControls;
window.saveTierlist = saveTierlist;
window.resetTierlist = resetTierlist;
window.exportTierlist = exportTierlist;
window.importTierlist = importTierlist;
window.handleTierlistFileSelect = handleTierlistFileSelect;
window.onTeamGameSettingChange = onTeamGameSettingChange;
