function startAdvent({ kid, questions, places, finalImage, finalGreeting, snowSymbols, burstSymbols, text, allowCatchUp = true, minimalFinalGift = false }) {
  const params = new URLSearchParams(location.search);
  const hashTest = /^#test(?:-(\d+))?$/.exec(location.hash);
  const local = location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const preview = params.get("test") === "1" || (local && (params.has("test") || hashTest !== null));
  const isPhone = navigator.userAgentData?.mobile ||
    /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
  if (!preview && !isPhone) {
    document.getElementById("phone-notice").hidden = false;
    return;
  }

  const LAST_DAY = 24;
  const START = Date.UTC(2026, 11, 1);
  const LETTERS = "ABCDEF";
  const dayParam = params.get("day") || (local ? hashTest?.[1] : undefined);
  const requestedDay = Number(dayParam);
  const previewDay = preview && Number.isInteger(requestedDay) && requestedDay >= 1 && requestedDay <= LAST_DAY
    ? requestedDay : 0;
  const key = "advent2026_" + kid + (preview ? "_preview" : "");

  const app = document.getElementById("app");
  const sub = document.getElementById("sub");
  const sky = document.getElementById("sky");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]));
  const freshState = () => ({ ptr: 0, days: {} });
  let state = load();
  let today = -1;
  let daysLeft;
  let midnightTimer;
  let advanceTimer;
  const order = seededOrder(questions.length, kid === "nina" ? 2026 : 1224);

  function storageWarning(error) {
    console.warn("Сбой хранения прогресса адвент-календаря.", error);
    document.getElementById("storage-warning").hidden = false;
  }

  function load() {
    try {
      const saved = localStorage.getItem(key);
      if (saved === null) return freshState();
      const data = JSON.parse(saved);
      if (!data?.days || typeof data.days !== "object" || Array.isArray(data.days) ||
          !Number.isSafeInteger(data.ptr) || data.ptr < 0 ||
          Object.values(data.days).some(d => !Number.isInteger(d?.q) ||
            d.q < 0 || d.q >= questions.length || typeof d.solved !== "boolean")) {
        throw new Error("Неверный формат сохранённого прогресса.");
      }
      return data;
    } catch (error) {
      storageWarning(error);
      return freshState();
    }
  }

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch (error) {
      storageWarning(error);
    }
  }

  // Сохраняем исходный порядок, чтобы уже начатые календари не потеряли прогресс.
  function seededOrder(n, seed) {
    const indices = [...Array(n).keys()];
    let s = seed;
    for (let i = n - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = Math.floor(s / 4294967296 * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
  }

  function nextQuestion() {
    // Пустые ячейки сохраняют старые индексы вопросов и позиции в порядке выдачи.
    for (let i = 0; i < order.length; i++) {
      const cursor = state.ptr % order.length;
      const q = order[cursor];
      state.ptr = cursor + 1;
      if (questions[q]) return q;
    }
    throw new Error("В банке нет доступных вопросов.");
  }

  function dayState(day) {
    const savedDay = state.days[day];
    if (!savedDay || (!savedDay.solved && !questions[savedDay.q])) {
      state.days[day] = { q: nextQuestion(), solved: false };
      save();
    }
    return state.days[day];
  }

  function refreshDate() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const calendarDate = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const elapsed = (calendarDate - START) / 86400000;
    const nextDay = previewDay || Math.max(0, Math.min(LAST_DAY, elapsed + 1));
    const remaining = nextDay === 0 ? -elapsed : 0;
    if (nextDay !== today || remaining !== daysLeft) {
      today = nextDay;
      daysLeft = remaining;
      showDay(today);
    }
    clearTimeout(midnightTimer);
    if (!previewDay) midnightTimer = setTimeout(refreshDate, midnight - now);
  }

  function firstMissedDay() {
    for (let day = 1; day < today; day++) {
      if (!state.days[day]?.solved) return day;
    }
    return 0;
  }

  function giftPlace(day) {
    return preview && !local ? "Тестовая подсказка. Настоящее место подарка скрыто." : places[day - 1];
  }

  function foundList() {
    if (!text.found) return "";
    const items = [];
    for (let day = 1; day <= today; day++) {
      if (state.days[day]?.solved) items.push(`<li><b>${day}.12</b> — ${esc(giftPlace(day))}</li>`);
    }
    return items.length
      ? `<details class="found"><summary>${text.found} (${items.length}) ▾</summary><ol>${items.join("")}</ol></details>`
      : "";
  }

  function finalBlock() {
    const art = finalImage ? `<img src="${esc(finalImage)}" alt="">` : `<div class="art" aria-hidden="true">${text.finalArt}</div>`;
    const title = text.finalTitle ? `<h2>${esc(text.finalTitle)}</h2>` : "";
    return `<div class="card final">${art}${title}<p>${esc(finalGreeting)}</p></div>`;
  }

  function questionCard(day, question) {
    return `<div class="card">
      <span class="daytag">${day < today ? `Пропущенный день · ${day}.12` : text.tag.replace("{d}", day)}</span>
      <h2 class="q" tabindex="-1">${esc(question.q)}</h2>
      ${question.h ? `<div class="hint">${esc(question.h)}</div>` : ""}
      <div class="opts">${question.o.map((option, i) => `<button type="button" class="opt" data-i="${i}"><span class="l">${LETTERS[i]}</span><span>${esc(option)}</span></button>`).join("")}</div>
      <div id="after"><div id="feedback" role="status"></div></div>
    </div>`;
  }

  function giftCard(day, minimal = false) {
    return `<div class="card gift">
      ${minimal ? "" : `<div class="big" aria-hidden="true">${text.giftEmoji}</div>
      <p class="small">${text.right}</p>`}
      <h2 tabindex="-1">${text.giftTitle}</h2>
      <div class="place">${esc(giftPlace(day))}</div>
      ${day === today && day < LAST_DAY ? `<p class="small">${text.tomorrow}</p>` : ""}
    </div>`;
  }

  function showDay(day, focus = false) {
    clearTimeout(advanceTimer);
    if (!day) {
      sub.textContent = "";
      app.innerHTML = `<div class="card gift"><div class="big" aria-hidden="true">${text.waitEmoji}</div><h2>${text.waitTitle}</h2><p>${text.waitText.replace("{n}", daysLeft)}</p></div>`;
      return;
    }

    const ds = dayState(day);
    if (minimalFinalGift && day === LAST_DAY && ds.solved) {
      sub.textContent = "";
      app.innerHTML = `<div class="final-gift">${giftCard(day, true)}</div>`;
      if (focus) app.querySelector("h2").focus();
      return;
    }

    const question = questions[ds.q];
    const missed = allowCatchUp && (day === today || ds.solved) ? firstMissedDay() : 0;
    const catchUp = missed ? `<button type="button" class="btn" id="catch-up">Пройти пропущенные дни</button>` : "";
    const back = day < today ? `<button type="button" class="btn" id="back-to-today">Вернуться к ${today} декабря</button>` : "";
    const dayOf = text.dayOf.replace("{d}", day);
    sub.textContent = preview ? `Тест-режим · ${dayOf}` : dayOf;
    app.innerHTML = (ds.solved ? giftCard(day) : questionCard(day, question)) +
      (day === LAST_DAY && finalGreeting ? finalBlock() : "") +
      (catchUp || back ? `<nav class="advent-nav" aria-label="Дни календаря">${catchUp}${back}</nav>` : "") +
      foundList();

    app.querySelector("#catch-up")?.addEventListener("click", () => showDay(missed, true));
    app.querySelector("#back-to-today")?.addEventListener("click", () => showDay(today, true));
    app.querySelectorAll(".opt").forEach(button => {
      button.addEventListener("click", () => answer(day, ds, question, Number(button.dataset.i)));
    });
    if (focus) app.querySelector("h2").focus();
  }

  function answer(day, ds, question, i) {
    const after = app.querySelector("#after");
    refreshDate();
    if (!after?.isConnected) return;

    if (i === question.a) {
      ds.solved = true;
      save();
      showDay(day, true);
      burst();
      return;
    }

    const buttons = app.querySelectorAll(".opt");
    buttons.forEach(b => b.disabled = true);
    buttons[i].classList.add("wrong");
    buttons[question.a].classList.add("right");

    // При перезагрузке после ошибки открывается уже новый вопрос.
    ds.q = nextQuestion();
    save();
    after.querySelector("#feedback").innerHTML = `<p class="msg">${text.wrong}<br><strong>${esc(question.o[question.a])}</strong></p>`;
    after.insertAdjacentHTML("beforeend", `<button type="button" class="btn" id="next">${text.next}</button>`);
    const next = () => {
      refreshDate();
      if (after.isConnected) showDay(day, true);
    };
    const nextButton = after.querySelector("#next");
    nextButton.addEventListener("click", next);
    nextButton.focus({ preventScroll: true });
    after.scrollIntoView({ block: "nearest" });
    advanceTimer = setTimeout(next, 5000);
  }

  function burst() {
    if (reduceMotion.matches) return;
    for (let k = 0; k < 18; k++) {
      const s = document.createElement("div");
      s.className = "burst";
      s.setAttribute("aria-hidden", "true");
      s.textContent = burstSymbols[k % burstSymbols.length];
      const ang = Math.random() * Math.PI * 2, r = 120 + Math.random() * 120;
      s.style.setProperty("--x", Math.cos(ang) * r + "px");
      s.style.setProperty("--y", Math.sin(ang) * r + "px");
      s.style.setProperty("--r", (Math.random() * 360 - 180) + "deg");
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1400);
    }
  }

  function snow() {
    if (reduceMotion.matches) return;
    for (let k = 0; k < 28; k++) {
      const f = document.createElement("span");
      f.className = "flake";
      f.textContent = snowSymbols[k % snowSymbols.length];
      f.style.left = Math.random() * 100 + "%";
      f.style.fontSize = (8 + Math.random() * 14) + "px";
      f.style.opacity = (.35 + Math.random() * .6).toFixed(2);
      f.style.animationDuration = (7 + Math.random() * 10) + "s";
      f.style.animationDelay = (-Math.random() * 15) + "s";
      f.style.setProperty("--drift", (Math.random() * 60 - 30) + "px");
      sky.appendChild(f);
    }
    sky.hidden = false;
  }

  function testBar() {
    if (!preview) return;
    let options = `<option value="">сегодня</option>`;
    for (let day = 1; day <= LAST_DAY; day++) options += `<option${day === previewDay ? " selected" : ""}>${day}</option>`;
    const bar = document.getElementById("test");
    const invalidDay = dayParam && !previewDay ? `<p role="status">Выберите день от 1 до ${LAST_DAY}.</p>` : "";
    bar.innerHTML = `<div class="testbar">${invalidDay}<label for="tday">Тест-режим · день:</label><select id="tday">${options}</select><button type="button" id="treset">Сбросить тестовый прогресс</button></div>`;
    bar.querySelector("#tday").addEventListener("change", event => {
      const url = new URL(location.href);
      if (hashTest) url.hash = "";
      url.searchParams.set("test", "1");
      if (event.target.value) url.searchParams.set("day", event.target.value);
      else url.searchParams.delete("day");
      location.href = url.href;
    });
    bar.querySelector("#treset").addEventListener("click", () => {
      state = freshState();
      save();
      showDay(today);
    });
  }

  document.getElementById("calendar").hidden = false;
  snow();
  testBar();
  refreshDate();
  window.addEventListener("pageshow", refreshDate);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDate();
  });
}
