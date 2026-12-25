(function () {
  const { PRESETS, SceneRenderer, CharacterRenderer } = window.CoupleWalk;

  const DEFAULT_STATE = {
    boyName: "Boy",
    girlName: "Girl",
    boyCm: 174,
    girlCm: 157,
    isPlaying: true,
    holdHands: true,
    swapOrder: false, // false = Boy slightly behind/left, Girl slightly ahead/right (matches video)
    speed: 1.0,
    sceneMoodId: "night-lamps",
    boy: {
      outfitId: "seoul-night",
      hairStyleId: "comma",
      hairColorId: "obsidian",
      cap: true,
      bag: true,
      glasses: false
    },
    girl: {
      outfitId: "pastel-cardigan",
      hairStyleId: "high-bun",
      hairColorId: "espresso",
      ribbon: true,
      bag: false,
      glasses: false
    }
  };

  function cloneState(src) {
    return JSON.parse(JSON.stringify(src));
  }

  let state = cloneState(DEFAULT_STATE);

  // Smooth animated display values
  let anim = {
    boyCm: state.boyCm,
    girlCm: state.girlCm,
    walkPhase: 0.4,
    walkBlend: 1.0,
    scrollPx: 120,
    timeSec: 0,
    lastFrameMs: performance.now()
  };

  // DOM References
  const canvas = document.getElementById("sceneCanvas");
  const ctx = canvas.getContext("2d");

  const girlSlider = document.getElementById("girlHeight");
  const boySlider = document.getElementById("boyHeight");
  const girlHeightValue = document.getElementById("girlHeightValue");
  const boyHeightValue = document.getElementById("boyHeightValue");
  const girlNameInput = document.getElementById("girlNameInput");
  const boyNameInput = document.getElementById("boyNameInput");

  const playPauseBtn = document.getElementById("playPauseBtn");
  const pauseIcon = document.getElementById("pauseIcon");
  const playIcon = document.getElementById("playIcon");
  const holdHandsBtn = document.getElementById("holdHandsBtn");

  const boyCapToggle = document.getElementById("boyCapToggle");
  const boyBagToggle = document.getElementById("boyBagToggle");
  const boyGlassesToggle = document.getElementById("boyGlassesToggle");

  const girlRibbonToggle = document.getElementById("girlRibbonToggle");
  const girlBagToggle = document.getElementById("girlBagToggle");
  const girlGlassesToggle = document.getElementById("girlGlassesToggle");

  const swapOrderBtn = document.getElementById("swapOrderBtn");
  const resetDefaultBtn = document.getElementById("resetDefaultBtn");

  let viewWidth = 680;
  let viewHeight = 420;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    viewWidth = Math.max(300, Math.round(rect.width));
    viewHeight = Math.max(240, Math.round(rect.height));
    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateSliderTrack(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const val = Number(input.value);
    const pct = ((val - min) / (max - min)) * 100;
    input.style.background = `linear-gradient(to right, #84baf6 0%, #84baf6 ${pct}%, #2f3747 ${pct}%, #2f3747 100%)`;
  }

  function syncPlayPauseUI() {
    pauseIcon.classList.toggle("hidden", !state.isPlaying);
    playIcon.classList.toggle("hidden", state.isPlaying);
    playPauseBtn.setAttribute("aria-label", state.isPlaying ? "Tạm dừng" : "Tiếp tục");
  }

  function syncNameInputWidth(input) {
    const len = Math.max(3, (input.value || "").length);
    input.style.width = `${len + 1.2}ch`;
  }

  function syncAllControlsFromState() {
    girlSlider.value = state.girlCm;
    boySlider.value = state.boyCm;
    girlHeightValue.textContent = `${state.girlCm} cm`;
    boyHeightValue.textContent = `${state.boyCm} cm`;
    girlNameInput.value = state.girlName;
    boyNameInput.value = state.boyName;
    syncNameInputWidth(girlNameInput);
    syncNameInputWidth(boyNameInput);

    updateSliderTrack(girlSlider);
    updateSliderTrack(boySlider);
    syncPlayPauseUI();

    holdHandsBtn.classList.toggle("active", state.holdHands);
    holdHandsBtn.setAttribute("aria-pressed", String(state.holdHands));

    boyCapToggle.classList.toggle("active", state.boy.cap);
    boyBagToggle.classList.toggle("active", state.boy.bag);
    boyGlassesToggle.classList.toggle("active", state.boy.glasses);

    girlRibbonToggle.classList.toggle("active", state.girl.ribbon);
    girlBagToggle.classList.toggle("active", state.girl.bag);
    girlGlassesToggle.classList.toggle("active", state.girl.glasses);

    swapOrderBtn.classList.toggle("active", state.swapOrder);

    document.querySelectorAll("#speedRow [data-speed]").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.speed) === state.speed);
    });

    renderDynamicChips();
  }

  function buildChoiceChips(containerId, items, activeId, onSelect) {
    const el = document.getElementById(containerId);
    el.innerHTML = "";
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-chip" + (item.id === activeId ? " active" : "");
      if (item.swatch) {
        const sw = document.createElement("span");
        sw.className = "chip-swatch";
        sw.style.background = item.swatch;
        btn.appendChild(sw);
      }
      const label = document.createElement("span");
      label.textContent = item.name;
      btn.appendChild(label);
      btn.addEventListener("click", () => {
        onSelect(item.id);
        renderDynamicChips();
      });
      el.appendChild(btn);
    });
  }

  function buildColorSwatches(containerId, colors, activeId, onSelect) {
    const el = document.getElementById(containerId);
    el.innerHTML = "";
    colors.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch" + (c.id === activeId ? " active" : "");
      btn.style.background = `radial-gradient(circle at 35% 30%, ${c.highlight}, ${c.base} 55%, ${c.shadow})`;
      btn.title = c.name;
      btn.setAttribute("aria-label", c.name);
      btn.addEventListener("click", () => {
        onSelect(c.id);
        renderDynamicChips();
      });
      el.appendChild(btn);
    });
  }

  function renderDynamicChips() {
    buildChoiceChips("boyOutfitGrid", PRESETS.boyOutfits, state.boy.outfitId, (id) => {
      state.boy.outfitId = id;
    });
    buildChoiceChips("boyHairStyleGrid", PRESETS.boyHairStyles, state.boy.hairStyleId, (id) => {
      state.boy.hairStyleId = id;
    });
    buildColorSwatches("boyHairColorRow", PRESETS.hairColors, state.boy.hairColorId, (id) => {
      state.boy.hairColorId = id;
    });

    buildChoiceChips("girlOutfitGrid", PRESETS.girlOutfits, state.girl.outfitId, (id) => {
      state.girl.outfitId = id;
    });
    buildChoiceChips("girlHairStyleGrid", PRESETS.girlHairStyles, state.girl.hairStyleId, (id) => {
      state.girl.hairStyleId = id;
    });
    buildColorSwatches("girlHairColorRow", PRESETS.hairColors, state.girl.hairColorId, (id) => {
      state.girl.hairColorId = id;
    });

    buildChoiceChips("sceneMoodGrid", PRESETS.sceneMoods, state.sceneMoodId, (id) => {
      state.sceneMoodId = id;
    });
  }

  function bindEvents() {
    girlSlider.addEventListener("input", () => {
      state.girlCm = Number(girlSlider.value);
      girlHeightValue.textContent = `${state.girlCm} cm`;
      updateSliderTrack(girlSlider);
    });

    boySlider.addEventListener("input", () => {
      state.boyCm = Number(boySlider.value);
      boyHeightValue.textContent = `${state.boyCm} cm`;
      updateSliderTrack(boySlider);
    });

    girlNameInput.addEventListener("input", () => {
      state.girlName = girlNameInput.value.trim() || "Girl";
      syncNameInputWidth(girlNameInput);
    });

    boyNameInput.addEventListener("input", () => {
      state.boyName = boyNameInput.value.trim() || "Boy";
      syncNameInputWidth(boyNameInput);
    });

    playPauseBtn.addEventListener("click", () => {
      state.isPlaying = !state.isPlaying;
      syncPlayPauseUI();
    });

    canvas.addEventListener("click", () => {
      state.isPlaying = !state.isPlaying;
      syncPlayPauseUI();
    });

    holdHandsBtn.addEventListener("click", () => {
      state.holdHands = !state.holdHands;
      holdHandsBtn.classList.toggle("active", state.holdHands);
      holdHandsBtn.setAttribute("aria-pressed", String(state.holdHands));
    });

    // Studio tabs
    document.querySelectorAll(".studio-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.tab;
        document.querySelectorAll(".studio-tab").forEach((t) => {
          const isMatch = t === tab;
          t.classList.toggle("active", isMatch);
          t.setAttribute("aria-selected", String(isMatch));
        });
        document.querySelectorAll(".studio-panel").forEach((panel) => {
          panel.classList.toggle("active", panel.dataset.panel === target);
        });
      });
    });

    // Accessory toggles
    boyCapToggle.addEventListener("click", () => {
      state.boy.cap = !state.boy.cap;
      boyCapToggle.classList.toggle("active", state.boy.cap);
    });
    boyBagToggle.addEventListener("click", () => {
      state.boy.bag = !state.boy.bag;
      boyBagToggle.classList.toggle("active", state.boy.bag);
    });
    boyGlassesToggle.addEventListener("click", () => {
      state.boy.glasses = !state.boy.glasses;
      boyGlassesToggle.classList.toggle("active", state.boy.glasses);
    });

    girlRibbonToggle.addEventListener("click", () => {
      state.girl.ribbon = !state.girl.ribbon;
      girlRibbonToggle.classList.toggle("active", state.girl.ribbon);
    });
    girlBagToggle.addEventListener("click", () => {
      state.girl.bag = !state.girl.bag;
      girlBagToggle.classList.toggle("active", state.girl.bag);
    });
    girlGlassesToggle.addEventListener("click", () => {
      state.girl.glasses = !state.girl.glasses;
      girlGlassesToggle.classList.toggle("active", state.girl.glasses);
    });

    // Speed buttons
    document.querySelectorAll("#speedRow [data-speed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.speed = Number(btn.dataset.speed);
        document.querySelectorAll("#speedRow [data-speed]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
      });
    });

    swapOrderBtn.addEventListener("click", () => {
      state.swapOrder = !state.swapOrder;
      swapOrderBtn.classList.toggle("active", state.swapOrder);
    });

    resetDefaultBtn.addEventListener("click", () => {
      state = cloneState(DEFAULT_STATE);
      syncAllControlsFromState();
    });

    // Spacebar to toggle play/pause (when not editing names)
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && document.activeElement.tagName !== "INPUT") {
        e.preventDefault();
        state.isPlaying = !state.isPlaying;
        syncPlayPauseUI();
      }
    });

    window.addEventListener("resize", resizeCanvas);
  }

  function findById(list, id) {
    return list.find((item) => item.id === id) || list[0];
  }

  function frame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - anim.lastFrameMs) / 1000));
    anim.lastFrameMs = nowMs;
    anim.timeSec += dt;

    // Smooth height & play/pause deceleration easing
    const ease = 1 - Math.exp(-14 * dt);
    anim.boyCm += (state.boyCm - anim.boyCm) * ease;
    anim.girlCm += (state.girlCm - anim.girlCm) * ease;

    const targetBlend = state.isPlaying ? 1.0 : 0.0;
    const blendEase = 1 - Math.exp(-7.5 * dt);
    anim.walkBlend += (targetBlend - anim.walkBlend) * blendEase;

    if (anim.walkBlend > 0.002) {
      const angularSpeed = 4.35 * state.speed * anim.walkBlend;
      anim.walkPhase += angularSpeed * dt;
      // Exact ground-speed sync: matches planted foot backward speed for zero foot-skating!
      const avgPxPerCm = (viewHeight * 0.67) / 200;
      const avgH = ((anim.boyCm + anim.girlCm) * 0.5) * avgPxPerCm;
      const stridePx = avgH * 0.25 * anim.walkBlend;
      const stanceSec = (0.55 * Math.PI * 2) / Math.max(0.01, angularSpeed);
      anim.scrollPx += (stridePx / stanceSec) * dt;
    }

    renderScene();
    requestAnimationFrame(frame);
  }

  function renderScene() {
    const layout = SceneRenderer.getLayout(viewWidth, viewHeight);
    const mood = findById(PRESETS.sceneMoods, state.sceneMoodId);

    // 1. Parallax night street, city skyline, streetlamp poles, sidewalk & road
    SceneRenderer.drawBackground(ctx, layout, mood, anim.scrollPx, anim.timeSec);

    // 2. Couple layout & calibrated skeletons
    const spacing = state.holdHands ? layout.coupleSpacing * 0.78 : layout.coupleSpacing * 1.15;
    const leftX = layout.centerX - spacing * 0.5;
    const rightX = layout.centerX + spacing * 0.5;

    const boyX = state.swapOrder ? rightX : leftX;
    const girlX = state.swapOrder ? leftX : rightX;

    const boyHeightPx = anim.boyCm * layout.pxPerCm;
    const girlHeightPx = anim.girlCm * layout.pxPerCm;

    // Slight phase offset between boy & girl steps for organic couple rhythm
    const boySkel = CharacterRenderer.buildSkeleton({
      x: boyX,
      groundY: layout.groundY,
      heightPx: boyHeightPx,
      gender: "boy",
      phase: anim.walkPhase,
      isWalking: state.isPlaying,
      walkBlend: anim.walkBlend,
      timeSec: anim.timeSec
    });

    const girlSkel = CharacterRenderer.buildSkeleton({
      x: girlX,
      groundY: layout.groundY,
      heightPx: girlHeightPx,
      gender: "girl",
      phase: anim.walkPhase + 0.45,
      isWalking: state.isPlaying,
      walkBlend: anim.walkBlend,
      timeSec: anim.timeSec
    });

    let clasp = null;
    if (state.holdHands) {
      if (!state.swapOrder) {
        clasp = CharacterRenderer.applyHandHoldingIK(boySkel, girlSkel, anim.walkPhase, state.isPlaying);
      } else {
        clasp = CharacterRenderer.applyHandHoldingIK(girlSkel, boySkel, anim.walkPhase, state.isPlaying);
      }
    }

    const boyConfig = {
      outfit: findById(PRESETS.boyOutfits, state.boy.outfitId),
      hairStyle: state.boy.hairStyleId,
      hairColor: findById(PRESETS.hairColors, state.boy.hairColorId),
      accessories: {
        cap: state.boy.cap,
        bag: state.boy.bag,
        glasses: state.boy.glasses
      }
    };

    const girlConfig = {
      outfit: findById(PRESETS.girlOutfits, state.girl.outfitId),
      hairStyle: state.girl.hairStyleId,
      hairColor: findById(PRESETS.hairColors, state.girl.hairColorId),
      accessories: {
        ribbon: state.girl.ribbon,
        bag: state.girl.bag,
        glasses: state.girl.glasses
      }
    };

    const boyRim = SceneRenderer.getLampLightFactor(boyX, layout.width, anim.scrollPx) * mood.rimWarmth;
    const girlRim = SceneRenderer.getLampLightFactor(girlX, layout.width, anim.scrollPx) * mood.rimWarmth;

    // 3. Draw back/trailing character first, then leading character in foreground (natural 2.5D depth)
    if (!state.swapOrder) {
      CharacterRenderer.drawCharacter(ctx, boySkel, boyConfig, boyRim, anim.timeSec);
      CharacterRenderer.drawCharacter(ctx, girlSkel, girlConfig, girlRim, anim.timeSec);
    } else {
      CharacterRenderer.drawCharacter(ctx, girlSkel, girlConfig, girlRim, anim.timeSec);
      CharacterRenderer.drawCharacter(ctx, boySkel, boyConfig, boyRim, anim.timeSec);
    }

    if (clasp) {
      CharacterRenderer.drawClaspedHands(ctx, clasp, Math.min(boyHeightPx, girlHeightPx));
    }

    // 4. Translucent streetlamp light cones & floating bokeh / sakura petals in foreground
    SceneRenderer.drawForegroundAtmosphere(ctx, layout, mood, anim.scrollPx, anim.timeSec);

    // 5. Precision cm vertical ruler, dotted horizontal guide lines, and floating pills
    SceneRenderer.drawRulerAndGuides(ctx, layout, {
      boy: {
        name: state.boyName,
        cm: Math.round(anim.boyCm),
        headX: boySkel.headCenterX,
        headTopY: layout.cmToY(anim.boyCm),
        guideColor: "rgba(244, 201, 122, 0.72)",
        dotColor: "#f4c97a",
        dotGlow: "rgba(244, 201, 122, 0.28)",
        pillBorder: "rgba(244, 201, 122, 0.28)"
      },
      girl: {
        name: state.girlName,
        cm: Math.round(anim.girlCm),
        headX: girlSkel.headCenterX,
        headTopY: layout.cmToY(anim.girlCm),
        guideColor: "rgba(246, 168, 190, 0.78)",
        dotColor: "#f6a8be",
        dotGlow: "rgba(246, 168, 190, 0.3)",
        pillBorder: "rgba(246, 168, 190, 0.32)"
      }
    });
  }

  // Initialize
  resizeCanvas();
  bindEvents();
  syncAllControlsFromState();
  requestAnimationFrame(frame);
})();
