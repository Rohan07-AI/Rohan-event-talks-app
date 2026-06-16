/**
 * BigQuery Release Notes Social Hub
 * Client-side Controller
 */

// Application State
let appState = {
    updates: [],            // Complete array of parsed updates from API
    filteredUpdates: [],    // Currently filtered and sorted list
    selectedUpdate: null,   // The update currently active in compiler
    filters: {
        searchQuery: '',
        category: 'All',
        sortBy: 'newest'
    }
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const lastUpdatedTime = document.getElementById('last-updated-time');
const searchInput = document.getElementById('search-input');
const categoryPillsContainer = document.getElementById('category-pills');
const notesTimeline = document.getElementById('notes-timeline');
const sortSelect = document.getElementById('sort-select');
const feedResultsCount = document.getElementById('feed-results-count');
const statTotal = document.getElementById('stat-total');
const statLatestDate = document.getElementById('stat-latest-date');

// Tweet Compiler DOM Elements
const tweetPreSelect = document.getElementById('tweet-pre-select');
const tweetCompilerInterface = document.getElementById('tweet-compiler-interface');
const compilerCategory = document.getElementById('compiler-category');
const compilerDate = document.getElementById('compiler-date');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const copyTweetBtn = document.getElementById('copy-tweet-btn');
const publishTweetBtn = document.getElementById('publish-tweet-btn');
const hashtagBtns = document.querySelectorAll('.hashtag-btn');

// Initial Load
document.addEventListener('DOMContentLoaded', () => {
    initEventListeners();
    fetchNotes(false);
});

/**
 * Initialize Event Listeners
 */
function initEventListeners() {
    // Refresh Button
    refreshBtn.addEventListener('click', () => {
        fetchNotes(true);
    });

    // Search Input (Debounced)
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            appState.filters.searchQuery = e.target.value.trim();
            applyFiltersAndRender();
        }, 250);
    });

    // Sort Selector
    sortSelect.addEventListener('change', (e) => {
        appState.filters.sortBy = e.target.value;
        applyFiltersAndRender();
    });

    // Tweet Input Counter
    tweetTextarea.addEventListener('input', updateCharCount);

    // Copy Tweet Action
    copyTweetBtn.addEventListener('click', copyTweetToClipboard);

    // Publish Tweet Action
    publishTweetBtn.addEventListener('click', publishTweet);

    // Hashtag Helpers
    hashtagBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = btn.dataset.tag;
            toggleHashtag(tag);
        });
    });
}

/**
 * Fetch release notes from backend API
 */
