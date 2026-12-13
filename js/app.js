/**
 * lxf ♥ zx 浪漫情侣网站主交互脚本
 * 包含：氛围画布（樱花/星夜）、日夜主题切换、恋爱计时器、纪念日倒计时、
 * 光影相册与灯箱（含本地照片预览）、时光事件轴、心愿清单、足迹地图、情书与悄悄话墙
 */
(function () {
  const STORAGE_KEY = "lovepig_lxf_zx_state_v1";
  const baseCfg = window.LOVE_CONFIG;

  // 加载本地持久化的增量数据
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {};
  }

  function saveState(patch) {
    const cur = loadState();
    const next = { ...cur, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
    if (typeof window.pushSharedStateToServer === "function") {
      const sharedPatch = {};
      if ("startDate" in patch) sharedPatch.startDate = patch.startDate;
      if ("timeline" in patch) sharedPatch.timeline = patch.timeline;
      if ("wishes" in patch) sharedPatch.wishes = patch.wishes;
      if ("notes" in patch) sharedPatch.notes = patch.notes;
      if (Object.keys(sharedPatch).length) {
        window.pushSharedStateToServer(sharedPatch);
      }
    }
    return next;
  }

  let userState = loadState();
  let startDateStr = userState.startDate || baseCfg.couple.startDate;
  let photos = [...baseCfg.photos, ...(userState.extraPhotos || [])];
  let timeline = userState.timeline || [...baseCfg.timeline];
  let wishes = userState.wishes || [...baseCfg.wishes];
  let notes = userState.notes || [...baseCfg.notes];

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* =========================================================
     全局小工具：Toast 提示 & 心动粒子特效
     ========================================================= */
  function showToast(msg) {
    const wrap = document.getElementById("toastContainer");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(20px)";
      el.style.transition = "all 0.3s ease";
      setTimeout(() => el.remove(), 320);
    }, 2600);
  }
  window.showToast = showToast;

  function spawnHeartBurst(x, y, count = 10) {
    const symbols = ["♥", "💖", "✨", "🌸", "💘"];
    for (let i = 0; i < count; i++) {
      const span = document.createElement("span");
      span.className = "burst-heart";
      span.textContent = symbols[Math.floor(Math.random() * symbols.length)];
      const dx = (Math.random() - 0.5) * 140;
      span.style.left = `${x + (Math.random() - 0.5) * 24}px`;
      span.style.top = `${y + (Math.random() - 0.5) * 24}px`;
      span.style.setProperty("--dx", `${dx}px`);
      span.style.color = i % 2 === 0 ? "#d96b78" : "#c9a063";
      document.body.appendChild(span);
      setTimeout(() => span.remove(), 1150);
    }
  }
  window.spawnHeartBurst = spawnHeartBurst;

  /* =========================================================
     1. 氛围画布（日间：飘落樱花花瓣 ｜ 夜间：闪烁浪漫星海）
     ========================================================= */
  let petalsEnabled = userState.petals !== false;

  function initAmbientCanvas() {
    const canvas = document.getElementById("ambientCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);

    window.addEventListener("resize", () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    });

    const particles = Array.from({ length: 34 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      size: 4 + Math.random() * 6,
      vx: -0.4 + Math.random() * 0.9,
      vy: 0.45 + Math.random() * 0.85,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.03,
      alpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2
    }));

    function draw() {
      ctx.clearRect(0, 0, w, h);
      if (petalsEnabled) {
        const isNight = document.documentElement.getAttribute("data-theme") === "night";
        particles.forEach((p) => {
          if (isNight) {
            // 星夜微光模式：温柔闪烁的星点
            p.phase += 0.025;
            const twinkle = 0.25 + (Math.sin(p.phase) + 1) * 0.35;
            p.y -= p.vy * 0.18;
            if (p.y < -10) {
              p.y = h + 10;
              p.x = Math.random() * w;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.26, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 224, 182, ${twinkle})`;
            ctx.fill();
          } else {
            // 暖阳樱粉模式：轻柔飘落的樱花花瓣
            p.x += p.vx + Math.sin(p.y * 0.01) * 0.35;
            p.y += p.vy;
            p.rot += p.vrot;
            if (p.y > h + 20) {
              p.y = -15;
              p.x = Math.random() * w;
            }
            if (p.x > w + 20) p.x = -20;
            if (p.x < -20) p.x = w + 20;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.beginPath();
            ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(235, 148, 165, ${p.alpha * 0.65})`;
            ctx.fill();
            ctx.restore();
          }
        });
      }
      requestAnimationFrame(draw);
    }

    draw();

    const toggleBtn = document.getElementById("petalsToggle");
    if (toggleBtn) {
      toggleBtn.classList.toggle("off", !petalsEnabled);
      toggleBtn.addEventListener("click", () => {
        petalsEnabled = !petalsEnabled;
        toggleBtn.classList.toggle("off", !petalsEnabled);
        saveState({ petals: petalsEnabled });
        showToast(petalsEnabled ? "已开启浪漫飘落特效 🌸" : "已关闭背景特效");
      });
    }
  }

  /* =========================================================
     2. 主题切换 & 导航栏交互 & 滚动渐显
     ========================================================= */
  function initThemeAndNav() {
    const themeBtn = document.getElementById("themeToggle");
    const savedTheme = userState.theme || "day";
    applyTheme(savedTheme);

    function applyTheme(mode) {
      document.documentElement.setAttribute("data-theme", mode);
      if (themeBtn) themeBtn.textContent = mode === "night" ? "☀️" : "🌙";
    }

    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "night" ? "day" : "night";
        applyTheme(next);
        saveState({ theme: next });
        showToast(next === "night" ? "已切换至「星夜微光」模式 🌙" : "已切换至「暖阳樱粉」模式 🌸");
      });
    }

    // 移动端汉堡菜单
    const burger = document.getElementById("hamburgerBtn");
    const navLinks = document.getElementById("navLinks");
    if (burger && navLinks) {
      burger.addEventListener("click", () => {
        const open = navLinks.classList.toggle("open");
        burger.setAttribute("aria-expanded", String(open));
      });
      navLinks.querySelectorAll("a").forEach((a) => {
        a.addEventListener("click", () => navLinks.classList.remove("open"));
      });
    }

    // 滚动阴影与导航高亮
    const navbar = document.getElementById("navbar");
    const sections = document.querySelectorAll("main section[id]");
    window.addEventListener("scroll", () => {
      if (navbar) navbar.classList.toggle("scrolled", window.scrollY > 24);
      let current = "";
      sections.forEach((sec) => {
        if (window.scrollY >= sec.offsetTop - 160) current = sec.id;
      });
      document.querySelectorAll(".nav-link").forEach((link) => {
        link.classList.toggle("active", link.getAttribute("href") === `#${current}`);
      });
    });

    // Scroll Reveal
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));

    // Hero 爱心彩蛋点击
    const heroHeart = document.getElementById("heroHeartBtn");
    if (heroHeart) {
      heroHeart.addEventListener("click", (e) => {
        const rect = heroHeart.getBoundingClientRect();
        spawnHeartBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, 14);
        showToast("已向对方发送一枚满载爱意的心动信号 ♥");
      });
    }
  }

  /* =========================================================
     3. 恋爱实时计时器 & 每日情话盲盒
     ========================================================= */
  function initHeroTimerAndQuotes() {
    const tDays = document.getElementById("tDays");
    const tHours = document.getElementById("tHours");
    const tMinutes = document.getElementById("tMinutes");
    const tSeconds = document.getElementById("tSeconds");
    const sinceText = document.getElementById("timerSinceText");
    const subtitle = document.getElementById("heroSubtitle");
    const footerNote = document.getElementById("footerNote");

    if (subtitle && baseCfg.couple.heroSubtitle) subtitle.textContent = baseCfg.couple.heroSubtitle;
    if (footerNote && baseCfg.couple.footerNote) footerNote.textContent = baseCfg.couple.footerNote;

    function updateTimer() {
      const start = new Date(startDateStr);
      const now = new Date();
      let diff = Math.max(0, now - start);

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      diff -= days * 86400000;
      const hours = Math.floor(diff / 3600000);
      diff -= hours * 3600000;
      const minutes = Math.floor(diff / 60000);
      diff -= minutes * 60000;
      const seconds = Math.floor(diff / 1000);

      if (tDays) tDays.textContent = String(days);
      if (tHours) tHours.textContent = String(hours).padStart(2, "0");
      if (tMinutes) tMinutes.textContent = String(minutes).padStart(2, "0");
      if (tSeconds) tSeconds.textContent = String(seconds).padStart(2, "0");

      if (sinceText && !isNaN(start.getTime())) {
        sinceText.textContent = `始于 ${start.getFullYear()} 年 ${start.getMonth() + 1} 月 ${start.getDate()} 日 · 每一秒都算数`;
      }

      // 同步计算下一个百天里程碑
      const nextHundredEl = document.getElementById("nextHundredHint");
      if (nextHundredEl) {
        const nextMilestone = (Math.floor(days / 100) + 1) * 100;
        const remain = nextMilestone - days;
        nextHundredEl.textContent = `距离在一起第 ${nextMilestone} 天还有 ${remain} 天 ✨`;
      }
    }

    updateTimer();
    setInterval(updateTimer, 1000);

    // 每日情话盲盒
    const quoteEl = document.getElementById("dailyQuote");
    const nextQuoteBtn = document.getElementById("nextQuoteBtn");
    const quotes = baseCfg.loveQuotes || [];
    let qIdx = new Date().getDate() % Math.max(1, quotes.length);

    function showQuote() {
      if (!quoteEl || !quotes.length) return;
      quoteEl.style.opacity = "0";
      setTimeout(() => {
        quoteEl.textContent = quotes[qIdx];
        quoteEl.style.transition = "opacity 0.35s ease";
        quoteEl.style.opacity = "1";
      }, 150);
    }

    showQuote();
    if (nextQuoteBtn) {
      nextQuoteBtn.addEventListener("click", () => {
        qIdx = (qIdx + 1) % quotes.length;
        showQuote();
      });
    }

    window.refreshTimerDisplay = updateTimer;
  }

  /* =========================================================
     4. 恋爱档案与纪念日倒计时
     ========================================================= */
  function renderCoupleAndAnniversaries() {
    const cardsEl = document.getElementById("coupleCards");
    const annivEl = document.getElementById("anniversaryGrid");
    const { personA, personB } = baseCfg.couple;

    function profileHTML(p) {
      const avatarContent = p.avatar
        ? `<img src="${p.avatar}" alt="${p.name} 的头像" />`
        : `<span title="后续可在 js/data.js 中配置真实头像">${p.avatarEmoji || "♥"}</span>`;
      return `
        <article class="profile-card glass-card reveal visible">
          <div class="avatar-frame">
            <div class="avatar-inner">${avatarContent}</div>
          </div>
          <h3 class="profile-name">${p.name}</h3>
          <div class="profile-nick">${p.nickname} · ${p.role}</div>
          <p class="profile-bio">“${p.bio}”</p>
          <div class="profile-tags">
            ${(p.tags || []).map((t) => `<span class="tag-chip"># ${t}</span>`).join("")}
          </div>
        </article>
      `;
    }

    if (cardsEl) {
      cardsEl.innerHTML = `
        ${profileHTML(personA)}
        <div class="couple-bridge">
          <div class="bridge-ring">♥</div>
          <span class="bridge-text">双向奔赴</span>
        </div>
        ${profileHTML(personB)}
      `;
    }

    if (annivEl) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // 农历生日 2025-2035 精确公历对照表（兜底保障）
      const LUNAR_FALLBACK_MAP = {
        "05-18": [
          "2025-06-13", "2026-07-02", "2027-06-22", "2028-06-10",
          "2029-06-29", "2030-06-18", "2031-07-07", "2032-06-25",
          "2033-06-14", "2034-07-03", "2035-06-23"
        ],
        "01-24": [
          "2025-02-21", "2026-03-12", "2027-03-01", "2028-02-18",
          "2029-03-08", "2030-02-26", "2031-02-15", "2032-03-05",
          "2033-02-23", "2034-03-14", "2035-03-03"
        ]
      };

      function getNextLunarDate(lunarMonth, lunarDay, fromDate) {
        // 优先使用浏览器内置中国农历算法（ICU en-u-ca-chinese），支持任意年份
        try {
          const fmt = new Intl.DateTimeFormat("en-u-ca-chinese", {
            month: "numeric",
            day: "numeric"
          });
          for (let offset = 0; offset <= 390; offset++) {
            const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate() + offset);
            const parts = fmt.formatToParts(d);
            const mPart = (parts.find((p) => p.type === "month") || {}).value || "";
            const dPart = (parts.find((p) => p.type === "day") || {}).value || "";
            if (mPart === String(lunarMonth) && Number(dPart) === lunarDay) {
              return d;
            }
          }
        } catch (_) {}

        // 若极旧环境不支持中国农历 Intl，使用精确对照表兜底
        const key = `${String(lunarMonth).padStart(2, "0")}-${String(lunarDay).padStart(2, "0")}`;
        const list = LUNAR_FALLBACK_MAP[key];
        if (list) {
          for (const iso of list) {
            const [y, m, d] = iso.split("-").map(Number);
            const dt = new Date(y, m - 1, d);
            if (dt >= fromDate) return dt;
          }
        }
        return new Date(fromDate.getFullYear(), lunarMonth - 1, lunarDay);
      }

      const items = (baseCfg.anniversaries || []).map((a) => {
        const [mm, dd] = a.date.split("-").map(Number);
        let target;
        let formatted;

        if (a.calendar === "lunar") {
          target = getNextLunarDate(mm, dd, today);
          const solarStr = `公历${target.getMonth() + 1}月${target.getDate()}日`;
          formatted = `${a.lunarLabel || `农历${mm}月${dd}`} · ${solarStr}`;
        } else {
          target = new Date(today.getFullYear(), mm - 1, dd);
          if (target < today) {
            target = new Date(today.getFullYear() + 1, mm - 1, dd);
          }
          formatted = `${mm}月${dd}日`;
        }

        const diffDays = Math.round((target - today) / 86400000);
        return { ...a, diffDays, formatted };
      });

      items.sort((a, b) => a.diffDays - b.diffDays);

      annivEl.innerHTML = items
        .map(
          (item) => `
            <div class="anniv-item">
              <div class="anniv-top">
                <span class="anniv-icon">${item.icon}</span>
                <span class="anniv-days">${item.diffDays === 0 ? "就是今天 🎉" : `还有 ${item.diffDays} 天`}</span>
              </div>
              <div class="anniv-title">${item.title}（${item.formatted}）</div>
              <div class="anniv-note">${item.note}</div>
            </div>
          `
        )
        .join("");
    }
  }

  /* =========================================================
     5. 光影相册墙 + 灯箱 + 本地即时上传预览
     ========================================================= */
  function initGallery() {
    const filtersEl = document.getElementById("galleryFilters");
    const gridEl = document.getElementById("galleryGrid");
    const uploadInput = document.getElementById("photoUploadInput");
    const lbModal = document.getElementById("lightboxModal");
    const lbBody = document.getElementById("lightboxBody");
    const lbCaption = document.getElementById("lightboxCaption");
    const lbPrev = document.getElementById("lbPrev");
    const lbNext = document.getElementById("lbNext");
    const closeLb = document.getElementById("closeLightbox");
    if (!gridEl) return;

    let activeCat = "全部回忆";
    let filteredPhotos = [...photos];
    let currentLbIndex = 0;

    function getCategories() {
      const set = new Set(["全部回忆"]);
      photos.forEach((p) => set.add(p.category || "日常碎碎念"));
      return Array.from(set);
    }

    function renderFilters() {
      const cats = getCategories();
      filtersEl.innerHTML = cats
        .map((c) => `<button class="pill ${c === activeCat ? "active" : ""}" data-cat="${c}">${c}</button>`)
        .join("");
      filtersEl.querySelectorAll(".pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeCat = btn.dataset.cat;
          renderFilters();
          renderGrid();
        });
      });
    }

    function photoVisualHTML(p) {
      if (p.src) {
        return `<img src="${p.src}" alt="${p.title}" loading="lazy" />`;
      }
      const theme = p.placeholderTheme || "rose";
      return `
        <div class="photo-placeholder ph-${theme}">
          <span class="ph-badge">相框预留 · ${p.id}</span>
          <div class="ph-center">
            <span class="ph-icon">📷</span>
            <div class="ph-hint">等待放入你们的浪漫合照</div>
          </div>
          <span style="font-size:0.74rem;opacity:0.85">${p.location || "lxf ♥ zx"}</span>
        </div>
      `;
    }

    function renderGrid() {
      filteredPhotos = activeCat === "全部回忆" ? photos : photos.filter((p) => p.category === activeCat);
      gridEl.innerHTML = filteredPhotos
        .map(
          (p, idx) => `
            <article class="polaroid-card" data-idx="${idx}">
              <div class="polaroid-media">${photoVisualHTML(p)}</div>
              <div class="polaroid-meta">
                <div class="polaroid-top">
                  <h3 class="polaroid-title">${p.title}</h3>
                  <span class="polaroid-date">${p.date}</span>
                </div>
                <p class="polaroid-caption">${p.caption}</p>
                <div class="polaroid-foot">
                  <span>📍 ${p.location || "某处心动瞬间"}</span>
                  <span>#${p.category}</span>
                </div>
              </div>
            </article>
          `
        )
        .join("");

      gridEl.querySelectorAll(".polaroid-card").forEach((card) => {
        card.addEventListener("click", () => openLightbox(Number(card.dataset.idx)));
      });
    }

    function openLightbox(idx) {
      currentLbIndex = idx;
      const p = filteredPhotos[currentLbIndex];
      if (!p) return;
      lbBody.innerHTML = photoVisualHTML(p);
      lbCaption.innerHTML = `
        <h4>${p.title} · <span style="color:var(--gold)">${p.date}</span></h4>
        <p>${p.caption}（📍 ${p.location || "我们的专属记忆"}）</p>
      `;
      lbModal.hidden = false;
    }

    function stepLightbox(dir) {
      if (!filteredPhotos.length) return;
      currentLbIndex = (currentLbIndex + dir + filteredPhotos.length) % filteredPhotos.length;
      openLightbox(currentLbIndex);
    }

    if (closeLb) closeLb.addEventListener("click", () => (lbModal.hidden = true));
    if (lbPrev) lbPrev.addEventListener("click", () => stepLightbox(-1));
    if (lbNext) lbNext.addEventListener("click", () => stepLightbox(1));
    if (lbModal) {
      lbModal.addEventListener("click", (e) => {
        if (e.target === lbModal) lbModal.hidden = true;
      });
    }
    document.addEventListener("keydown", (e) => {
      if (!lbModal || lbModal.hidden) return;
      if (e.key === "Escape") lbModal.hidden = true;
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    });

    // 支持本地临时选择照片即时预览
    if (uploadInput) {
      uploadInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const today = new Date();
          const dateLabel = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, "0")}.${String(today.getDate()).padStart(2, "0")}`;
          const newPhoto = {
            id: `local-${Date.now()}`,
            title: file.name.replace(/\.[^.]+$/, "").slice(0, 18) || "新上传的瞬间",
            date: dateLabel,
            location: "刚刚定格的画面",
            category: "日常碎碎念",
            caption: "本地预览照片，后续放进 assets/photos/ 即可永久展示 ♥",
            src: reader.result
          };
          photos.unshift(newPhoto);
          activeCat = "全部回忆";
          renderFilters();
          renderGrid();
          showToast("照片已添加到相册预览啦 📷");
        };
        reader.readAsDataURL(file);
        uploadInput.value = "";
      });
    }

    renderFilters();
    renderGrid();
  }

  /* =========================================================
     6. 时光事件轴 + 新增事件弹窗
     ========================================================= */
  function initTimeline() {
    const listEl = document.getElementById("timelineList");
    const openBtn = document.getElementById("openAddEventBtn");
    const modal = document.getElementById("eventModal");
    const closeBtn = document.getElementById("closeEventModal");
    const form = document.getElementById("addEventForm");
    if (!listEl) return;

    const moodMap = {
      心动时刻: "💘",
      旅行: "✈️",
      纪念日: "🎂",
      日常: "🌷",
      美食: "🍲"
    };

    function render() {
      const sorted = [...timeline].sort((a, b) => (a.date > b.date ? 1 : -1));
      listEl.innerHTML = sorted
        .map(
          (evt) => `
            <div class="timeline-item">
              <div class="timeline-dot" aria-hidden="true">${evt.mood || "♥"}</div>
              <article class="timeline-card glass-card">
                <div class="timeline-card-head">
                  <span class="timeline-date">${evt.date}</span>
                  <span class="timeline-tag">${evt.tag || "回忆"}</span>
                </div>
                <h3>${escapeHTML(evt.title)}</h3>
                ${evt.location ? `<div class="timeline-loc">📍 ${escapeHTML(evt.location)}</div>` : ""}
                <p class="timeline-desc">${escapeHTML(evt.description)}</p>
              </article>
            </div>
          `
        )
        .join("");
    }

    if (openBtn && modal) {
      openBtn.addEventListener("click", () => {
        const dateInput = document.getElementById("evtDate");
        if (dateInput && !dateInput.value) {
          dateInput.value = new Date().toISOString().slice(0, 10);
        }
        modal.hidden = false;
      });
    }
    if (closeBtn && modal) closeBtn.addEventListener("click", () => (modal.hidden = true));
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.hidden = true;
      });
    }

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const tag = document.getElementById("evtTag").value;
        const newEvt = {
          id: `evt-${Date.now()}`,
          date: document.getElementById("evtDate").value,
          title: document.getElementById("evtTitle").value.trim(),
          location: document.getElementById("evtLocation").value.trim(),
          tag,
          mood: moodMap[tag] || "✨",
          description: document.getElementById("evtDesc").value.trim()
        };
        timeline.push(newEvt);
        saveState({ timeline });
        render();
        form.reset();
        modal.hidden = true;
        showToast("已记录到你们的时光轴里啦 ✨");
      });
    }

    render();
    window.renderTimelineList = render;
  }

  /* =========================================================
     7. 恋爱心愿清单（100 件小事）
     ========================================================= */
  function initWishes() {
    const grid = document.getElementById("wishGrid");
    const progressText = document.getElementById("wishProgressText");
    const percentText = document.getElementById("wishPercentText");
    const progressFill = document.getElementById("wishProgressFill");
    const filterBtns = document.querySelectorAll("[data-wish-filter]");
    const form = document.getElementById("wishAddForm");
    const input = document.getElementById("wishInput");
    const catSelect = document.getElementById("wishCategory");
    if (!grid) return;

    let filter = "all";

    function render() {
      const doneCount = wishes.filter((w) => w.done).length;
      const total = wishes.length;
      const pct = total ? Math.round((doneCount / total) * 100) : 0;

      progressText.textContent = `已点亮 ${doneCount} / ${total} 件小事`;
      percentText.textContent = `${pct}%`;
      progressFill.style.width = `${pct}%`;

      const list = wishes.filter((w) => {
        if (filter === "done") return w.done;
        if (filter === "todo") return !w.done;
        return true;
      });

      grid.innerHTML = list
        .map(
          (w) => `
            <li class="wish-item ${w.done ? "done" : ""}" data-id="${w.id}">
              <span class="wish-check">${w.done ? "✓" : ""}</span>
              <span class="wish-text">${escapeHTML(w.text)}</span>
              <span class="wish-cat">${escapeHTML(w.category)}</span>
            </li>
          `
        )
        .join("");

      grid.querySelectorAll(".wish-item").forEach((li) => {
        li.addEventListener("click", (e) => {
          const item = wishes.find((w) => w.id === li.dataset.id);
          if (!item) return;
          item.done = !item.done;
          saveState({ wishes });
          if (item.done) {
            spawnHeartBurst(e.clientX, e.clientY, 10);
            showToast(`恭喜点亮心愿：「${item.text}」 ✨`);
          }
          render();
        });
      });
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        filter = btn.dataset.wishFilter;
        filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        wishes.unshift({
          id: `w-${Date.now()}`,
          text,
          category: catSelect.value,
          done: false
        });
        saveState({ wishes });
        input.value = "";
        render();
        showToast("新心愿已加入恋爱清单 💫");
      });
    }

    render();
    window.renderWishList = render;
  }

  /* =========================================================
     8. 浪漫足迹与心愿地图
     ========================================================= */
  function initFootprints() {
    const pinsEl = document.getElementById("mapPins");
    const detailEl = document.getElementById("footprintDetail");
    const routePath = document.getElementById("footprintRoutePath");
    const footprints = baseCfg.footprints || [];
    if (!pinsEl || !detailEl || !footprints.length) return;

    let selectedIndex = 0;

    // 绘制浪漫虚线连线
    if (routePath && footprints.length > 1) {
      const pts = footprints.map((f) => `${(f.x / 100) * 800} ${(f.y / 100) * 500}`);
      routePath.setAttribute("d", `M ${pts.join(" L ")}`);
    }

    function render() {
      pinsEl.innerHTML = footprints
        .map(
          (f, i) => `
            <button class="map-pin ${f.status} ${i === selectedIndex ? "active" : ""}" style="left:${f.x}%;top:${f.y}%" data-idx="${i}">
              <span class="pin-dot"></span>
              <span class="pin-label">${f.city}</span>
            </button>
          `
        )
        .join("");

      pinsEl.querySelectorAll(".map-pin").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedIndex = Number(btn.dataset.idx);
          render();
        });
      });

      const cur = footprints[selectedIndex];
      const visitedCount = footprints.filter((f) => f.status === "visited").length;
      const dreamCount = footprints.length - visitedCount;

      detailEl.innerHTML = `
        <div>
          <span class="fp-status ${cur.status}">${cur.status === "visited" ? "♥ 已携手打卡" : "✦ 约定想去的目的地"}</span>
          <h3 class="fp-city">${cur.city}</h3>
          <div class="fp-date">${cur.date}</div>
          <p class="fp-note">${cur.note}</p>
        </div>
        <div>
          <div class="muted-text" style="margin-bottom:10px">已点亮 <strong>${visitedCount}</strong> 城 · 还有 <strong>${dreamCount}</strong> 站待出发</div>
          <div class="fp-list-chips">
            ${footprints
              .map(
                (f, i) =>
                  `<button class="pill ${i === selectedIndex ? "active" : ""}" data-chip="${i}" style="padding:5px 12px;font-size:0.78rem">${f.city}</button>`
              )
              .join("")}
          </div>
        </div>
      `;

      detailEl.querySelectorAll("[data-chip]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedIndex = Number(btn.dataset.chip);
          render();
        });
      });
    }

    render();
  }

  /* =========================================================
     9. 时空情书信箱 & 悄悄话便利贴墙
     ========================================================= */
  function initLettersAndNotes() {
    const envelopesEl = document.getElementById("envelopesGrid");
    const letterModal = document.getElementById("letterModal");
    const closeLetterBtn = document.getElementById("closeLetterModal");
    const letters = baseCfg.letters || [];

    if (envelopesEl) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      envelopesEl.innerHTML = letters
        .map((l, idx) => {
          const isLocked = l.unlockDate && new Date(l.unlockDate) > today;
          return `
            <article class="envelope-card ${isLocked ? "locked" : ""}" data-idx="${idx}">
              <div class="envelope-top">
                <span class="wax-seal">${l.seal || "♥"}</span>
                <span class="envelope-route">${l.from} ➔ ${l.to}</span>
              </div>
              <h3 class="envelope-title">${l.title}</h3>
              <div class="envelope-date">写于 ${l.date}${isLocked ? ` · 解封日 ${l.unlockDate}` : ""}</div>
              <div class="envelope-action">${isLocked ? "🔒 时空胶囊封印中（点击查看）" : "💌 点击拆开火漆阅读 →"}</div>
            </article>
          `;
        })
        .join("");

      envelopesEl.querySelectorAll(".envelope-card").forEach((card) => {
        card.addEventListener("click", () => {
          const l = letters[Number(card.dataset.idx)];
          const isLocked = l.unlockDate && new Date(l.unlockDate) > today;
          if (isLocked) {
            const peek = window.confirm(`这封时空胶囊定于 ${l.unlockDate} 解封哦！确定要提前偷偷拆开预览吗？`);
            if (!peek) return;
          }
          document.getElementById("letterModalSeal").textContent = l.seal || "♥";
          document.getElementById("letterModalTitle").textContent = l.title;
          document.getElementById("letterModalMeta").textContent = `From ${l.from}  ·  To ${l.to}  ·  ${l.date}`;
          document.getElementById("letterModalBody").textContent = l.content;
          letterModal.hidden = false;
        });
      });
    }

    if (closeLetterBtn && letterModal) {
      closeLetterBtn.addEventListener("click", () => (letterModal.hidden = true));
      letterModal.addEventListener("click", (e) => {
        if (e.target === letterModal) letterModal.hidden = true;
      });
    }

    // 悄悄话便利贴墙
    const wall = document.getElementById("notesWall");
    const form = document.getElementById("noteForm");
    const textInput = document.getElementById("noteTextInput");
    if (!wall) return;

    function renderNotes() {
      wall.innerHTML = notes
        .map(
          (n) => `
            <article class="sticky-note note-${n.color || "rose"}">
              <p class="sticky-text">“${escapeHTML(n.text)}”</p>
              <div class="sticky-foot">
                <span>— ${escapeHTML(n.author)} ♥</span>
                <span>${escapeHTML(n.time)}</span>
              </div>
            </article>
          `
        )
        .join("");
    }

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = textInput.value.trim();
        if (!text) return;
        const author = form.querySelector('input[name="noteAuthor"]:checked').value;
        const color = form.querySelector('input[name="noteColor"]:checked').value;
        const now = new Date();
        const timeStr = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

        notes.unshift({
          id: `n-${Date.now()}`,
          author,
          color,
          time: timeStr,
          text
        });
        saveState({ notes });
        textInput.value = "";
        renderNotes();
        showToast(`${author} 贴上了一张新悄悄话 💌`);
      });
    }

    renderNotes();
    window.renderNotesWall = renderNotes;
  }

  /* =========================================================
     10. 设置与数据导出备份弹窗
     ========================================================= */
  function initSettingsModal() {
    const modal = document.getElementById("settingsModal");
    const openBtn = document.getElementById("settingsBtn");
    const editDateBtn = document.getElementById("editStartDateBtn");
    const closeBtn = document.getElementById("closeSettingsModal");
    const form = document.getElementById("settingsForm");
    const startInput = document.getElementById("settingStartDate");
    const exportBtn = document.getElementById("exportDataBtn");
    const resetBtn = document.getElementById("resetDataBtn");

    function open() {
      if (startInput) startInput.value = startDateStr.slice(0, 16);
      modal.hidden = false;
    }

    if (openBtn) openBtn.addEventListener("click", open);
    if (editDateBtn) editDateBtn.addEventListener("click", open);
    if (closeBtn) closeBtn.addEventListener("click", () => (modal.hidden = true));
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.hidden = true;
      });
    }

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!startInput.value) return;
        startDateStr = startInput.value.length === 16 ? startInput.value + ":00" : startInput.value;
        saveState({ startDate: startDateStr });
        if (typeof window.refreshTimerDisplay === "function") window.refreshTimerDisplay();
        modal.hidden = true;
        showToast("恋爱纪念日起始时间已更新 ♥");
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const snapshot = {
          exportedAt: new Date().toISOString(),
          startDate: startDateStr,
          timeline,
          wishes,
          notes
        };
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `lxf-zx-memories-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast("已导出记忆备份 JSON 📥");
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (!window.confirm("确定要清除本地新增的数据并恢复初始模板吗？")) return;
        localStorage.removeItem(STORAGE_KEY);
        window.location.reload();
      });
    }
  }

  // 接收来自另一台电脑的共享数据更新（时光轴、心愿单、悄悄话、起始日期）
  window.applyRemoteSharedState = function (shared) {
    if (!shared) return;
    if (shared.startDate) {
      startDateStr = shared.startDate;
      if (typeof window.refreshTimerDisplay === "function") window.refreshTimerDisplay();
    }
    if (Array.isArray(shared.timeline)) {
      timeline = shared.timeline;
      if (typeof window.renderTimelineList === "function") window.renderTimelineList();
    }
    if (Array.isArray(shared.wishes)) {
      wishes = shared.wishes;
      if (typeof window.renderWishList === "function") window.renderWishList();
    }
    if (Array.isArray(shared.notes)) {
      notes = shared.notes;
      if (typeof window.renderNotesWall === "function") window.renderNotesWall();
    }
  };

  /* =========================================================
     启动全部模块
     ========================================================= */
  document.addEventListener("DOMContentLoaded", () => {
    initAmbientCanvas();
    initThemeAndNav();
    initHeroTimerAndQuotes();
    renderCoupleAndAnniversaries();
    initGallery();
    initTimeline();
    initWishes();
    initFootprints();
    initLettersAndNotes();
    initSettingsModal();
  });
})();
