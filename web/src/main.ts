import './styles.css';
import { icons } from './icons';
import { IOSKeyboard } from './keyboard';
import { initVideoStage } from './stage';
import {
  groupPhotosByDate,
  searchPhotos,
  type SearchContext,
  type SearchNotice,
} from './search/queryEngine';
import type { ChatMessage, PhotoAsset, PhotoManifest } from './types';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'm00a',
    sender: 'incoming',
    dateGroup: 'November 18',
    text: 'Found that cozy cafe near the park, their croissants are unreal',
    time: '14:18',
    tail: true,
  },
  {
    id: 'm00b',
    sender: 'outgoing',
    text: 'Save me a seat next time, I need an iced latte anyway',
    time: '14:21',
    tail: true,
    read: true,
  },
  {
    id: 'm0a',
    sender: 'incoming',
    dateGroup: 'November 20',
    text: 'Are we still going to the ice rink this weekend?',
    time: '18:42',
    tail: true,
  },
  {
    id: 'm0b',
    sender: 'outgoing',
    text: 'Yes! Already booked tickets for Saturday evening',
    time: '18:45',
    tail: true,
    read: true,
  },
  {
    id: 'm1',
    sender: 'incoming',
    dateGroup: 'November 26',
    text: 'Happy birthday!! Hope today is the best one yet',
    time: '10:12',
    tail: true,
  },
  {
    id: 'm2',
    sender: 'outgoing',
    text: 'Thank you so much Mariya! We just finished dinner and cut the cake',
    time: '21:34',
    tail: true,
    read: true,
  },
  {
    id: 'm3',
    sender: 'outgoing',
    dateGroup: 'Today',
    text: 'Still thinking about that tiramisu cake from last week',
    time: '22:58',
    tail: true,
    read: true,
  },
  {
    id: 'm4',
    sender: 'incoming',
    text: 'Haha same, it looked so good',
    time: '23:01',
    tail: false,
  },
  {
    id: 'm5',
    sender: 'incoming',
    text: 'Can you send me pics from your birthday?',
    time: '23:03',
    tail: true,
  },
];

interface AppState {
  messages: ChatMessage[];
  pickerOpen: boolean;
  searchOpen: boolean;
  keyboardOpen: boolean;
  query: string;
  selectedIds: string[];
  caption: string;
  mariyaTyping: boolean;
  indexingInProgress: boolean;
  limitedAccess: boolean;
  noBirthDateSet: boolean;
  contactBirthDateShared: boolean;
}

declare global {
  interface Window {
    __tgDemo?: {
      openPicker: () => void;
      closePicker: () => void;
      openSearch: () => void;
      closeSearch: () => void;
      setQuery: (q: string) => void;
      typeChar: (ch: string) => void;
      backspace: () => void;
      toggleSelect: (id: string) => void;
      sendSelected: () => void;
      setKeyboardOpen: (open: boolean) => void;
      setEdgeState: (patch: Partial<Pick<AppState, 'indexingInProgress' | 'limitedAccess' | 'noBirthDateSet' | 'contactBirthDateShared'>>) => void;
      reset: () => void;
    };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderAlbumBubble(msg: ChatMessage): string {
  const photos = msg.photos ?? [];
  const visible = photos.slice(0, 4);
  const countClass = `count-${Math.min(visible.length, 4)}`;
  const extraCount = photos.length - 4;

  const cells = visible
    .map((photo, idx) => {
      const overlay =
        idx === 3 && extraCount > 0
          ? `<div class="album-more-badge">+${extraCount}</div>`
          : '';
      return `
        <div class="album-cell">
          <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.alt)}" />
          ${overlay}
        </div>
      `;
    })
    .join('');

  const checks = msg.read ? `<span class="msg-checks">${icons.doubleCheck}</span>` : '';

  if (msg.caption) {
    return `
      <div class="msg-bubble is-album tone-lower has-tail">
        <div class="album-grid ${countClass}">${cells}</div>
        <div class="album-caption">
          <span class="msg-text">${escapeHtml(msg.caption)}</span>
          <span class="msg-meta">${escapeHtml(msg.time)}${checks}</span>
        </div>
        ${icons.bubbleTailOutgoing}
      </div>
    `;
  }

  return `
    <div class="msg-bubble is-album tone-lower has-tail">
      <div class="album-grid ${countClass}" style="position:relative">
        ${cells}
        <span class="album-meta-pill">${escapeHtml(msg.time)}${checks}</span>
      </div>
    </div>
  `;
}

function renderMessages(messages: ChatMessage[], animatedId: string | null): string {
  const parts: string[] = ['<div class="chat-messages-spacer"></div>'];

  messages.forEach((msg, index) => {
    if (msg.dateGroup) {
      parts.push(`<div class="chat-date-pill">${escapeHtml(msg.dateGroup)}</div>`);
    }

    const prev = index > 0 ? messages[index - 1] : null;
    const isNewGroup = prev && prev.sender !== msg.sender && !msg.dateGroup;
    const isAnimated = msg.id === animatedId ? ' is-new' : '';

    if (msg.photos && msg.photos.length > 0) {
      parts.push(`
        <div class="msg-row ${msg.sender}${isNewGroup ? ' group-gap' : ''}${isAnimated}">
          ${renderAlbumBubble(msg)}
        </div>
      `);
      return;
    }

    const toneClass =
      msg.sender === 'outgoing'
        ? index <= 4
          ? ' tone-upper'
          : index <= 6
            ? ' tone-mid'
            : ' tone-lower'
        : '';
    const tailClass = msg.tail ? ' has-tail' : '';
    const tailSvg = msg.tail
      ? msg.sender === 'incoming'
        ? icons.bubbleTailIncoming
        : icons.bubbleTailOutgoing
      : '';
    const checks =
      msg.sender === 'outgoing' && msg.read
        ? `<span class="msg-checks">${icons.doubleCheck}</span>`
        : '';

    parts.push(`
      <div class="msg-row ${msg.sender}${isNewGroup ? ' group-gap' : ''}${isAnimated}">
        <div class="msg-bubble${toneClass}${tailClass}">
          <span class="msg-text">${escapeHtml(msg.text ?? '')}</span>
          <span class="msg-meta">${escapeHtml(msg.time)}${checks}</span>
          ${tailSvg}
        </div>
      </div>
    `);
  });

  return parts.join('');
}

function getLastIncomingText(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].sender === 'incoming' && messages[i].text) {
      return messages[i].text ?? '';
    }
  }
  return '';
}

