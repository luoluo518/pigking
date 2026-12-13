/**
 * lxf ♥ zx 恋爱口令门禁、双人聊天小窗、戳一戳、实时爱心雨与双端同步模块
 * 支持三种运行模式（自动识别）：
 * 1. 自托管后端模式（运行 server.py 或部署到云服务器）：SSE 秒级实时推送 + JSON 持久化
 * 2. 纯 GitHub 云端同步模式（部署到 GitHub Pages 后在设置里配置私密 Gist）：零额外平台、永久云端互通
 * 3. 本地预览模式（直接双击 index.html）：localStorage + BroadcastChannel 双标签页体验
 */
(function () {
  const cfg = window.LOVE_CONFIG || {};
  const gateCfg = cfg.gate || { enabled: true, passcode: "0629", hint: "提示：纪念日 4 位数字" };
  const chatCfg = cfg.chat || {};

  const USER_KEY = "lovepig_current_user_v1";
  const GATE_KEY = "lovepig_gate_unlocked_v1";
  const LOCAL_CHAT_KEY = "lovepig_chat_store_v1";
  const SOUND_KEY = "lovepig_chat_sound_v1";
  const CLOUD_GIST_KEY = "lovepig_cloud_gist_v1";
  const GIST_FILENAME = "pigking-love-store.json";

  const USERS = {
    lxf: { id: "lxf", short: "老猪", full: "老猪 · lxf", emoji: "🧸" },
    zx: { id: "zx", short: "小猪", full: "小猪 · zx", emoji: "🎀" }
  };

  let currentUser = localStorage.getItem(USER_KEY) === "zx" ? "zx" : "lxf";
  let soundEnabled = localStorage.getItem(SOUND_KEY) !== "false";
  let syncMode = "local"; // "server" | "gist" | "local"
  let gistConfig = loadGistConfig();
  let gistPollTimer = null;
  let gistBusy = false;

  let chatOpen = false;
  let unreadCount = 0;
  let messages = [];
  let stats = { pokes: 0, hearts: 0 };
  let sharedCache = {};
  let seenIds = new Set();
  let eventSource = null;
  let channel = null;
  let pokeBannerTimer = null;
  let audioCtx = null;

  function loadGistConfig() {
    try {
      const raw = localStorage.getItem(CLOUD_GIST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.token && parsed.gistId) return parsed;
      }
    } catch (_) {}
    return null;
  }

  function saveGistConfig(conf) {
    gistConfig = conf;
    if (conf) {
      localStorage.setItem(CLOUD_GIST_KEY, JSON.stringify(conf));
    } else {
      localStorage.removeItem(CLOUD_GIST_KEY);
    }
  }

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNowTime() {
    const now = new Date();
    const mm = now.getMonth() + 1;
    const dd = now.getDate();
    const hh = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    return `${mm}/${dd} ${hh}:${min}`;
  }

  function getPartner(userId) {
    return userId === "lxf" ? USERS.zx : USERS.lxf;
  }

  /* =========================================================
     1. 温柔提示音（Web Audio API，零外部依赖）
     ========================================================= */
  function playChime(type) {
    if (!soundEnabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;

      const patterns = {
        chat: [
          { f: 659.25, t: 0, d: 0.16 },
          { f: 880.0, t: 0.09, d: 0.22 }
        ],
        poke: [
          { f: 587.33, t: 0, d: 0.12 },
          { f: 783.99, t: 0.08, d: 0.12 },
          { f: 1046.5, t: 0.16, d: 0.2 }
        ],
        heart: [
          { f: 523.25, t: 0, d: 0.18 },
          { f: 659.25, t: 0.08, d: 0.18 },
          { f: 783.99, t: 0.16, d: 0.2 },
          { f: 1046.5, t: 0.25, d: 0.32 }
        ]
      };

      const notes = patterns[type] || patterns.chat;
      notes.forEach((n) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.0001, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.09, now + n.t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.03);
      });
    } catch (_) {}
  }

  /* =========================================================
     2. 满屏爱心雨 & 戳一戳震动横幅特效
     ========================================================= */
  function triggerHeartRain(count = 26) {
    const symbols = ["💖", "♥", "💕", "💘", "✨", "🌸", "❤️"];
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const el = document.createElement("span");
        el.className = "rain-heart";
        el.textContent = symbols[Math.floor(Math.random() * symbols.length)];
        el.style.left = `${4 + Math.random() * 92}vw`;
        el.style.fontSize = `${1.1 + Math.random() * 1.45}rem`;
        el.style.setProperty("--dur", `${2.1 + Math.random() * 1.6}s`);
        el.style.setProperty("--sway", `${(Math.random() - 0.5) * 120}px`);
        el.style.setProperty("--rot", `${(Math.random() - 0.5) * 260}deg`);
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 4000);
      }, i * 65);
    }
  }

  function triggerPokeEffect(text) {
    document.body.classList.remove("poke-shake");
    void document.body.offsetWidth;
    document.body.classList.add("poke-shake");
    setTimeout(() => document.body.classList.remove("poke-shake"), 520);

    const banner = document.getElementById("pokeBanner");
    if (banner) {
      banner.textContent = text;
      banner.hidden = false;
      clearTimeout(pokeBannerTimer);
      pokeBannerTimer = setTimeout(() => {
        banner.hidden = true;
      }, 3400);
    }
  }

  /* =========================================================
     3. 身份同步（老猪 lxf ⇄ 小猪 zx）
     ========================================================= */
  function syncIdentityUI() {
    const me = USERS[currentUser];
    const navEmoji = document.getElementById("navIdentityEmoji");
    const navName = document.getElementById("navIdentityName");
    const senderTag = document.getElementById("chatSenderTag");
    const chatInput = document.getElementById("chatInput");

    if (navEmoji) navEmoji.textContent = me.emoji;
    if (navName) navName.textContent = me.short;
    if (senderTag) senderTag.textContent = me.short;
    if (chatInput) {
      const partner = getPartner(currentUser);
      chatInput.placeholder = `以「${me.short}」身份给${partner.short}发消息...`;
    }

    const noteRadio = document.querySelector(`input[name="noteAuthor"][value="${currentUser}"]`);
    if (noteRadio) noteRadio.checked = true;

    document.querySelectorAll("#gateIdentityGroup .identity-option").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.user === currentUser);
    });

    renderMessages();
  }

  function setCurrentUser(userId, notify = false) {
    if (!USERS[userId]) return;
    currentUser = userId;
    localStorage.setItem(USER_KEY, userId);
    syncIdentityUI();
    if (notify && typeof window.showToast === "function") {
      window.showToast(`已切换为「${USERS[userId].full}」${USERS[userId].emoji}`);
    }
  }

  /* =========================================================
     4. 恋爱口令门禁
     ========================================================= */
  function initLoveGate() {
    const gate = document.getElementById("loveGate");
    const gateCard = document.getElementById("gateCard");
    const gateForm = document.getElementById("gateForm");
    const passInput = document.getElementById("gatePassInput");
    const hintEl = document.getElementById("gateHint");
    const errEl = document.getElementById("gateError");
    const lockBtn = document.getElementById("lockGateBtn");
    if (!gate) return;

    if (hintEl && gateCfg.hint) hintEl.textContent = gateCfg.hint;

    document.querySelectorAll("#gateIdentityGroup .identity-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        setCurrentUser(btn.dataset.user, false);
      });
    });

    const isUnlocked = localStorage.getItem(GATE_KEY) === "true";
    if (gateCfg.enabled !== false && !isUnlocked) {
      gate.hidden = false;
      setTimeout(() => passInput && passInput.focus(), 120);
    }

    if (gateForm) {
      gateForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const entered = (passInput.value || "").trim();
        const expected = String(gateCfg.passcode || "0629").trim();
        const ok = entered === expected || (expected === "0629" && entered === "20250629");

        if (ok) {
          localStorage.setItem(GATE_KEY, "true");
          errEl.hidden = true;
          playChime("heart");
          triggerHeartRain(18);
          gate.classList.add("unlocking");
          setTimeout(() => {
            gate.hidden = true;
            gate.classList.remove("unlocking");
            passInput.value = "";
            if (typeof window.showToast === "function") {
              window.showToast(`欢迎回家，${USERS[currentUser].short} ${USERS[currentUser].emoji}`);
            }
          }, 520);
        } else {
          errEl.textContent = "口令不对哦～ 再仔细想想我们的纪念日吧 🥺";
          errEl.hidden = false;
          gateCard.classList.remove("shake");
          void gateCard.offsetWidth;
          gateCard.classList.add("shake");
          passInput.select();
        }
      });
    }

    if (lockBtn) {
      lockBtn.addEventListener("click", () => {
        localStorage.removeItem(GATE_KEY);
        gate.hidden = false;
        passInput.value = "";
        errEl.hidden = true;
        setTimeout(() => passInput && passInput.focus(), 100);
      });
    }
  }

  /* =========================================================
     5. 聊天记录渲染 & 未读提醒
     ========================================================= */
  function updateStatsUI() {
    const pEl = document.getElementById("statPokes");
    const hEl = document.getElementById("statHearts");
    if (pEl) pEl.textContent = String(stats.pokes || 0);
    if (hEl) hEl.textContent = String(stats.hearts || 0);
  }

  function updateUnreadUI() {
    const badge = document.getElementById("chatUnreadBadge");
    if (!badge) return;
    if (unreadCount > 0 && !chatOpen) {
      badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  function renderMessages() {
    const box = document.getElementById("chatMessages");
    if (!box) return;

    if (!messages.length) {
      box.innerHTML = `<div class="chat-event-pill">这里还空空的，快给对方发第一句悄悄话或戳一戳 TA 吧 ♥</div>`;
      return;
    }

    box.innerHTML = messages
      .map((m) => {
        if (m.type === "poke" || m.type === "heart" || m.type === "hug") {
          const cls = m.type === "heart" ? "chat-event-pill event-heart" : "chat-event-pill";
          return `
            <div class="${cls}">
              <span>${escapeHTML(m.text)}</span>
              <span class="chat-event-time">${escapeHTML(m.time || "")}</span>
            </div>
          `;
        }
        const mine = m.sender === currentUser;
        const u = USERS[m.sender] || { emoji: "♥", short: m.senderName || m.sender };
        return `
          <div class="chat-row ${mine ? "mine" : "partner"}">
            <div class="chat-meta">${mine ? "" : `${u.emoji} ${escapeHTML(u.short)} · `}${escapeHTML(m.time || "")}</div>
            <div class="chat-bubble">${escapeHTML(m.text)}</div>
          </div>
        `;
      })
      .join("");

    box.scrollTop = box.scrollHeight;
  }

  function setSyncStatus(mode, onlineCount) {
    const dot = document.getElementById("syncDot");
    const pill = document.getElementById("syncStatusPill");
    const isOnline = mode === "server" || mode === "gist";
    if (dot) dot.classList.toggle("online", isOnline);
    if (pill) {
      pill.classList.toggle("online", isOnline);
      if (mode === "server") {
        pill.textContent = `双端在线同步${onlineCount > 1 ? ` (${onlineCount}人)` : ""}`;
        pill.title = "已连接网站服务端，消息永久保存并实时推送";
      } else if (mode === "gist") {
        pill.textContent = "☁️ 云端已同步";
        pill.title = "已连接 GitHub 私密云存档，两台电脑与手机实时互通";
      } else {
        pill.textContent = "本地模式 · 点此配云同步";
        pill.title = "点击前往设置配置 GitHub 云端同步，让两台电脑永久互通";
      }
    }
  }

  /* =========================================================
     6. 本地存储 & 收到消息处理
     ========================================================= */
  function loadLocalChatStore() {
    try {
      const raw = localStorage.getItem(LOCAL_CHAT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        messages = parsed.messages || [...(chatCfg.initialMessages || [])];
        stats = parsed.stats || { pokes: 0, hearts: 0 };
        messages.forEach((m) => seenIds.add(m.id));
        return;
      }
    } catch (_) {}
    messages = [...(chatCfg.initialMessages || [])];
    stats = { pokes: 0, hearts: 0 };
    messages.forEach((m) => seenIds.add(m.id));
  }

  function saveLocalChatStore() {
    try {
      localStorage.setItem(LOCAL_CHAT_KEY, JSON.stringify({ messages: messages.slice(-300), stats }));
    } catch (_) {}
  }

  function handleIncomingMessage(msg, newStats, fromRemote = true, silentInit = false) {
    if (!msg || !msg.id) return;
    if (seenIds.has(msg.id)) {
      if (newStats) {
        stats = newStats;
        updateStatsUI();
      }
      return;
    }
    seenIds.add(msg.id);
    messages.push(msg);
    if (newStats) {
      stats = newStats;
    } else {
      if (msg.type === "poke") stats.pokes = (stats.pokes || 0) + 1;
      if (msg.type === "heart") stats.hearts = (stats.hearts || 0) + 1;
    }
    saveLocalChatStore();

    renderMessages();
    updateStatsUI();

    if (silentInit) return;

    const isFromPartner = msg.sender !== currentUser;
    if (fromRemote && isFromPartner && !chatOpen) {
      unreadCount++;
      updateUnreadUI();
    }

    if (msg.type === "poke") {
      playChime("poke");
      triggerPokeEffect(msg.text);
    } else if (msg.type === "heart") {
      playChime("heart");
      triggerHeartRain(26);
      if (fromRemote && isFromPartner) {
        triggerPokeEffect(msg.text);
      }
    } else if (msg.type === "hug") {
      playChime("chat");
      if (typeof window.spawnHeartBurst === "function") {
        window.spawnHeartBurst(window.innerWidth / 2, window.innerHeight / 2, 14);
      }
    } else if (fromRemote && isFromPartner) {
      playChime("chat");
      if (!chatOpen && typeof window.showToast === "function") {
        const u = USERS[msg.sender] || { short: "TA" };
        window.showToast(`💬 ${u.short}：${msg.text.slice(0, 24)}`);
      }
    }
  }

  /* =========================================================
     7. 纯 GitHub Gist 云端同步引擎（免插件、免第三方账号）
     ========================================================= */
  function gistHeaders(token) {
    return {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    };
  }

  async function createPrivateGist(token) {
    const initialData = {
      messages: messages.length ? messages : [...(chatCfg.initialMessages || [])],
      stats,
      shared: sharedCache
    };
    const res = await fetch("https://api.github.com/gists", {
      method: "POST",
      headers: gistHeaders(token),
      body: JSON.stringify({
        description: "pigking (lxf ♥ zx) 专属情侣网站私密云端存档",
        public: false,
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(initialData, null, 2)
          }
        }
      })
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`创建云端存档失败 (${res.status})：请确认 Token 勾选了 gist 权限。${errText.slice(0, 80)}`);
    }
    const created = await res.json();
    return created.id;
  }

  async function fetchGistData(conf) {
    const res = await fetch(`https://api.github.com/gists/${conf.gistId}?_t=${Date.now()}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${conf.token}`
      },
      cache: "no-store"
    });
    if (!res.ok) throw new Error(`读取云端存档失败 (${res.status})`);
    const data = await res.json();
    const file = data.files && (data.files[GIST_FILENAME] || Object.values(data.files)[0]);
    if (!file || !file.content) return { messages: [], stats: { pokes: 0, hearts: 0 }, shared: {} };
    return JSON.parse(file.content);
  }

  async function patchGistData(conf, nextPayload) {
    const res = await fetch(`https://api.github.com/gists/${conf.gistId}`, {
      method: "PATCH",
      headers: gistHeaders(conf.token),
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(nextPayload, null, 2)
          }
        }
      })
    });
    if (!res.ok) throw new Error(`保存云端存档失败 (${res.status})`);
  }

  function mergeMessages(listA, listB) {
    const map = new Map();
    [...(listA || []), ...(listB || [])].forEach((m) => {
      if (m && m.id) map.set(m.id, m);
    });
    return Array.from(map.values())
      .sort((a, b) => (a.ts || 0) - (b.ts || 0))
      .slice(-400);
  }

  async function pullFromGist(silentInit = false) {
    if (!gistConfig || gistBusy) return;
    gistBusy = true;
    try {
      const remote = await fetchGistData(gistConfig);
      const remoteMsgs = Array.isArray(remote.messages) ? remote.messages : [];
      const remoteStats = remote.stats || { pokes: 0, hearts: 0 };

      if (silentInit) {
        messages = mergeMessages(remoteMsgs, []);
        if (!messages.length) messages = [...(chatCfg.initialMessages || [])];
        seenIds = new Set(messages.map((m) => m.id));
        stats = remoteStats;
        saveLocalChatStore();
        renderMessages();
        updateStatsUI();
      } else {
        const newOnes = remoteMsgs.filter((m) => m && m.id && !seenIds.has(m.id));
        newOnes.forEach((m) => handleIncomingMessage(m, remoteStats, true, false));
        if (!newOnes.length && remoteStats) {
          stats = remoteStats;
          updateStatsUI();
        }
      }

      if (remote.shared && Object.keys(remote.shared).length) {
        sharedCache = remote.shared;
        if (typeof window.applyRemoteSharedState === "function") {
          window.applyRemoteSharedState(remote.shared);
        }
      }
      setSyncStatus("gist");
    } catch (_) {
      // 网络波动时静默等待下一次轮询
    } finally {
      gistBusy = false;
    }
  }

  async function pushToGist({ newMsg = null, sharedPatch = null }) {
    if (!gistConfig) return;
    try {
      const remote = await fetchGistData(gistConfig);
      const mergedMsgs = mergeMessages(remote.messages || [], newMsg ? [newMsg] : messages);
      const nextStats = {
        pokes: Math.max((remote.stats && remote.stats.pokes) || 0, stats.pokes || 0),
        hearts: Math.max((remote.stats && remote.stats.hearts) || 0, stats.hearts || 0)
      };
      const nextShared = { ...(remote.shared || {}), ...(sharedPatch || {}) };
      sharedCache = nextShared;

      await patchGistData(gistConfig, {
        messages: mergedMsgs,
        stats: nextStats,
        shared: nextShared
      });
      stats = nextStats;
      updateStatsUI();
    } catch (_) {
      if (typeof window.showToast === "function") {
        window.showToast("云端保存稍有延迟，稍后会自动重试 ☁️");
      }
    }
  }

  function startGistPolling() {
    stopGistPolling();
    syncMode = "gist";
    setSyncStatus("gist");
    pullFromGist(true);
    gistPollTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        pullFromGist(false);
      }
    }, 5000);
  }

  function stopGistPolling() {
    if (gistPollTimer) {
      clearInterval(gistPollTimer);
      gistPollTimer = null;
    }
  }

  function initCloudSyncUI() {
    const form = document.getElementById("cloudSyncForm");
    const tokenInput = document.getElementById("gistTokenInput");
    const gistIdInput = document.getElementById("gistIdInput");
    const copyBtn = document.getElementById("copySyncCodeBtn");
    const disconnectBtn = document.getElementById("disconnectCloudBtn");
    const msgEl = document.getElementById("cloudSyncMsg");
    const connectBtn = document.getElementById("cloudConnectBtn");
    if (!form) return;

    function refreshCloudFormUI() {
      if (gistConfig) {
        tokenInput.value = gistConfig.token;
        gistIdInput.value = gistConfig.gistId;
        copyBtn.hidden = false;
        disconnectBtn.hidden = false;
        msgEl.textContent = "✅ 已连接 GitHub 私密云存档！点击「复制同步码发给 TA」即可一键配置另一台电脑。";
      } else {
        copyBtn.hidden = true;
        disconnectBtn.hidden = true;
        msgEl.textContent = syncMode === "server" ? "当前已自动连接本地/服务器后端，无需额外配置。" : "尚未配置云同步（当前仅在当前浏览器保存）。";
      }
    }

    // 支持直接粘贴另一半发来的同步配置码（PIGKING_SYNC::...）
    tokenInput.addEventListener("input", () => {
      const val = tokenInput.value.trim();
      if (val.startsWith("PIGKING_SYNC::")) {
        try {
          const decoded = JSON.parse(atob(val.replace("PIGKING_SYNC::", "")));
          if (decoded.token && decoded.gistId) {
            tokenInput.value = decoded.token;
            gistIdInput.value = decoded.gistId;
            msgEl.textContent = "✨ 已识别同步配置码，点击「保存并开启云同步」立即连通！";
          }
        } catch (_) {}
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      let token = tokenInput.value.trim();
      let gistId = gistIdInput.value.trim();

      if (token.startsWith("PIGKING_SYNC::")) {
        try {
          const decoded = JSON.parse(atob(token.replace("PIGKING_SYNC::", "")));
          token = decoded.token || "";
          gistId = decoded.gistId || "";
        } catch (_) {}
      }

      if (!token) {
        msgEl.textContent = "请先填入 GitHub Token 或同步配置码哦～";
        return;
      }

      connectBtn.disabled = true;
      connectBtn.textContent = "正在连接云端...";
      msgEl.textContent = "正在验证 GitHub 云存档，请稍候...";

      try {
        if (!gistId) {
          gistId = await createPrivateGist(token);
        } else {
          await fetchGistData({ token, gistId });
        }
        saveGistConfig({ token, gistId });
        refreshCloudFormUI();
        startGistPolling();
        if (typeof window.showToast === "function") {
          window.showToast("☁️ GitHub 云端同步已开启！两台电脑现在可以永久互聊啦");
        }
      } catch (err) {
        msgEl.textContent = `❌ ${err.message || "连接失败，请检查 Token 权限或网络"}`;
      } finally {
        connectBtn.disabled = false;
        connectBtn.textContent = "☁️ 保存并开启云同步";
      }
    });

    copyBtn.addEventListener("click", async () => {
      if (!gistConfig) return;
      const code = "PIGKING_SYNC::" + btoa(JSON.stringify(gistConfig));
      try {
        await navigator.clipboard.writeText(code);
        if (typeof window.showToast === "function") {
          window.showToast("已复制同步配置码！发给另一半粘贴到设置里即可连通 💌");
        }
      } catch (_) {
        window.prompt("复制下面这串同步配置码发给另一半：", code);
      }
    });

    disconnectBtn.addEventListener("click", () => {
      stopGistPolling();
      saveGistConfig(null);
      tokenInput.value = "";
      gistIdInput.value = "";
      syncMode = "local";
      setSyncStatus("local");
      refreshCloudFormUI();
      if (typeof window.showToast === "function") window.showToast("已断开云端同步");
    });

    refreshCloudFormUI();
  }

  /* =========================================================
     8. 发送消息 & 互动动作
     ========================================================= */
  async function sendPayload(type, text) {
    const me = USERS[currentUser];
    const msg = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      sender: currentUser,
      senderName: me.full,
      text,
      time: formatNowTime(),
      ts: Date.now()
    };

    handleIncomingMessage(msg, null, false, false);

    if (syncMode === "server") {
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(msg)
        });
        if (res.ok) {
          const data = await res.json();
          if (data.stats) {
            stats = data.stats;
            updateStatsUI();
          }
        }
      } catch (_) {
        if (typeof window.showToast === "function") {
          window.showToast("网络开小差啦，请确认联机服务是否正在运行");
        }
      }
    } else if (syncMode === "gist" && gistConfig) {
      await pushToGist({ newMsg: msg });
    } else if (channel) {
      channel.postMessage({ kind: "chat", msg, stats });
    }
  }

  function sendPoke() {
    const me = USERS[currentUser];
    const partner = getPartner(currentUser);
    const list = chatCfg.pokeTemplates || ["{from} 轻轻戳了戳 {to} 👉"];
    const tpl = list[Math.floor(Math.random() * list.length)];
    const text = tpl.replace(/\{from\}/g, me.short).replace(/\{to\}/g, partner.short);
    sendPayload("poke", text);
  }

  function sendHeartRain() {
    const me = USERS[currentUser];
    const partner = getPartner(currentUser);
    const list = chatCfg.heartTemplates || ["{from} 向 {to} 发射了满屏爱心雨 💖"];
    const tpl = list[Math.floor(Math.random() * list.length)];
    const text = tpl.replace(/\{from\}/g, me.short).replace(/\{to\}/g, partner.short);
    sendPayload("heart", text);
  }

  function sendHug() {
    const me = USERS[currentUser];
    const partner = getPartner(currentUser);
    sendPayload("hug", `${me.short} 给了 ${partner.short} 一个超级温暖的熊抱充电 🫂✨`);
  }

  /* =========================================================
     9. 自动探测后端模式 / GitHub 云模式 / 本地模式
     ========================================================= */
  async function connectSyncEngine() {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const ping = await fetch("/api/ping", { cache: "no-store" });
        if (ping.ok) {
          const pingData = await ping.json();
          if (pingData && pingData.ok) {
            syncMode = "server";
            setSyncStatus("server", pingData.onlineCount || 1);
            const res = await fetch("/api/data", { cache: "no-store" });
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data.messages)) {
                messages = data.messages.length ? data.messages : [...(chatCfg.initialMessages || [])];
                seenIds = new Set(messages.map((m) => m.id));
              }
              if (data.stats) stats = data.stats;
              renderMessages();
              updateStatsUI();
              if (data.shared && typeof window.applyRemoteSharedState === "function") {
                window.applyRemoteSharedState(data.shared);
              }
            }
            startSSE();
            return;
          }
        }
      } catch (_) {}
    }

    if (gistConfig) {
      startGistPolling();
      return;
    }

    syncMode = "local";
    setSyncStatus("local");
    setupBroadcastFallback();
  }

  function startSSE() {
    if (eventSource) eventSource.close();
    eventSource = new EventSource("/api/events");
    eventSource.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        if (payload.kind === "chat" && payload.msg) {
          handleIncomingMessage(payload.msg, payload.stats, true, false);
        } else if (payload.kind === "presence") {
          setSyncStatus("server", payload.onlineCount || 1);
        } else if (payload.kind === "shared" && payload.shared) {
          if (typeof window.applyRemoteSharedState === "function") {
            window.applyRemoteSharedState(payload.shared);
          }
        }
      } catch (_) {}
    };
    eventSource.onerror = () => setSyncStatus("local");
  }

  function setupBroadcastFallback() {
    if (typeof BroadcastChannel === "undefined") return;
    channel = new BroadcastChannel("lovepig_live_sync");
    channel.onmessage = (ev) => {
      const data = ev.data || {};
      if (data.kind === "chat" && data.msg) {
        handleIncomingMessage(data.msg, data.stats, true, false);
      }
    };
  }

  window.pushSharedStateToServer = async function (sharedPatch) {
    if (syncMode === "server") {
      try {
        await fetch("/api/shared", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sharedPatch)
        });
      } catch (_) {}
    } else if (syncMode === "gist" && gistConfig) {
      await pushToGist({ sharedPatch });
    }
  };

  /* =========================================================
     10. 绑定 UI 事件
     ========================================================= */
  function initChatWidget() {
    const toggleBtn = document.getElementById("chatToggleBtn");
    const chatWin = document.getElementById("chatWindow");
    const closeBtn = document.getElementById("chatCloseBtn");
    const soundBtn = document.getElementById("chatSoundBtn");
    const switchBtn = document.getElementById("chatSwitchUserBtn");
    const navChip = document.getElementById("navIdentityChip");
    const syncPill = document.getElementById("syncStatusPill");
    const form = document.getElementById("chatForm");
    const input = document.getElementById("chatInput");
    const emojiBar = document.getElementById("chatEmojiBar");

    const quickPoke = document.getElementById("quickPokeBtn");
    const quickHeart = document.getElementById("quickHeartBtn");
    const chatPoke = document.getElementById("chatPokeBtn");
    const chatHeart = document.getElementById("chatHeartBtn");
    const chatHug = document.getElementById("chatHugBtn");

    function setChatOpen(open) {
      chatOpen = open;
      if (chatWin) chatWin.hidden = !open;
      if (open) {
        unreadCount = 0;
        updateUnreadUI();
        renderMessages();
        setTimeout(() => input && input.focus(), 60);
      }
    }

    if (toggleBtn) toggleBtn.addEventListener("click", () => setChatOpen(!chatOpen));
    if (closeBtn) closeBtn.addEventListener("click", () => setChatOpen(false));

    // 点击“本地模式 · 点此配云同步”直接打开设置弹窗
    if (syncPill) {
      syncPill.style.cursor = "pointer";
      syncPill.addEventListener("click", () => {
        const settingsBtn = document.getElementById("settingsBtn");
        if (settingsBtn) settingsBtn.click();
      });
    }

    if (soundBtn) {
      soundBtn.classList.toggle("muted", !soundEnabled);
      soundBtn.textContent = soundEnabled ? "🔔" : "🔕";
      soundBtn.addEventListener("click", () => {
        soundEnabled = !soundEnabled;
        localStorage.setItem(SOUND_KEY, String(soundEnabled));
        soundBtn.classList.toggle("muted", !soundEnabled);
        soundBtn.textContent = soundEnabled ? "🔔" : "🔕";
        if (typeof window.showToast === "function") {
          window.showToast(soundEnabled ? "已开启消息与戳一戳提示音 🔔" : "已静音互动提示音 🔕");
        }
      });
    }

    function flipUser() {
      setCurrentUser(currentUser === "lxf" ? "zx" : "lxf", true);
    }
    if (switchBtn) switchBtn.addEventListener("click", flipUser);
    if (navChip) navChip.addEventListener("click", flipUser);

    if (quickPoke) quickPoke.addEventListener("click", sendPoke);
    if (quickHeart) quickHeart.addEventListener("click", sendHeartRain);
    if (chatPoke) chatPoke.addEventListener("click", sendPoke);
    if (chatHeart) chatHeart.addEventListener("click", sendHeartRain);
    if (chatHug) chatHug.addEventListener("click", sendHug);

    if (emojiBar && input) {
      emojiBar.querySelectorAll("button[data-emoji]").forEach((btn) => {
        btn.addEventListener("click", () => {
          input.value += btn.dataset.emoji;
          input.focus();
        });
      });
    }

    if (form && input) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        input.value = "";
        sendPayload("text", text);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadLocalChatStore();
    initLoveGate();
    initChatWidget();
    syncIdentityUI();
    updateStatsUI();
    connectSyncEngine().then(() => {
      initCloudSyncUI();
    });
  });
})();
