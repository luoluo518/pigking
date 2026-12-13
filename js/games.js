/**
 * lxf ♥ zx 双人互动小游戏模块
 * 包含 4 款完整可玩小游戏：
 * 1. 灵魂默契考验（双人轮流作答 + 默契指数结算）
 * 2. 约会大转盘（Canvas 平滑动画 + 预设主题 + 自定义选项）
 * 3. 心跳记忆翻牌（16张浪漫卡牌 3D 翻牌配对）
 * 4. 浪漫抽签盲盒（真心话 / 大冒险 / 恋爱兑换券）
 */
(function () {
  const gamesCfg = (window.LOVE_CONFIG && window.LOVE_CONFIG.games) || {};
  const coupleCfg = (window.LOVE_CONFIG && window.LOVE_CONFIG.couple) || {
    personA: { name: "lxf" },
    personB: { name: "zx" }
  };
  const nameA = coupleCfg.personA.name || "lxf";
  const nameB = coupleCfg.personB.name || "zx";

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function burst(x, y, count = 10) {
    if (typeof window.spawnHeartBurst === "function") {
      window.spawnHeartBurst(x, y, count);
    }
  }

  /* =========================================================
     1. 灵魂默契考验 (Couple Quiz)
     ========================================================= */
  function initQuizGame() {
    const container = document.getElementById("quizContainer");
    if (!container) return;

    const questions = gamesCfg.quizQuestions || [];
    let state = {
      phase: "start", // start | p1 | handoff | p2 | result
      setter: nameA,
      guesser: nameB,
      index: 0,
      p1Answers: [],
      p2Answers: []
    };

    function render() {
      if (state.phase === "start") {
        container.innerHTML = `
          <span class="quiz-step-badge">双人同屏互动</span>
          <h3 class="quiz-title">测试 ${nameA} 与 ${nameB} 的灵魂默契度</h3>
          <p class="muted-text">共 ${questions.length} 道生活与恋爱小题：先由一人秘密选出自己的真实想法，再把屏幕交给另一半来猜！</p>
          <div class="quiz-mode-cards">
            <div class="quiz-mode-card" data-setter="${nameA}" data-guesser="${nameB}">
              <div style="font-size:2rem">💌</div>
              <h4>${nameA} 先答题 · ${nameB} 来猜</h4>
              <p class="muted-text">看看 ${nameB} 有多了解 ${nameA} 的小心思</p>
            </div>
            <div class="quiz-mode-card" data-setter="${nameB}" data-guesser="${nameA}">
              <div style="font-size:2rem">💘</div>
              <h4>${nameB} 先答题 · ${nameA} 来猜</h4>
              <p class="muted-text">看看 ${nameA} 是不是满分懂你选手</p>
            </div>
          </div>
        `;
        container.querySelectorAll(".quiz-mode-card").forEach((card) => {
          card.addEventListener("click", () => {
            state = {
              phase: "p1",
              setter: card.dataset.setter,
              guesser: card.dataset.guesser,
              index: 0,
              p1Answers: [],
              p2Answers: []
            };
            render();
          });
        });
        return;
      }

      if (state.phase === "p1" || state.phase === "p2") {
        const q = questions[state.index];
        const isP1 = state.phase === "p1";
        const currentActor = isP1 ? state.setter : state.guesser;
        const promptHint = isP1
          ? `请 ${state.setter} 选出自己的真实想法（${state.guesser} 不许偷看哦 👀）`
          : `轮到 ${state.guesser} 猜一猜：${state.setter} 刚才选了哪一项？`;

        container.innerHTML = `
          <span class="quiz-step-badge">${currentActor} 作答中 · 第 ${state.index + 1} / ${questions.length} 题</span>
          <h3 class="quiz-title">${q.q.replace(/TA/g, state.setter)}</h3>
          <p class="muted-text">${promptHint}</p>
          <div class="quiz-options">
            ${q.options
              .map((opt, idx) => `<button class="quiz-opt-btn" data-opt="${idx}">${String.fromCharCode(65 + idx)}. ${opt}</button>`)
              .join("")}
          </div>
        `;

        container.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const chosen = Number(btn.dataset.opt);
            if (isP1) {
              state.p1Answers.push(chosen);
              if (state.index + 1 < questions.length) {
                state.index++;
              } else {
                state.phase = "handoff";
                state.index = 0;
              }
            } else {
              state.p2Answers.push(chosen);
              if (state.index + 1 < questions.length) {
                state.index++;
              } else {
                state.phase = "result";
              }
            }
            render();
          });
        });
        return;
      }

      if (state.phase === "handoff") {
        container.innerHTML = `
          <span class="quiz-step-badge">第一阶段完成 ✓</span>
          <h3 class="quiz-title">${state.setter} 的真实答案已封存！</h3>
          <p class="muted-text" style="margin-bottom:24px">现在请把手机或电脑交给 <strong>${state.guesser}</strong>，来揭晓你们的默契值吧～</p>
          <button class="btn-primary" id="startGuessBtn">我是 ${state.guesser}，开始竞猜 ♥</button>
        `;
        document.getElementById("startGuessBtn").addEventListener("click", () => {
          state.phase = "p2";
          render();
        });
        return;
      }

      if (state.phase === "result") {
        let matches = 0;
        const rows = questions.map((q, i) => {
          const hit = state.p1Answers[i] === state.p2Answers[i];
          if (hit) matches++;
          return `
            <div style="text-align:left;padding:10px 14px;border-radius:12px;background:var(--bg);border:1px solid var(--border);margin-bottom:8px;font-size:0.86rem;">
              <div style="font-weight:600;margin-bottom:4px;">${hit ? "💖 默契命中" : "💭 小小分歧"} · ${q.q.replace(/TA/g, state.setter)}</div>
              <div class="muted-text">${state.setter} 选了：<strong>${q.options[state.p1Answers[i]]}</strong> ｜ ${state.guesser} 猜了：<strong>${q.options[state.p2Answers[i]]}</strong></div>
            </div>
          `;
        });

        const percent = Math.round((matches / questions.length) * 100);
        let comment = "你们是天生一对的灵魂伴侣！心有灵犀一点通～";
        if (percent < 50) comment = "哈哈还有好多可爱的小秘密等着彼此去探索呢，今天多聊聊天吧！";
        else if (percent < 85) comment = "已经很懂彼此啦！再来个拥抱，默契度立刻拉满 100%！";

        container.innerHTML = `
          <span class="quiz-step-badge">默契测试报告</span>
          <div class="quiz-score-circle">
            <span class="quiz-score-num">${percent}%</span>
            <span style="font-size:0.78rem">答对 ${matches}/${questions.length} 题</span>
          </div>
          <h3 class="quiz-title">${comment}</h3>
          <div style="margin:20px 0;max-height:220px;overflow-y:auto;">${rows.join("")}</div>
          <button class="btn-primary" id="quizReplayBtn">🔄 互换角色再玩一局</button>
        `;

        const rect = container.getBoundingClientRect();
        burst(rect.left + rect.width / 2, rect.top + 120, 14);

        document.getElementById("quizReplayBtn").addEventListener("click", () => {
          state.phase = "start";
          render();
        });
      }
    }

    render();
  }

  /* =========================================================
     2. 约会大转盘 (Romantic Decision Wheel)
     ========================================================= */
  function initWheelGame() {
    const canvas = document.getElementById("wheelCanvas");
    const spinBtn = document.getElementById("spinWheelBtn");
    const presetsEl = document.getElementById("wheelPresets");
    const resultEl = document.getElementById("wheelResult");
    const tagsEl = document.getElementById("wheelTags");
    const addForm = document.getElementById("wheelAddForm");
    const newItemInput = document.getElementById("wheelNewItem");
    if (!canvas || !spinBtn) return;

    const presets = gamesCfg.wheelPresets || {
      food: { label: "今天吃什么", items: ["火锅", "烤肉", "日料", "一起下厨"] }
    };
    const presetKeys = Object.keys(presets);
    let currentKey = presetKeys[0];
    let items = [...presets[currentKey].items];
    let rotation = 0; // radians
    let spinning = false;

    const palette = [
      "#f4a5b2", "#f7c7a3", "#d8b4e2", "#f0b8c0",
      "#e8c99b", "#c5d9f1", "#f3b199", "#d6c0e8"
    ];

    function drawWheel() {
      const ctx = canvas.getContext("2d");
      const size = canvas.width;
      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2 - 8;
      ctx.clearRect(0, 0, size, size);

      if (!items.length) return;
      const arc = (Math.PI * 2) / items.length;

      items.forEach((label, i) => {
        const start = rotation + i * arc;
        const end = start + arc;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, start, end);
        ctx.closePath();
        ctx.fillStyle = palette[i % palette.length];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();

        // 绘制文字
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(start + arc / 2);
        ctx.textAlign = "right";
        ctx.fillStyle = "#3a262b";
        ctx.font = "600 14px 'Noto Sans SC', sans-serif";
        const display = label.length > 7 ? label.slice(0, 7) + "…" : label;
        ctx.fillText(display, radius - 18, 5);
        ctx.restore();
      });

      // 外圈金边
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.stroke();
    }

    function renderPresets() {
      presetsEl.innerHTML = presetKeys
        .map(
          (key) =>
            `<button class="pill ${key === currentKey ? "active" : ""}" data-preset="${key}">${presets[key].label}</button>`
        )
        .join("");

      presetsEl.querySelectorAll(".pill").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (spinning) return;
          currentKey = btn.dataset.preset;
          items = [...presets[currentKey].items];
          resultEl.textContent = `已切换至「${presets[currentKey].label}」，点击中间转动吧 ✨`;
          renderPresets();
          renderTags();
          drawWheel();
        });
      });
    }

    function renderTags() {
      tagsEl.innerHTML = items
        .map(
          (item, i) =>
            `<span class="wheel-tag">${escapeHTML(item)}<button type="button" data-del="${i}" title="移除">×</button></span>`
        )
        .join("");

      tagsEl.querySelectorAll("button[data-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (spinning || items.length <= 2) {
            if (typeof window.showToast === "function") window.showToast("至少保留 2 个选项哦～");
            return;
          }
          items.splice(Number(btn.dataset.del), 1);
          renderTags();
          drawWheel();
        });
      });
    }

    spinBtn.addEventListener("click", () => {
      if (spinning || items.length < 2) return;
      spinning = true;
      spinBtn.disabled = true;
      resultEl.textContent = "命运转盘旋转中，屏住呼吸...";

      const startRot = rotation;
      const extraSpins = Math.PI * 2 * (5 + Math.random() * 3);
      const targetRot = startRot + extraSpins;
      const duration = 3800;
      const startTime = performance.now();

      function animate(now) {
        const elapsed = now - startTime;
        const t = Math.min(elapsed / duration, 1);
        // easeOutQuart
        const eased = 1 - Math.pow(1 - t, 4);
        rotation = startRot + (targetRot - startRot) * eased;
        drawWheel();

        if (t < 1) {
          requestAnimationFrame(animate);
        } else {
          spinning = false;
          spinBtn.disabled = false;
          // 顶部指针位于 -PI/2 (即 1.5 * PI)
          const arc = (Math.PI * 2) / items.length;
          const normalized = (((-Math.PI / 2 - rotation) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const winnerIndex = Math.floor(normalized / arc) % items.length;
          const winner = items[winnerIndex];
          resultEl.innerHTML = `🎉 命运的决定是：<strong>「${escapeHTML(winner)}」</strong>！不许反悔哦～`;
          const rect = canvas.getBoundingClientRect();
          burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 12);
        }
      }

      requestAnimationFrame(animate);
    });

    addForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = newItemInput.value.trim();
      if (!val) return;
      items.push(val);
      newItemInput.value = "";
      renderTags();
      drawWheel();
    });

    renderPresets();
    renderTags();
    drawWheel();
  }

  /* =========================================================
     3. 心跳记忆翻牌 (Love Memory Match)
     ========================================================= */
  function initMemoryGame() {
    const board = document.getElementById("memoryBoard");
    const movesEl = document.getElementById("memMoves");
    const pairsEl = document.getElementById("memPairs");
    const timerEl = document.getElementById("memTimer");
    const restartBtn = document.getElementById("memRestartBtn");
    const winBanner = document.getElementById("memoryWinBanner");
    if (!board) return;

    const pairsData = [
      { id: "ring", icon: "💍", label: "约定" },
      { id: "rose", icon: "🌹", label: "玫瑰" },
      { id: "letter", icon: "💌", label: "情书" },
      { id: "milktea", icon: "🧋", label: "奶茶" },
      { id: "sunset", icon: "🌅", label: "日落" },
      { id: "firework", icon: "🎆", label: "烟花" },
      { id: "pig", icon: "🐷", label: "小猪" },
      { id: "moon", icon: "🌙", label: "月色" }
    ];

    let deck = [];
    let flipped = [];
    let matchedCount = 0;
    let moves = 0;
    let locked = false;
    let seconds = 0;
    let timerId = null;

    function formatSec(sec) {
      const m = String(Math.floor(sec / 60)).padStart(2, "0");
      const s = String(sec % 60).padStart(2, "0");
      return `${m}:${s}`;
    }

    function startTimer() {
      if (timerId) return;
      timerId = setInterval(() => {
        seconds++;
        timerEl.textContent = formatSec(seconds);
      }, 1000);
    }

    function stopTimer() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function setup() {
      stopTimer();
      seconds = 0;
      moves = 0;
      matchedCount = 0;
      flipped = [];
      locked = false;
      movesEl.textContent = "0";
      pairsEl.textContent = `0 / ${pairsData.length}`;
      timerEl.textContent = "00:00";
      winBanner.hidden = true;

      deck = [...pairsData, ...pairsData]
        .map((item) => ({ ...item, sort: Math.random() }))
        .sort((a, b) => a.sort - b.sort);

      board.innerHTML = deck
        .map(
          (card, idx) => `
            <button class="mem-card" data-idx="${idx}" data-id="${card.id}" aria-label="翻转记忆卡牌">
              <span class="mem-face mem-back">♥</span>
              <span class="mem-face mem-front">
                <span>${card.icon}</span>
                <small>${card.label}</small>
              </span>
            </button>
          `
        )
        .join("");

      board.querySelectorAll(".mem-card").forEach((el) => {
        el.addEventListener("click", () => handleFlip(el));
      });
    }

    function handleFlip(cardEl) {
      if (locked || cardEl.classList.contains("flipped") || cardEl.classList.contains("matched")) return;
      startTimer();
      cardEl.classList.add("flipped");
      flipped.push(cardEl);

      if (flipped.length === 2) {
        moves++;
        movesEl.textContent = String(moves);
        const [first, second] = flipped;

        if (first.dataset.id === second.dataset.id) {
          first.classList.add("matched");
          second.classList.add("matched");
          flipped = [];
          matchedCount++;
          pairsEl.textContent = `${matchedCount} / ${pairsData.length}`;

          if (matchedCount === pairsData.length) {
            stopTimer();
            winBanner.hidden = false;
            winBanner.innerHTML = `🎉 太棒啦！${nameA} & ${nameB} 仅用 <strong>${moves} 步</strong>、耗时 <strong>${formatSec(seconds)}</strong> 通关全部浪漫回忆！奖励彼此一个大拥抱 ♥`;
            const rect = board.getBoundingClientRect();
            burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 16);
          }
        } else {
          locked = true;
          setTimeout(() => {
            first.classList.remove("flipped");
            second.classList.remove("flipped");
            flipped = [];
            locked = false;
          }, 760);
        }
      }
    }

    restartBtn.addEventListener("click", setup);
    setup();
  }

  /* =========================================================
     4. 浪漫抽签盲盒 (Truth / Dare / Love Coupons)
     ========================================================= */
  function initTarotCardsGame() {
    const tarotCard = document.getElementById("tarotCard");
    const drawBtn = document.getElementById("drawCardBtn");
    const deckLabel = document.getElementById("tarotDeckLabel");
    const resTag = document.getElementById("tarotResultTag");
    const resTitle = document.getElementById("tarotResultTitle");
    const resText = document.getElementById("tarotResultText");
    const deckBtns = document.querySelectorAll(".deck-switcher .pill");
    if (!tarotCard || !drawBtn) return;

    const decks = gamesCfg.cardDecks || { truth: [], dare: [], coupon: [] };
    const deckNames = {
      truth: "温柔真心话",
      dare: "心动大冒险",
      coupon: "恋爱兑换券"
    };

    let currentDeck = "truth";
    let lastIndex = -1;
    let isFlipped = false;

    function pickItem() {
      const list = decks[currentDeck] || [];
      if (!list.length) return;
      let idx = Math.floor(Math.random() * list.length);
      if (list.length > 1 && idx === lastIndex) {
        idx = (idx + 1) % list.length;
      }
      lastIndex = idx;
      const item = list[idx];

      resTag.textContent = deckNames[currentDeck];
      if (typeof item === "string") {
        resTitle.textContent = currentDeck === "truth" ? "请真诚回答 TA：" : "请立刻完成挑战：";
        resText.textContent = item;
      } else {
        resTitle.textContent = item.title;
        resText.textContent = item.desc;
      }
    }

    function drawAndFlip() {
      if (isFlipped) {
        // 先翻回正面再抽出下一张
        tarotCard.classList.remove("flipped");
        isFlipped = false;
        setTimeout(() => {
          pickItem();
          tarotCard.classList.add("flipped");
          isFlipped = true;
          const rect = tarotCard.getBoundingClientRect();
          burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 8);
        }, 320);
      } else {
        pickItem();
        tarotCard.classList.add("flipped");
        isFlipped = true;
        const rect = tarotCard.getBoundingClientRect();
        burst(rect.left + rect.width / 2, rect.top + rect.height / 2, 8);
      }
    }

    deckBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        currentDeck = btn.dataset.deck;
        lastIndex = -1;
        deckBtns.forEach((b) => b.classList.toggle("active", b === btn));
        deckLabel.textContent = deckNames[currentDeck];
        tarotCard.classList.remove("flipped");
        isFlipped = false;
      });
    });

    tarotCard.addEventListener("click", drawAndFlip);
    tarotCard.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        drawAndFlip();
      }
    });
    drawBtn.addEventListener("click", drawAndFlip);
  }

  /* =========================================================
     游戏标签页切换
     ========================================================= */
  function initGameTabs() {
    const tabs = document.querySelectorAll(".game-tab");
    const panels = document.querySelectorAll(".game-panel");
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.game;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        panels.forEach((p) => p.classList.toggle("active", p.id === `game-${target}`));
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initGameTabs();
    initQuizGame();
    initWheelGame();
    initMemoryGame();
    initTarotCardsGame();
  });
})();