function mountApp(manifest: PhotoManifest): void {
  const root = document.getElementById('app');
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const recordMode = params.get('record') === '1' || params.get('clean') === '1';
  if (recordMode) {
    document.body.classList.add('is-record-mode');
  }

  const initialStateParam = params.get('state');

  const state: AppState = {
    messages: INITIAL_MESSAGES.map((m) => ({ ...m })),
    pickerOpen: false,
    searchOpen: false,
    keyboardOpen: false,
    query: '',
    selectedIds: [],
    caption: '',
    mariyaTyping: false,
    indexingInProgress: initialStateParam === 'indexing',
    limitedAccess: initialStateParam === 'limited',
    noBirthDateSet: initialStateParam === 'nobirthday',
    contactBirthDateShared: initialStateParam !== 'contactprivate' ? manifest.contact.birthDateShared : false,
  };

  let previousVisibleIds = new Set<string>();
  let lastAnimatedMsgId: string | null = null;
  let toastTimer: number | undefined;
  let replyTimers: number[] = [];

  root.innerHTML = `
    <main class="phone-viewport" aria-label="Telegram iOS">
      <!-- iOS 26 Status Bar & Dynamic Island -->
      <header class="status-bar" aria-hidden="true">
        <div class="status-left">
          <span>23:04</span>
          <span class="status-bell">${icons.silentBell}</span>
        </div>
        <div class="dynamic-island">
          <span class="island-camera"></span>
        </div>
        <div class="status-right">
          <span class="status-signal">${icons.signalBars}</span>
          <span class="status-net">5G</span>
          <span class="status-battery">
            <span class="battery-body">
              <span class="battery-fill"></span>
              <span class="battery-pct">68</span>
            </span>
            <span class="battery-cap"></span>
          </span>
        </div>
      </header>

      <!-- Chat Screen -->
      <section class="chat-screen" aria-label="Chat with ${escapeHtml(manifest.contact.name)}">
        <div class="chat-wallpaper" aria-hidden="true"></div>
        <div class="chat-top-fade" aria-hidden="true"></div>

        <!-- Floating Liquid Glass Header -->
        <nav class="chat-header">
          <button class="glass-surface glass-btn header-back-pill" type="button" aria-label="Back to chats">
            ${icons.backChevron}
            <span class="unread-pill">12</span>
          </button>

          <div class="glass-surface header-title-pill">
            <span class="header-contact-name">${escapeHtml(manifest.contact.name)}</span>
            <span class="header-contact-status" id="contact-status">${escapeHtml(manifest.contact.status)}</span>
          </div>

          <button class="glass-btn header-avatar-btn" type="button" aria-label="${escapeHtml(manifest.contact.name)} profile">
            <img src="${escapeHtml(manifest.contact.avatar)}" alt="${escapeHtml(manifest.contact.name)}" />
          </button>
        </nav>

        <!-- Messages -->
        <div class="chat-messages" id="chat-messages"></div>

        <!-- Floating Liquid Glass Bottom Bar -->
        <footer class="chat-composer">
          <button
            class="glass-surface glass-btn composer-circle-btn"
            id="attach-btn"
            type="button"
            aria-label="Attach photo"
          >
            ${icons.paperclip}
          </button>

          <div class="glass-surface composer-input-pill">
            <span class="composer-placeholder">Message</span>
            <button class="composer-sticker-btn" type="button" aria-label="Stickers">
              ${icons.sticker}
            </button>
          </div>

          <button
            class="glass-surface glass-btn composer-circle-btn"
            type="button"
            aria-label="Voice message"
          >
            ${icons.microphone}
          </button>
        </footer>
      </section>

      <!-- Dimmed Backdrop -->
      <div class="sheet-backdrop" id="sheet-backdrop"></div>

      <!-- Attachment Photo Picker Sheet -->
      <section
        class="picker-sheet"
        id="picker-sheet"
        role="dialog"
        aria-label="Photo picker"
        aria-hidden="true"
      >
        <div class="picker-top-chrome">
          <div class="sheet-grabber" aria-hidden="true"></div>

          <header class="picker-header">
            <div class="picker-header-default">
              <button
                class="glass-surface glass-btn picker-header-btn"
                id="picker-close-btn"
                type="button"
                aria-label="Close photo picker"
              >
                ${icons.closeX}
              </button>

              <button class="picker-album-btn" type="button" aria-label="Recents album">
                <span>Recents</span>
                ${icons.chevronDown}
              </button>
            </div>

            <div class="search-morph" id="search-morph">
              <button
                class="search-trigger-btn"
                id="picker-search-btn"
                type="button"
                aria-label="Search photos"
              >
                ${icons.search}
              </button>
              <input
                type="text"
                class="search-input"
                id="picker-search-input"
                placeholder="Search dates, cake, places..."
                autocomplete="off"
                autocorrect="off"
                spellcheck="false"
                aria-label="Search photos"
              />
              <button
                class="search-clear-btn"
                id="search-clear-btn"
                type="button"
                aria-label="Clear search"
              >
                ${icons.clearCircle}
              </button>
            </div>

            <button
              class="search-cancel-btn"
              id="search-cancel-btn"
              type="button"
            >
              Cancel
            </button>
          </header>

          <!-- Contextual Suggestion Chips -->
          <div class="chips-row-wrap">
            <div class="chips-row" id="chips-row" role="list" aria-label="Search suggestions"></div>
          </div>
        </div>

        <div class="phase-toast" id="phase-toast" role="status" aria-live="polite"></div>

        <div class="picker-grid-scroll" id="picker-grid-scroll">
          <div class="status-banners" id="status-banners"></div>
          <div id="grid-container"></div>
        </div>

        <!-- Default Bottom Attachment Dock -->
        <div class="picker-dock-wrap">
          <nav class="picker-dock" aria-label="Attachment tabs">
            <button class="dock-item is-active" type="button">
              ${icons.tabGallery}
              <span class="dock-item-label">Gallery</span>
            </button>
            <button class="dock-item" type="button">
              ${icons.tabGift}
              <span class="dock-item-label">Gift</span>
            </button>
            <button class="dock-item" type="button">
              ${icons.tabFile}
              <span class="dock-item-label">File</span>
            </button>
            <button class="dock-item" type="button">
              ${icons.tabLocation}
              <span class="dock-item-label">Location</span>
            </button>
            <button class="dock-item" type="button">
              ${icons.tabPoll}
              <span class="dock-item-label">Poll</span>
            </button>
            <button class="dock-item" type="button">
              ${icons.tabChecklist}
              <span class="dock-item-label">Check</span>
            </button>
          </nav>
        </div>

        <!-- Multi-Select Send Bar -->
        <div class="picker-send-wrap" id="picker-send-wrap">
          <div class="send-caption-pill">
            <input
              type="text"
              class="send-caption-input"
              id="send-caption-input"
              placeholder="Add a caption..."
              autocomplete="off"
            />
          </div>
          <button
            class="send-action-btn"
            id="send-photos-btn"
            type="button"
            aria-label="Send selected photos"
          >
            <span class="send-count-badge" id="send-count-badge">0</span>
            ${icons.sendArrow}
          </button>
        </div>

        <!-- iOS 26 Dark Software Keyboard -->
        <div class="ios-keyboard" id="ios-keyboard" aria-hidden="true"></div>
      </section>

      <div class="home-indicator" aria-hidden="true"></div>
    </main>

    <!-- Desktop-Only Preview States Panel -->
    <aside class="preview-panel" aria-label="Preview states">
      <div>
        <div class="preview-panel-title">Preview States</div>
        <div class="preview-panel-sub">Test on-device search edge cases. Hidden on phone screens and video capture.</div>
      </div>

      <div class="preview-toggles">
        <label class="preview-toggle">
          <span>Indexing in progress (64%)</span>
          <input type="checkbox" id="toggle-indexing" />
        </label>
        <label class="preview-toggle">
          <span>Limited photo access</span>
          <input type="checkbox" id="toggle-limited" />
        </label>
        <label class="preview-toggle">
          <span>No birth date set</span>
          <input type="checkbox" id="toggle-nobirthday" />
        </label>
        <label class="preview-toggle">
          <span>Mariya hides birth date</span>
          <input type="checkbox" id="toggle-contactprivate" />
        </label>
      </div>

      <div>
        <div class="preview-section-label">Quick Test Queries</div>
        <div class="preview-queries" id="preview-queries">
          <button type="button" class="preview-q-btn" data-q="birthday">birthday</button>
          <button type="button" class="preview-q-btn" data-q="cake">cake</button>
          <button type="button" class="preview-q-btn" data-q="cake last week">cake last week</button>
          <button type="button" class="preview-q-btn" data-q="Mariya's birthday">Mariya's birthday</button>
          <button type="button" class="preview-q-btn" data-q="Nov 26">Nov 26</button>
          <button type="button" class="preview-q-btn" data-q="26.11">26.11</button>
          <button type="button" class="preview-q-btn" data-q="ice rink">ice rink</button>
          <button type="button" class="preview-q-btn" data-q="2025">2025</button>
          <button type="button" class="preview-q-btn" data-q="dinosaur">no results</button>
        </div>
      </div>

      <button type="button" class="preview-reset-btn" id="preview-reset-btn">Reset conversation</button>
    </aside>
  `;

  // DOM references
  const chatMessagesEl = document.getElementById('chat-messages') as HTMLElement;
  const contactStatusEl = document.getElementById('contact-status') as HTMLElement;
  const attachBtn = document.getElementById('attach-btn') as HTMLButtonElement;
  const closeBtn = document.getElementById('picker-close-btn') as HTMLButtonElement;
  const searchBtn = document.getElementById('picker-search-btn') as HTMLButtonElement;
  const searchInput = document.getElementById('picker-search-input') as HTMLInputElement;
  const searchClearBtn = document.getElementById('search-clear-btn') as HTMLButtonElement;
  const searchCancelBtn = document.getElementById('search-cancel-btn') as HTMLButtonElement;
  const backdrop = document.getElementById('sheet-backdrop') as HTMLElement;
  const sheet = document.getElementById('picker-sheet') as HTMLElement;
  const chipsRow = document.getElementById('chips-row') as HTMLElement;
  const statusBannersEl = document.getElementById('status-banners') as HTMLElement;
  const gridScrollEl = document.getElementById('picker-grid-scroll') as HTMLElement;
  const gridContainer = document.getElementById('grid-container') as HTMLElement;
  const sendCountBadge = document.getElementById('send-count-badge') as HTMLElement;
  const sendPhotosBtn = document.getElementById('send-photos-btn') as HTMLButtonElement;
  const captionInput = document.getElementById('send-caption-input') as HTMLInputElement;
  const toastEl = document.getElementById('phase-toast') as HTMLElement;
  const keyboardEl = document.getElementById('ios-keyboard') as HTMLElement;

  const toggleIndexing = document.getElementById('toggle-indexing') as HTMLInputElement;
  const toggleLimited = document.getElementById('toggle-limited') as HTMLInputElement;
  const toggleNoBirthday = document.getElementById('toggle-nobirthday') as HTMLInputElement;
  const toggleContactPrivate = document.getElementById('toggle-contactprivate') as HTMLInputElement;
  const resetBtn = document.getElementById('preview-reset-btn') as HTMLButtonElement;

  const showToast = (msg: string) => {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2000);
  };

  const getSearchContext = (): SearchContext => ({
    now: manifest.simulatedNow,
    userBirthMonth: state.noBirthDateSet ? null : manifest.userProfile.birthMonth,
    userBirthDay: state.noBirthDateSet ? null : manifest.userProfile.birthDay,
    contactName: manifest.contact.name,
    contactBirthMonth: manifest.contact.birthMonth,
    contactBirthDay: manifest.contact.birthDay,
    contactBirthDateShared: state.contactBirthDateShared,
    limitedAccess: state.limitedAccess,
    indexingInProgress: state.indexingInProgress,
  });

  let activeInputTarget: 'search' | 'caption' = 'search';

  const keyboard = new IOSKeyboard(keyboardEl, {
    onChar: (ch) => {
      if (activeInputTarget === 'caption') {
        state.caption += ch;
        captionInput.value = state.caption;
      } else {
        setQuery(state.query + ch);
      }
    },
    onBackspace: () => {
      if (activeInputTarget === 'caption') {
        if (state.caption.length > 0) {
          state.caption = state.caption.slice(0, -1);
          captionInput.value = state.caption;
        }
      } else if (state.query.length > 0) {
        setQuery(state.query.slice(0, -1));
      }
    },
    onSearch: () => {
      if (activeInputTarget === 'caption') {
        sendSelected();
      } else {
        setKeyboardOpen(false);
      }
    },
  });

  function renderChat(): void {
    chatMessagesEl.innerHTML = renderMessages(state.messages, lastAnimatedMsgId);
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    contactStatusEl.textContent = state.mariyaTyping ? 'typing...' : manifest.contact.status;
    contactStatusEl.classList.toggle('is-typing', state.mariyaTyping);
  }

  function renderChips(): void {
    const lastIncoming = getLastIncomingText(state.messages).toLowerCase();
    const mentionsBirthday = lastIncoming.includes('birthday');

    const chips: Array<{ label: string; query: string; context?: boolean }> = [];
    if (mentionsBirthday) {
      chips.push({ label: 'Birthday', query: 'birthday', context: true });
    }
    chips.push(
      { label: 'Last week', query: 'last week' },
      { label: 'Cake', query: 'cake' },
      { label: `${manifest.contact.name}'s birthday`, query: `${manifest.contact.name}'s birthday` }
    );

    const activeQ = state.query.trim().toLowerCase();
    chipsRow.innerHTML = chips
      .map((chip) => {
        const isActive = activeQ === chip.query.toLowerCase();
        const cls = [
          'search-chip',
          chip.context ? 'is-context' : '',
          isActive ? 'is-active' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const iconHtml = chip.context ? icons.sparkleChip : '';
        return `<button type="button" class="${cls}" data-chip-query="${escapeHtml(chip.query)}">${iconHtml}<span>${escapeHtml(chip.label)}</span></button>`;
      })
      .join('');

    chipsRow.querySelectorAll<HTMLButtonElement>('.search-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.chipQuery ?? '';
        if (state.query.trim().toLowerCase() === q.toLowerCase()) {
          setQuery('');
        } else {
          setQuery(q);
          setKeyboardOpen(false);
        }
      });
    });
  }

  function renderBanners(notice: SearchNotice, totalAccessible: number): void {
    const banners: string[] = [];

    if (state.limitedAccess) {
      banners.push(`
        <div class="state-banner" data-banner="limited">
          <span class="state-banner-icon">${icons.lockShield}</span>
          <div class="state-banner-copy">
            <div class="state-banner-title">Limited photo access (${totalAccessible} of ${manifest.photos.length})</div>
            <div class="state-banner-sub">Telegram can only search photos you shared access to.</div>
          </div>
          <button type="button" class="state-banner-action" id="manage-access-btn">Manage</button>
        </div>
      `);
    }

    if (state.indexingInProgress) {
      banners.push(`
        <div class="state-banner" data-banner="indexing">
          <span class="indexing-spinner" aria-hidden="true"></span>
          <div class="state-banner-copy">
            <div class="state-banner-title">Indexing photos on device · 64%</div>
            <div class="state-banner-sub">Date search works now · object results are updating locally</div>
            <div class="indexing-progress-track"><div class="indexing-progress-fill"></div></div>
          </div>
        </div>
      `);
    }

    if (notice === 'no_user_birthdate') {
      banners.push(`
        <div class="state-banner" data-banner="nobirthday">
          <span class="state-banner-icon">${icons.infoCircle}</span>
          <div class="state-banner-copy">
            <div class="state-banner-title">No birth date set in Profile</div>
            <div class="state-banner-sub">Showing cake and candle photos. Add your birth date to also match your birthday dates.</div>
          </div>
        </div>
      `);
    }

    statusBannersEl.innerHTML = banners.join('');

    const manageBtn = document.getElementById('manage-access-btn');
    manageBtn?.addEventListener('click', () => {
      state.limitedAccess = false;
      syncPreviewControls();
      renderGrid();
      showToast('Full photo library access restored');
    });
  }

  function renderPhotoTile(photo: PhotoAsset): string {
    const selIndex = state.selectedIds.indexOf(photo.id);
    const isSelected = selIndex !== -1;
    const durationBadge = photo.duration
      ? `<span class="photo-duration">${escapeHtml(photo.duration)}</span>`
      : '';

    return `
      <div
        class="photo-tile${isSelected ? ' is-selected' : ''}"
        data-photo-id="${escapeHtml(photo.id)}"
        role="button"
        aria-pressed="${isSelected}"
        aria-label="${escapeHtml(photo.alt)}"
      >
        <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(photo.alt)}" loading="eager" decoding="async" />
        <span class="photo-select-ring" aria-hidden="true">${isSelected ? selIndex + 1 : ''}</span>
        ${durationBadge}
      </div>
    `;
  }

  function bindTileClicks(): void {
    gridContainer.querySelectorAll<HTMLElement>('.photo-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const id = tile.dataset.photoId;
        if (!id) return;
        toggleSelect(id);
      });
    });
  }

  function applyFlipGridAnimation(
    oldRects: Map<string, DOMRect>,
    shouldAnimate: boolean
  ): void {
    if (!shouldAnimate || oldRects.size === 0) return;

    const tiles = gridContainer.querySelectorAll<HTMLElement>('.photo-tile');
    let enterIndex = 0;

    tiles.forEach((tile) => {
      const id = tile.dataset.photoId;
      if (!id) return;
      const oldRect = oldRects.get(id);
      if (oldRect) {
        const newRect = tile.getBoundingClientRect();
        const scaleX = tile.offsetWidth > 0 ? newRect.width / tile.offsetWidth : 1;
        const scaleY = tile.offsetHeight > 0 ? newRect.height / tile.offsetHeight : 1;
        const dx = (oldRect.left - newRect.left) / (scaleX || 1);
        const dy = (oldRect.top - newRect.top) / (scaleY || 1);
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          tile.animate(
            [
              { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` },
              { transform: 'translate3d(0, 0, 0)' },
            ],
            {
              duration: 340,
              easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
            }
          );
        }
      } else {
        const delay = Math.min(enterIndex++ * 20, 100);
        tile.animate(
          [
            { opacity: 0, transform: 'scale(0.88)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          {
            duration: 280,
            delay,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'both',
          }
        );
      }
    });
  }

  function renderGrid(animateDiff = true): void {
    // Capture FLIP First rects before DOM update
    const oldRects = new Map<string, DOMRect>();
    if (animateDiff) {
      gridContainer.querySelectorAll<HTMLElement>('.photo-tile').forEach((tile) => {
        const id = tile.dataset.photoId;
        if (id) {
          oldRects.set(id, tile.getBoundingClientRect());
        }
      });
    }

    const trimmed = state.query.trim();
    const result = searchPhotos(manifest.photos, trimmed, getSearchContext());
    renderBanners(result.notice, result.totalAccessible);

    const nextVisibleIds = new Set<string>(result.matches.map((p) => p.id));

    if (!trimmed) {
      // Standard Recents grid with 2-row top-left camera preview tile
      const cameraTile = `
        <div class="camera-tile" role="button" aria-label="Camera">
          <img class="camera-tile-bg" src="/photos/photo-09.jpg" alt="Live camera preview" />
          <div class="camera-tile-overlay">
            ${icons.cameraGlyph}
          </div>
        </div>
      `;
      const tiles = result.matches.map((photo) => renderPhotoTile(photo)).join('');

      gridContainer.innerHTML = `<div class="photo-grid" id="photo-grid">${cameraTile}${tiles}</div>`;
      bindTileClicks();
      applyFlipGridAnimation(oldRects, animateDiff && previousVisibleIds.size > 0);
      previousVisibleIds = nextVisibleIds;
      return;
    }

    // Empty states during search
    if (result.matches.length === 0) {
      let title = 'No Photos Found';
      let sub = `No on-device matches for "${trimmed}". Try a date like "Nov 26", "last week", or an object like "cake".`;

      if (result.notice === 'contact_birthdate_not_shared') {
        title = `${manifest.contact.name} hasn't shared her birth date`;
        sub = 'Birthday search only uses a contact’s birth date when they share it on Telegram.';
      } else if (state.indexingInProgress) {
        title = 'Still Indexing Photos';
        sub = `No indexed matches for "${trimmed}" yet. More object results will appear as on-device indexing finishes.`;
      } else if (state.limitedAccess) {
        title = 'No Matches in Selected Photos';
        sub = `No matches for "${trimmed}" among your ${result.totalAccessible} allowed photos. Tap Manage above to allow more.`;
      }

      gridContainer.innerHTML = `
        <div class="empty-state" role="status">
          <div class="empty-state-icon">${result.notice === 'contact_birthdate_not_shared' ? icons.lockShield : icons.search}</div>
          <div class="empty-state-title">${escapeHtml(title)}</div>
          <div class="empty-state-sub">${escapeHtml(sub)}</div>
          <button type="button" class="empty-state-btn" id="empty-clear-btn">Clear Search</button>
        </div>
      `;
      document.getElementById('empty-clear-btn')?.addEventListener('click', () => {
        setQuery('');
      });
      previousVisibleIds = nextVisibleIds;
      return;
    }

    // Grouped by date sections
    const groups = groupPhotosByDate(result.matches, manifest.simulatedNow);

    gridContainer.innerHTML = groups
      .map((group) => {
        const tilesHtml = group.items.map((photo) => renderPhotoTile(photo)).join('');
        return `
          <section class="date-section" data-date-group="${escapeHtml(group.key)}">
            <div class="date-section-header">
              <span>${escapeHtml(group.label)}</span>
              <span class="date-section-count">${group.items.length}</span>
            </div>
            <div class="photo-grid">${tilesHtml}</div>
          </section>
        `;
      })
      .join('');

    bindTileClicks();
    applyFlipGridAnimation(oldRects, animateDiff);
    previousVisibleIds = nextVisibleIds;
  }

  function updateSelectionBadgesInPlace(): void {
    const hasSel = state.selectedIds.length > 0;
    sheet.classList.toggle('has-selection', hasSel);
    sendCountBadge.textContent = String(state.selectedIds.length);

    gridContainer.querySelectorAll<HTMLElement>('.photo-tile').forEach((tile) => {
      const id = tile.dataset.photoId;
      if (!id) return;
      const idx = state.selectedIds.indexOf(id);
      const isSelected = idx !== -1;
      tile.classList.toggle('is-selected', isSelected);
      tile.setAttribute('aria-pressed', String(isSelected));
      const ring = tile.querySelector<HTMLElement>('.photo-select-ring');
      if (ring) {
        ring.textContent = isSelected ? String(idx + 1) : '';
      }
    });
  }

  function toggleSelect(photoId: string): void {
    const idx = state.selectedIds.indexOf(photoId);
    if (idx === -1) {
      state.selectedIds.push(photoId);
    } else {
      state.selectedIds.splice(idx, 1);
    }
    updateSelectionBadgesInPlace();
  }

  function setKeyboardOpen(open: boolean): void {
    state.keyboardOpen = open;
    keyboard.setOpen(open);
    sheet.classList.toggle('kb-open', open);
  }

  function setQuery(nextQuery: string): void {
    state.query = nextQuery;
    if (searchInput.value !== nextQuery) {
      searchInput.value = nextQuery;
    }
    searchClearBtn.classList.toggle('is-visible', nextQuery.length > 0);
    renderChips();
    renderGrid(true);
    gridScrollEl.scrollTop = 0;
  }

  function openSearch(): void {
    if (!state.pickerOpen) {
      setPickerOpen(true);
    }
    state.searchOpen = true;
    sheet.classList.add('is-searching');
    renderChips();
    setKeyboardOpen(true);
    window.setTimeout(() => {
      searchInput.focus({ preventScroll: true });
    }, 120);
  }

  function closeSearch(): void {
    state.searchOpen = false;
    sheet.classList.remove('is-searching');
    setKeyboardOpen(false);
    searchInput.blur();
    if (state.query !== '') {
      setQuery('');
    }
  }

  function setPickerOpen(open: boolean): void {
    state.pickerOpen = open;
    sheet.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    sheet.setAttribute('aria-hidden', String(!open));

    if (!open) {
      state.searchOpen = false;
      activeInputTarget = 'search';
      sheet.classList.remove('is-searching');
      setKeyboardOpen(false);
      searchInput.blur();
      captionInput.blur();
      if (state.query !== '') {
        state.query = '';
        searchInput.value = '';
        searchClearBtn.classList.remove('is-visible');
      }
      if (state.selectedIds.length > 0) {
        state.selectedIds = [];
        state.caption = '';
        captionInput.value = '';
        sheet.classList.remove('has-selection');
      }
    } else {
      renderChips();
      renderGrid(false);
      updateSelectionBadgesInPlace();
    }
  }

  function clearReplyTimers(): void {
    replyTimers.forEach((t) => window.clearTimeout(t));
    replyTimers = [];
  }

  function sendSelected(): void {
    if (state.selectedIds.length === 0) return;

    const photoMap = new Map(manifest.photos.map((p) => [p.id, p]));
    const chosen = state.selectedIds
      .map((id) => photoMap.get(id))
      .filter((p): p is PhotoAsset => Boolean(p));

    const captionText = state.caption.trim();
    const sentId = `sent-${Date.now()}`;
    lastAnimatedMsgId = sentId;

    state.messages.push({
      id: sentId,
      sender: 'outgoing',
      photos: chosen,
      caption: captionText || undefined,
      time: '23:04',
      tail: true,
      read: true,
    });

    state.selectedIds = [];
    state.caption = '';
    captionInput.value = '';
    state.query = '';
    searchInput.value = '';
    searchClearBtn.classList.remove('is-visible');
    sheet.classList.remove('has-selection');

    setPickerOpen(false);
    renderChat();

    // Realistic friend reaction sequence
    clearReplyTimers();
    replyTimers.push(
      window.setTimeout(() => {
        state.mariyaTyping = true;
        renderChat();
      }, 550)
    );
    replyTimers.push(
      window.setTimeout(() => {
        state.mariyaTyping = false;
        const replyId = `reply-${Date.now()}`;
        lastAnimatedMsgId = replyId;
        state.messages.push({
          id: replyId,
          sender: 'incoming',
          text: 'Omg these are so good!! That tiramisu cake looked amazing',
          time: '23:05',
          tail: true,
        });
        renderChat();
      }, 1750)
    );
  }

  function syncPreviewControls(): void {
    toggleIndexing.checked = state.indexingInProgress;
    toggleLimited.checked = state.limitedAccess;
    toggleNoBirthday.checked = state.noBirthDateSet;
    toggleContactPrivate.checked = !state.contactBirthDateShared;
  }

  function resetDemo(): void {
    clearReplyTimers();
    state.messages = INITIAL_MESSAGES.map((m) => ({ ...m }));
    state.selectedIds = [];
    state.caption = '';
    captionInput.value = '';
    state.query = '';
    searchInput.value = '';
    searchClearBtn.classList.remove('is-visible');
    state.mariyaTyping = false;
    state.indexingInProgress = false;
    state.limitedAccess = false;
    state.noBirthDateSet = false;
    state.contactBirthDateShared = manifest.contact.birthDateShared;
    lastAnimatedMsgId = null;
    previousVisibleIds = new Set();
    setPickerOpen(false);
    syncPreviewControls();
    renderChat();
    renderGrid(false);
    updateSelectionBadgesInPlace();
  }

  // Event bindings
  attachBtn.addEventListener('click', () => setPickerOpen(true));
  closeBtn.addEventListener('click', () => setPickerOpen(false));
  backdrop.addEventListener('click', () => setPickerOpen(false));

  searchBtn.addEventListener('click', () => {
    if (!state.searchOpen) {
      openSearch();
    } else {
      setKeyboardOpen(true);
      searchInput.focus({ preventScroll: true });
    }
  });

  searchCancelBtn.addEventListener('click', () => closeSearch());

  searchClearBtn.addEventListener('click', () => {
    setQuery('');
    setKeyboardOpen(true);
    searchInput.focus({ preventScroll: true });
  });

  searchInput.addEventListener('focus', () => {
    activeInputTarget = 'search';
    if (state.searchOpen) {
      setKeyboardOpen(true);
    }
  });

  searchInput.addEventListener('input', () => {
    setQuery(searchInput.value);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      keyboard.flashKey('enter');
      setKeyboardOpen(false);
      searchInput.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
    } else if (e.key === 'Backspace') {
      keyboard.flashKey('backspace');
    } else if (e.key.length === 1) {
      keyboard.flashKey(e.key);
    }
  });

  // Dismiss keyboard gently when scrolling results (native iOS onDrag behavior)
  let scrollDismissTouchY: number | null = null;
  gridScrollEl.addEventListener('pointerdown', (e) => {
    scrollDismissTouchY = e.clientY;
  });
  gridScrollEl.addEventListener('pointermove', (e) => {
    if (scrollDismissTouchY !== null && Math.abs(e.clientY - scrollDismissTouchY) > 18) {
      if (state.keyboardOpen) {
        setKeyboardOpen(false);
        searchInput.blur();
      }
      scrollDismissTouchY = null;
    }
  });
  gridScrollEl.addEventListener('wheel', () => {
    if (state.keyboardOpen) {
      setKeyboardOpen(false);
      searchInput.blur();
    }
  }, { passive: true });

  captionInput.addEventListener('focus', () => {
    activeInputTarget = 'caption';
    setKeyboardOpen(true);
  });

  captionInput.addEventListener('input', () => {
    state.caption = captionInput.value;
  });

  captionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendSelected();
    } else if (e.key === 'Backspace') {
      keyboard.flashKey('backspace');
    } else if (e.key.length === 1) {
      keyboard.flashKey(e.key);
    }
  });

  sendPhotosBtn.addEventListener('click', () => sendSelected());

  // Desktop preview panel bindings
  toggleIndexing.addEventListener('change', () => {
    state.indexingInProgress = toggleIndexing.checked;
    renderGrid(true);
  });
  toggleLimited.addEventListener('change', () => {
    state.limitedAccess = toggleLimited.checked;
    renderGrid(true);
  });
  toggleNoBirthday.addEventListener('change', () => {
    state.noBirthDateSet = toggleNoBirthday.checked;
    renderGrid(true);
  });
  toggleContactPrivate.addEventListener('change', () => {
    state.contactBirthDateShared = !toggleContactPrivate.checked;
    renderGrid(true);
  });

  document.querySelectorAll<HTMLButtonElement>('.preview-q-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.q ?? '';
      if (!state.pickerOpen) setPickerOpen(true);
      if (!state.searchOpen) {
        state.searchOpen = true;
        sheet.classList.add('is-searching');
      }
      setKeyboardOpen(false);
      setQuery(q);
    });
  });

  resetBtn.addEventListener('click', () => resetDemo());

  // Programmatic demo controller (used in Phase 3 video choreography & inspection)
  window.__tgDemo = {
    openPicker: () => setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
    openSearch: () => openSearch(),
    closeSearch: () => closeSearch(),
    setQuery: (q: string) => setQuery(q),
    typeChar: (ch: string) => {
      keyboard.flashKey(ch);
      setQuery(state.query + ch);
    },
    backspace: () => {
      keyboard.flashKey('backspace');
      if (state.query.length > 0) setQuery(state.query.slice(0, -1));
    },
    toggleSelect: (id: string) => toggleSelect(id),
    sendSelected: () => sendSelected(),
    setKeyboardOpen: (open: boolean) => setKeyboardOpen(open),
    setEdgeState: (patch) => {
      Object.assign(state, patch);
      syncPreviewControls();
      renderGrid(true);
    },
    reset: () => resetDemo(),
  };

  // Initial render
  syncPreviewControls();
  renderChat();
  renderGrid(false);

  // Activate 1080x1080 cinematic video stage when ?stage=video is requested
  if (params.get('stage') === 'video') {
    const phoneViewport = document.querySelector<HTMLElement>('.phone-viewport');
    if (phoneViewport) {
      initVideoStage(phoneViewport);
      // Re-snap chat scroll to bottom after DOM reparenting into hardware bezel
      renderChat();
    }
  }

  // URL param support for deep inspection (?picker=1, ?search=1, ?q=birthday, ?state=indexing)
  const initialQuery = params.get('q');
  const openPickerParam = params.get('picker') === '1' || params.get('search') === '1' || Boolean(initialQuery);
  if (openPickerParam) {
    requestAnimationFrame(() => {
      setPickerOpen(true);
      if (params.get('search') === '1' || initialQuery) {
        state.searchOpen = true;
        sheet.classList.add('is-searching');
        renderChips();
        if (initialQuery) {
          setQuery(initialQuery);
          setKeyboardOpen(params.get('kb') === '1');
        } else {
          setKeyboardOpen(true);
        }
      }
    });
  }
}

async function init(): Promise<void> {
  const res = await fetch('/photos/manifest.json');
  if (!res.ok) {
    throw new Error(`Failed to load manifest: ${res.status}`);
  }
  const manifest = (await res.json()) as PhotoManifest;
  mountApp(manifest);
}

init().catch((err) => {
  console.error(err);
});