async function fetchNotes(isRefresh = false) {
    // Set UI Loading state
    refreshBtn.disabled = true;
    refreshIcon.classList.add('spinning');
    if (isRefresh) {
        refreshBtn.querySelector('.btn-text').textContent = 'Refreshing...';
    }
    
    // Show skeletal loader in feed if doing full load or refresh
    renderSkeletons();
    
    try {
        const url = `/api/notes${isRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        
        if (data.success) {
            appState.updates = data.updates;
            lastUpdatedTime.textContent = `Synced: ${data.last_updated.split(' ')[1]}`;
            
            // Build dynamic UI components
            buildCategoryPills();
            applyFiltersAndRender();
            
            // Highlight first card by default if user hasn't selected anything yet
            if (appState.updates.length > 0 && !appState.selectedUpdate) {
                // Wait for render to finish then select first card
                setTimeout(() => {
                    const firstCard = notesTimeline.querySelector('.note-card');
                    if (firstCard) {
                        firstCard.click();
                    }
                }, 100);
            }
        } else {
            showErrorState(data.error || 'Failed to fetch release notes.');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        showErrorState('Failed to connect to the server. Please check your backend connection.');
    } finally {
        // Reset UI loading state
        refreshBtn.disabled = false;
        refreshIcon.classList.remove('spinning');
        refreshBtn.querySelector('.btn-text').textContent = 'Refresh Feed';
    }
}

/**
 * Render Skeleton Card Placeholders
 */
function renderSkeletons() {
    notesTimeline.innerHTML = `
        <div class="skeleton-card">
            <div class="skeleton-header">
                <div class="skeleton-badge"></div>
                <div class="skeleton-date"></div>
            </div>
            <div class="skeleton-line short"></div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line medium"></div>
        </div>
        <div class="skeleton-card">
            <div class="skeleton-header">
                <div class="skeleton-badge"></div>
                <div class="skeleton-date"></div>
            </div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line short"></div>
            <div class="skeleton-line"></div>
        </div>
    `;
    
    categoryPillsContainer.innerHTML = `
        <div class="skeleton-pill"></div>
        <div class="skeleton-pill"></div>
        <div class="skeleton-pill"></div>
    `;
}

/**
 * Show Error Alert in Timeline
 */
function showErrorState(message) {
    notesTimeline.innerHTML = `
        <div class="timeline-empty-state" style="border-color: var(--cat-deprecated-border); background-color: var(--cat-deprecated-bg);">
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--cat-deprecated)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 48px; height: 48px; margin-bottom: 16px;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <p style="font-weight: 600; color: var(--color-text-primary); margin-bottom: 8px;">Network Fetch Failed</p>
            <p style="font-size: 0.875rem; color: var(--color-text-secondary); max-width: 400px; margin: 0 auto 16px auto;">${message}</p>
            <button class="btn btn-secondary" onclick="fetchNotes(true)">Try Again</button>
        </div>
    `;
    statTotal.textContent = 'Error';
    statLatestDate.textContent = 'Error';
    feedResultsCount.textContent = 'Failed to load updates';
}

/**
 * Dynamically construct Category Pills and counts
 */
function buildCategoryPills() {
    // Calculate category frequencies from all updates
    const counts = { 'All': appState.updates.length };
    appState.updates.forEach(u => {
        const cat = u.category || 'General';
        counts[cat] = (counts[cat] || 0) + 1;
    });

    categoryPillsContainer.innerHTML = '';
    
    // Sort categories: 'All' first, then rest alphabetically
    const sortedCats = Object.keys(counts).sort((a, b) => {
        if (a === 'All') return -1;
        if (b === 'All') return 1;
        return a.localeCompare(b);
    });

    sortedCats.forEach(cat => {
        const pill = document.createElement('button');
        pill.className = `category-pill ${appState.filters.category === cat ? 'active' : ''}`;
        pill.innerHTML = `
            <span>${cat}</span>
            <span class="pill-count">${counts[cat]}</span>
        `;
        pill.addEventListener('click', () => {
            // Update active styling
            document.querySelectorAll('.category-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            
            appState.filters.category = cat;
            applyFiltersAndRender();
        });
        categoryPillsContainer.appendChild(pill);
    });
}

/**
 * Filter, sort, and render cards
 */
function applyFiltersAndRender() {
    let filtered = [...appState.updates];
    
    // 1. Filter by Category
    if (appState.filters.category !== 'All') {
        filtered = filtered.filter(u => u.category === appState.filters.category);
    }
    
    // 2. Filter by Search Query
    if (appState.filters.searchQuery) {
        const q = appState.filters.searchQuery.toLowerCase();
        filtered = filtered.filter(u => 
            u.text.toLowerCase().includes(q) || 
            u.category.toLowerCase().includes(q) ||
            u.date.toLowerCase().includes(q)
        );
    }
    
    // 3. Sort updates
    filtered.sort((a, b) => {
        const dateA = new Date(a.date_iso || a.date);
        const dateB = new Date(b.date_iso || b.date);
        
        if (appState.filters.sortBy === 'newest') {
            return dateB - dateA;
        } else {
            return dateA - dateB;
        }
    });
    
    appState.filteredUpdates = filtered;
    
    // Update Stats & Results Bar
    statTotal.textContent = appState.updates.length;
    if (appState.updates.length > 0) {
        // Find newest date in dataset
        const dates = appState.updates.map(u => new Date(u.date_iso || u.date));
        const newestDate = new Date(Math.max(...dates));
        statLatestDate.textContent = newestDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } else {
        statLatestDate.textContent = '-';
    }
    
    feedResultsCount.textContent = `Showing ${filtered.length} updates`;
    
    // Render the updates in feed
    renderTimeline();
}

/**
 * Render Timeline note cards
 */
function renderTimeline() {
    notesTimeline.innerHTML = '';
    
    if (appState.filteredUpdates.length === 0) {
        notesTimeline.innerHTML = `
            <div class="timeline-empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
                <p style="font-weight: 600; color: var(--color-text-primary); margin-bottom: 8px;">No updates found</p>
                <p style="font-size: 0.875rem; color: var(--color-text-secondary);">Try clearing your search or choosing another category filter.</p>
            </div>
        `;
        return;
    }
    
    appState.filteredUpdates.forEach(update => {
        const card = document.createElement('article');
        card.id = `card-${update.id}`;
        
        // Determine active selected state
        const isSelected = appState.selectedUpdate && appState.selectedUpdate.id === update.id;
        card.className = `note-card ${isSelected ? 'selected' : ''}`;
        
        // Card content
        card.innerHTML = `
            <header class="note-header">
                <div class="note-meta-left">
                    <span class="category-badge" data-cat="${update.category}">${update.category}</span>
                    <time class="note-date" datetime="${update.date_iso}">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        ${update.date}
                    </time>
                </div>
                <div class="note-card-actions">
                    <button class="action-icon-btn x-share-btn" title="Draft tweet for this update" aria-label="Share update on X">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                    </button>
                    ${update.link ? `
                        <a href="${update.link}" target="_blank" rel="noopener noreferrer" class="action-icon-btn" title="View documentation source" aria-label="View source documentation">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <line x1="10" y1="14" x2="21" y2="3"></line>
                            </svg>
                        </a>
                    ` : ''}
                </div>
            </header>
            <div class="note-body">
                ${update.html}
            </div>
        `;
        
        // Event: Select card by clicking anywhere on it
        card.addEventListener('click', (e) => {
            // Prevent triggers when clicking external documentation links directly
            if (e.target.tagName.toLowerCase() === 'a' && e.target.getAttribute('target') === '_blank') {
                return;
            }
            selectNoteCard(update);
        });
        
        notesTimeline.appendChild(card);
    });
}

/**
 * Handle Note Card Selection
 */
function selectNoteCard(update) {
    appState.selectedUpdate = update;
    
    // Update active highlight classes on cards
    document.querySelectorAll('.note-card').forEach(card => card.classList.remove('selected'));
    const selectedCard = document.getElementById(`card-${update.id}`);
    if (selectedCard) {
        selectedCard.classList.add('selected');
        // Scroll card gently into view if needed (helpful on mobile)
        if (window.innerWidth < 850) {
            selectedCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    
    // Transition Tweet Workspace from Empty State to Active Editor
    tweetPreSelect.classList.add('hidden');
    tweetCompilerInterface.classList.remove('hidden');
    
    // Populate Workspace Details
    compilerCategory.textContent = update.category;
    compilerCategory.setAttribute('data-cat', update.category);
    compilerDate.textContent = update.date;
    
    // Reset hashtag button states (deactivate all pills)
    document.querySelectorAll('.hashtag-btn').forEach(btn => btn.classList.remove('active'));
    
    // Compile pre-filled Tweet body
    tweetTextarea.value = generateDefaultTweet(update);
    updateCharCount();
}

/**
 * Generate Default Tweet Text conforming to Twitter limitations
 */
function generateDefaultTweet(update) {
    const prefix = `BigQuery Note (${update.date}) [${update.category}]: `;
    const link = update.link ? `\n\nRelease detail: ${update.link}` : '';
    
    // Twitter counts any URL as exactly 23 characters.
    const urlLengthCount = update.link ? 23 + 2 : 0; // 23 for URL, 2 for double newline
    const prefixLength = prefix.length;
    
    // 280 characters limit - URL count - Ellipsis buffer
    const availableBodyLength = 280 - urlLengthCount - prefixLength - 4;
    
    let bodyText = update.text;
    if (bodyText.length > availableBodyLength) {
        bodyText = bodyText.substring(0, availableBodyLength).trim() + '...';
    }
    
    return `${prefix}${bodyText}${link}`;
}

/**
 * Calculate Twitter-compliant Character Count
 */
function getTwitterCharCount(text) {
    let tempText = text;
    
    // Match any URL in text
    // Regex for matching URL strings (standard web urls)
    const urlRegex = /https?:\/\/[^\s]+/g;
    
    // Replace all URLs with a placeholder of exactly 23 characters (as Twitter counts them)
    tempText = tempText.replace(urlRegex, '12345678901234567890123');
    
    return tempText.length;
}

/**
 * Update the character counter element state and colors
 */
function updateCharCount() {
    const text = tweetTextarea.value;
    const count = getTwitterCharCount(text);
    
    charCounter.textContent = `${count} / 280`;
    
    // Color states depending on limit proximity
    charCounter.className = 'char-count';
    if (count > 280) {
        charCounter.classList.add('danger');
    } else if (count > 250) {
        charCounter.classList.add('warning');
    }
    
    // De-highlight hashtag pills if they are deleted from text manually
    hashtagBtns.forEach(btn => {
        const tag = btn.dataset.tag;
        if (text.toLowerCase().includes(tag.toLowerCase())) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

/**
 * Toggle Hashtags inside Textarea (inserting before URL or at end)
 */
function toggleHashtag(tag) {
    let text = tweetTextarea.value;
    
    // Match tag with boundaries to avoid double matches
    const escapedTag = tag.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`\\s*${escapedTag}\\b`, 'gi');
    
    if (regex.test(text)) {
        // Tag exists: Remove it and clean up spacing
        text = text.replace(regex, '');
        text = text.replace(/\s+/g, ' ').replace(/\s*\n/g, '\n').trim();
    } else {
        // Tag doesn't exist: Append it
        // If there is a "Release detail: URL" line at the end, insert hashtag before it
        const detailMatch = text.match(/\n\nRelease detail:\s*https?:\/\/[^\s]+$/);
        
        if (detailMatch) {
            const detailStr = detailMatch[0];
            const baseText = text.substring(0, text.length - detailStr.length).trim();
            
            // Check if there are other hashtags to align beside, else append on newline
            const hasHashtags = /#[A-Za-z0-9_]+/g.test(baseText);
            if (hasHashtags) {
                text = `${baseText} ${tag}${detailStr}`;
            } else {
                text = `${baseText}\n\n${tag}${detailStr}`;
            }
        } else {
            // No URL at the bottom: Append to end
            text = `${text.trim()} ${tag}`;
        }
    }
    
    tweetTextarea.value = text;
    updateCharCount();
}

/**
 * Copy compiled tweet text to clipboard
 */
async function copyTweetToClipboard() {
    const text = tweetTextarea.value;
    try {
        await navigator.clipboard.writeText(text);
        
        // Temporary UI visual success feedback
        const oldText = copyTweetBtn.innerHTML;
        copyTweetBtn.innerHTML = `
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            <span style="color: #10b981;">Copied!</span>
        `;
        copyTweetBtn.disabled = true;
        
        setTimeout(() => {
            copyTweetBtn.innerHTML = oldText;
            copyTweetBtn.disabled = false;
        }, 1500);
    } catch (err) {
        console.error('Failed to copy text: ', err);
        alert('Could not copy text to clipboard. Please select it manually.');
    }
}

/**
 * Open X (Twitter) share dialog
 */
function publishTweet() {
    const text = tweetTextarea.value;
    const count = getTwitterCharCount(text);
    
    if (count > 280) {
        const confirmPublish = confirm(`Your tweet has ${count} characters, which exceeds X's limit of 280. Do you want to open X anyway?`);
        if (!confirmPublish) return;
    }
    
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
}
