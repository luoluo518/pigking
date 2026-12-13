/**
 * 浪漫背景音乐控制器
 * - 如果 js/data.js 中填写了 music.src（例如本地 mp3），则播放真实音频
 * - 如果留空，则使用 Web Audio API 演奏温柔的浪漫八音盒旋律（零外部依赖）
 */
(function () {
  const cfg = (window.LOVE_CONFIG && window.LOVE_CONFIG.music) || {};
  let isPlaying = false;
  let audioEl = null;
  let audioCtx = null;
  let melodyTimer = null;
  let noteIndex = 0;

  // 温柔的八音盒浪漫和弦分解旋律（频率 Hz）
  const MELODY = [
    523.25, 659.25, 783.99, 1046.5, 783.99, 659.25,
    493.88, 587.33, 783.99, 987.77, 783.99, 587.33,
    440.00, 523.25, 659.25, 880.00, 659.25, 523.25,
    392.00, 493.88, 587.33, 783.99, 587.33, 493.88,
    349.23, 440.00, 523.25, 698.46, 523.25, 440.00,
    329.63, 392.00, 523.25, 659.25, 523.25, 392.00,
    349.23, 440.00, 587.33, 698.46, 587.33, 440.00,
    392.00, 493.88, 587.33, 783.99, 659.25, 587.33
  ];

  function playMusicBoxNote(freq) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const oscOver = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    // 柔和泛音让音色更像八音盒
    oscOver.type = "triangle";
    oscOver.frequency.setValueAtTime(freq * 2, now);

    const overGain = audioCtx.createGain();
    overGain.gain.setValueAtTime(0.08, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    osc.connect(gain);
    oscOver.connect(overGain);
    overGain.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    oscOver.start(now);
    osc.stop(now + 1.4);
    oscOver.stop(now + 1.4);
  }

  function startSynth() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return false;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    playMusicBoxNote(MELODY[noteIndex % MELODY.length]);
    noteIndex++;
    melodyTimer = setInterval(() => {
      playMusicBoxNote(MELODY[noteIndex % MELODY.length]);
      noteIndex++;
    }, 520);
    return true;
  }

  function stopSynth() {
    if (melodyTimer) {
      clearInterval(melodyTimer);
      melodyTimer = null;
    }
  }

  function initMusicPlayer() {
    const btn = document.getElementById("musicToggleBtn");
    const disc = document.getElementById("vinylDisc");
    const titleEl = document.getElementById("musicTitle");
    const statusEl = document.getElementById("musicStatus");
    if (!btn) return;

    if (cfg.title && titleEl) titleEl.textContent = cfg.title;

    if (cfg.src) {
      audioEl = new Audio(cfg.src);
      audioEl.loop = true;
      audioEl.volume = 0.55;
    }

    btn.addEventListener("click", () => {
      if (!isPlaying) {
        if (audioEl) {
          audioEl.play().catch(() => {});
        } else {
          startSynth();
        }
        isPlaying = true;
        disc.classList.add("playing");
        statusEl.textContent = "正在播放浪漫旋律 ♪";
      } else {
        if (audioEl) {
          audioEl.pause();
        } else {
          stopSynth();
        }
        isPlaying = false;
        disc.classList.remove("playing");
        statusEl.textContent = "已暂停 · 点击唱片继续播放";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initMusicPlayer);
})();
