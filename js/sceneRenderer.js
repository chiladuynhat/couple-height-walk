window.CoupleWalk = window.CoupleWalk || {};

window.CoupleWalk.SceneRenderer = (function () {
  // Deterministic building skyline pattern so it scrolls seamlessly without flicker
  const FAR_BUILDINGS = [
    { x: 0, w: 68, h: 92, windows: [[14, 18], [38, 18], [14, 42], [38, 42]] },
    { x: 96, w: 88, h: 126, windows: [[16, 20], [44, 20], [64, 20], [16, 48], [64, 48], [44, 76]] },
    { x: 215, w: 62, h: 74, windows: [[14, 18], [36, 18], [36, 40]] },
    { x: 310, w: 102, h: 138, windows: [[18, 22], [44, 22], [72, 22], [18, 52], [44, 52], [72, 82]] },
    { x: 448, w: 72, h: 96, windows: [[16, 20], [42, 20], [16, 48]] },
    { x: 556, w: 90, h: 112, windows: [[18, 20], [52, 20], [18, 50], [52, 50]] },
    { x: 680, w: 64, h: 82, windows: [[16, 20], [38, 42]] }
  ];
  const FAR_SPAN = 780;

  const NEAR_BUILDINGS = [
    { x: 30, w: 78, h: 66, windows: [[14, 16], [46, 16]] },
    { x: 210, w: 92, h: 78, windows: [[16, 18], [52, 18], [16, 44]] },
    { x: 410, w: 84, h: 62, windows: [[16, 18], [48, 18]] },
    { x: 590, w: 96, h: 82, windows: [[18, 18], [56, 18], [56, 44]] }
  ];
  const NEAR_SPAN = 760;

  // Deterministic park trees & wooden benches for scenic park strolls
  const FAR_TREES = [
    { x: 40, h: 118, r: 44 },
    { x: 185, h: 98, r: 36 },
    { x: 340, h: 132, r: 50 },
    { x: 510, h: 106, r: 40 },
    { x: 670, h: 122, r: 46 }
  ];
  const FAR_TREE_SPAN = 780;

  const NEAR_TREES = [
    { x: 95, h: 148, r: 56 },
    { x: 380, h: 132, r: 48 },
    { x: 635, h: 156, r: 58 }
  ];
  const NEAR_TREE_SPAN = 800;

  const BENCH_SPAN = 420;

  const LAMP_SPACING = 300;

  // Ambient particles (bokeh / dust / sakura petals / park fireflies / autumn leaves)
  const PARTICLES = Array.from({ length: 34 }, (_, i) => ({
    seed: i * 137.5,
    xFrac: (i * 0.371) % 1,
    yFrac: (i * 0.619) % 1,
    size: 1.4 + ((i * 29) % 10) * 0.24,
    speedX: 8 + ((i * 17) % 18),
    speedY: 4 + ((i * 23) % 12),
    phase: (i * 1.17) % (Math.PI * 2)
  }));

  const STARS = Array.from({ length: 64 }, (_, i) => ({
    xFrac: ((i * 73 + 19) % 100) / 100,
    yFrac: ((i * 41 + 7) % 52) / 100,
    r: 0.55 + ((i * 13) % 10) * 0.14,
    phase: i * 0.9,
    glint: i % 9 === 0
  }));

  function getLayout(width, height) {
    const groundY = Math.round(height * 0.835);
    const topRulerY = Math.round(height * 0.165);
    const pxPerCm = (groundY - topRulerY) / 200;
    const rulerX = 24;
    const centerX = Math.round(width * 0.5);
    const coupleSpacing = Math.max(46, Math.min(76, width * 0.095));

    return {
      width,
      height,
      groundY,
      topRulerY,
      pxPerCm,
      rulerX,
      centerX,
      coupleSpacing,
      cmToY(cm) {
        return groundY - cm * pxPerCm;
      }
    };
  }

  function getLampPositions(width, scrollPx) {
    const offset = ((scrollPx % LAMP_SPACING) + LAMP_SPACING) % LAMP_SPACING;
    const positions = [];
    for (let x = -LAMP_SPACING + (LAMP_SPACING - offset); x <= width + LAMP_SPACING; x += LAMP_SPACING) {
      positions.push(x);
    }
    return positions;
  }

  function getLampLightFactor(targetX, width, scrollPx) {
    const lamps = getLampPositions(width, scrollPx);
    let maxGlow = 0;
    for (let i = 0; i < lamps.length; i++) {
      const dist = Math.abs(targetX - lamps[i]);
      const glow = Math.max(0, 1 - dist / 155);
      if (glow > maxGlow) maxGlow = glow;
    }
    return maxGlow * maxGlow;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawBackground(ctx, layout, mood, scrollPx, timeSec) {
    const { width, height, groundY } = layout;
    const isPark = mood.sceneType === "park";

    // 1. Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, mood.skyTop);
    skyGrad.addColorStop(0.55, mood.skyMid);
    skyGrad.addColorStop(1, mood.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, groundY + 4);

    // Celestial elements (Sunset Sun + Clouds | Crescent Moon + Dense Stars + Shooting Star)
    if (mood.id === "park-sunset") {
      const sunX = width * 0.77;
      const sunY = groundY * 0.64;
      const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, width * 0.34);
      sunHalo.addColorStop(0, "rgba(255, 226, 158, 0.62)");
      sunHalo.addColorStop(0.35, "rgba(248, 162, 114, 0.26)");
      sunHalo.addColorStop(1, "rgba(248, 140, 108, 0)");
      ctx.fillStyle = sunHalo;
      ctx.fillRect(0, 0, width, groundY);

      ctx.fillStyle = mood.sunColor || "#ffe19e";
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.max(20, width * 0.042), 0, Math.PI * 2);
      ctx.fill();

      drawSunsetClouds(ctx, width, groundY, scrollPx * 0.06 + timeSec * 4, mood.cloudColor);
    } else if (mood.id === "park-starry") {
      // Rich starry sky with twinkling glints & occasional shooting star
      for (let i = 0; i < STARS.length; i++) {
        const s = STARS[i];
        const sx = s.xFrac * width;
        const sy = s.yFrac * groundY;
        const twinkle = 0.4 + 0.6 * Math.sin(timeSec * 1.9 + s.phase);
        ctx.fillStyle = `rgba(245, 248, 255, ${(twinkle * 0.88).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();

        if (s.glint && twinkle > 0.62) {
          const arm = s.r * 3.4 * twinkle;
          ctx.strokeStyle = `rgba(255, 250, 226, ${(twinkle * 0.55).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(sx - arm, sy);
          ctx.lineTo(sx + arm, sy);
          ctx.moveTo(sx, sy - arm);
          ctx.lineTo(sx, sy + arm);
          ctx.stroke();
        }
      }

      // Gentle periodic shooting star across upper sky
      const shootCycle = timeSec % 7.5;
      if (shootCycle < 1.0) {
        const t = shootCycle / 1.0;
        const sx = width * (0.28 + t * 0.34);
        const sy = groundY * (0.10 + t * 0.16);
        const alpha = Math.sin(t * Math.PI) * 0.85;
        const tailGrad = ctx.createLinearGradient(sx, sy, sx - 52, sy - 24);
        tailGrad.addColorStop(0, `rgba(255, 252, 232, ${alpha.toFixed(3)})`);
        tailGrad.addColorStop(1, "rgba(255, 252, 232, 0)");
        ctx.strokeStyle = tailGrad;
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 52, sy - 24);
        ctx.stroke();
      }

      // Crisp glowing crescent moon + soft lunar halo
      const moonX = width * 0.81;
      const moonY = height * 0.21;
      const moonR = Math.max(15, width * 0.029);
      const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 5.2);
      halo.addColorStop(0, "rgba(255, 244, 198, 0.30)");
      halo.addColorStop(0.5, "rgba(182, 206, 255, 0.10)");
      halo.addColorStop(1, "rgba(140, 170, 255, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR * 5.2, 0, Math.PI * 2);
      ctx.fill();

      // Crisp true crescent moon (no dark overlap disc over the glowing lunar halo!)
      ctx.save();
      ctx.translate(moonX, moonY);
      ctx.rotate(-0.35);
      ctx.fillStyle = mood.moonColor || "#fff2c2";
      ctx.beginPath();
      ctx.arc(0, 0, moonR, -Math.PI * 0.48, Math.PI * 0.48, false);
      ctx.quadraticCurveTo(moonR * 0.48, 0, Math.cos(-Math.PI * 0.48) * moonR, Math.sin(-Math.PI * 0.48) * moonR);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // Standard street sky glow & subtle stars
      const moonX = width * 0.8;
      const moonY = height * 0.2;
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, width * 0.24);
      if (mood.id === "golden-sunset") {
        moonGlow.addColorStop(0, "rgba(255, 200, 145, 0.28)");
        moonGlow.addColorStop(1, "rgba(255, 160, 120, 0)");
      } else {
        moonGlow.addColorStop(0, "rgba(235, 224, 255, 0.14)");
        moonGlow.addColorStop(1, "rgba(180, 170, 220, 0)");
      }
      ctx.fillStyle = moonGlow;
      ctx.fillRect(0, 0, width, groundY);

      const starAlphaScale = mood.id === "golden-sunset" ? 0.25 : 0.72;
      for (let i = 0; i < 34; i++) {
        const s = STARS[i];
        const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 1.4 + s.phase);
        ctx.fillStyle = `rgba(255, 246, 232, ${(twinkle * starAlphaScale * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.xFrac * width, s.yFrac * groundY, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Soft rolling distant hills / foliage mounds
    drawHillLayer(ctx, width, groundY, scrollPx * 0.12, 240, isPark ? 74 : 62, mood.hillBack);
    drawHillLayer(ctx, width, groundY, scrollPx * 0.22 + 90, 190, isPark ? 54 : 46, mood.hillFront);

    // 3. Landscape: Park Trees & Benches OR City Buildings
    const lamps = getLampPositions(width, scrollPx);
    const lampTopY = Math.round(layout.cmToY(164));

    if (isPark) {
      drawParkTreesLayer(ctx, width, groundY, scrollPx * 0.24, FAR_TREES, FAR_TREE_SPAN, mood.treeFar, mood.trunkColor, 0.85);
      drawParkTreesLayer(ctx, width, groundY, scrollPx * 0.44, NEAR_TREES, NEAR_TREE_SPAN, mood.treeNear, mood.trunkColor, 1.0);
      drawParkBenches(ctx, width, groundY, scrollPx * 0.72, mood);
      for (let i = 0; i < lamps.length; i++) {
        drawParkLampStructure(ctx, lamps[i], lampTopY, groundY, mood);
      }
    } else {
      drawBuildingLayer(ctx, width, groundY, scrollPx * 0.28, FAR_BUILDINGS, FAR_SPAN, mood.buildingFar, mood.windowColor, 0.78);
      drawBuildingLayer(ctx, width, groundY, scrollPx * 0.48, NEAR_BUILDINGS, NEAR_SPAN, mood.buildingNear, mood.windowColor, 0.92);
      for (let i = 0; i < lamps.length; i++) {
        drawLampStructure(ctx, lamps[i], lampTopY, groundY, mood);
      }
    }

    // 5. Walkway & Foreground (Park stone path + meadow grass OR Sidewalk + Asphalt Road)
    const curbH = Math.max(9, Math.round(height * 0.026));
    const sidewalkTopY = groundY - Math.round(curbH * 0.72);

    ctx.fillStyle = mood.sidewalkTop;
    ctx.fillRect(0, sidewalkTopY, width, curbH + 12);

    ctx.fillStyle = mood.sidewalkEdge;
    ctx.fillRect(0, sidewalkTopY + curbH + 6, width, 4);

    const roadY = sidewalkTopY + curbH + 10;
    const roadGrad = ctx.createLinearGradient(0, roadY, 0, height);
    roadGrad.addColorStop(0, mood.roadTop);
    roadGrad.addColorStop(1, mood.roadBottom);
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, roadY, width, height - roadY);

    // Scrolling walkway stone joints
    const tileStep = isPark ? 56 : 72;
    const tileOff = ((scrollPx % tileStep) + tileStep) % tileStep;
    ctx.strokeStyle = isPark ? "rgba(255, 255, 255, 0.075)" : "rgba(255, 255, 255, 0.045)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -tileOff; x < width + tileStep; x += tileStep) {
      ctx.moveTo(x, sidewalkTopY);
      ctx.lineTo(x - 10, sidewalkTopY + curbH + 4);
    }
    ctx.stroke();

    if (isPark) {
      // Soft foreground park grass blades scrolling gently below path curb
      const grassStep = 26;
      const grassOff = ((scrollPx * 1.08) % grassStep + grassStep) % grassStep;
      ctx.strokeStyle = mood.grassAccent || "rgba(120, 150, 110, 0.24)";
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let x = -grassOff; x < width + grassStep; x += grassStep) {
        const gy = roadY + 12;
        ctx.moveTo(x, gy + 8);
        ctx.quadraticCurveTo(x - 3, gy, x - 6, gy - 4);
        ctx.moveTo(x + 6, gy + 10);
        ctx.quadraticCurveTo(x + 8, gy + 2, x + 11, gy - 2);
      }
      ctx.stroke();
    } else {
      // Scrolling road dashed markings
      const dashStep = 94;
      const dashOff = ((scrollPx * 1.06) % dashStep + dashStep) % dashStep;
      const dashY = roadY + (height - roadY) * 0.5;
      ctx.fillStyle = mood.roadDash;
      for (let x = -dashOff; x < width + dashStep; x += dashStep) {
        drawRoundedRect(ctx, x, dashY - 2, 42, 4, 2);
        ctx.fill();
      }
    }

    // Soft warm pools of light cast onto the walkway beneath each lamp
    const [lr, lg, lb] = mood.lampGlow;
    for (let i = 0; i < lamps.length; i++) {
      const lx = lamps[i];
      const poolGrad = ctx.createRadialGradient(lx, groundY + 3, 4, lx, groundY + 3, 108);
      poolGrad.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, 0.24)`);
      poolGrad.addColorStop(0.55, `rgba(${lr}, ${lg}, ${lb}, 0.08)`);
      poolGrad.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 0)`);
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.ellipse(lx, groundY + 3, 112, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSunsetClouds(ctx, width, groundY, offsetPx, color) {
    const span = 520;
    const off = ((offsetPx % span) + span) % span;
    ctx.fillStyle = color || "rgba(255, 198, 158, 0.22)";
    for (let base = -off - span; base < width + span; base += span) {
      drawCloudPuff(ctx, base + 90, groundY * 0.24, 58);
      drawCloudPuff(ctx, base + 310, groundY * 0.36, 46);
    }
  }

  function drawCloudPuff(ctx, x, y, s) {
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.22, 0, 0, Math.PI * 2);
    ctx.ellipse(x - s * 0.38, y + s * 0.05, s * 0.55, s * 0.16, 0, 0, Math.PI * 2);
    ctx.ellipse(x + s * 0.42, y + s * 0.06, s * 0.6, s * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParkTreesLayer(ctx, width, groundY, offsetPx, trees, span, foliageColor, trunkColor, scale) {
    const off = ((offsetPx % span) + span) % span;
    for (let base = -off - span; base < width + span; base += span) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        const tx = base + t.x;
        const r = t.r * scale;
        if (tx + r * 1.6 < -10 || tx - r * 1.6 > width + 10) continue;
        const th = t.h * scale;
        const crownY = groundY - th;

        // Tapered natural tree trunk & subtle branch fork
        ctx.fillStyle = trunkColor;
        ctx.beginPath();
        ctx.moveTo(tx - 5 * scale, groundY);
        ctx.lineTo(tx - 2.4 * scale, crownY + r * 0.4);
        ctx.lineTo(tx + 2.4 * scale, crownY + r * 0.4);
        ctx.lineTo(tx + 5 * scale, groundY);
        ctx.closePath();
        ctx.fill();

        // Lush multi-puff silhouetted canopy
        ctx.fillStyle = foliageColor;
        ctx.beginPath();
        ctx.arc(tx, crownY, r * 0.78, 0, Math.PI * 2);
        ctx.arc(tx - r * 0.55, crownY + r * 0.22, r * 0.62, 0, Math.PI * 2);
        ctx.arc(tx + r * 0.55, crownY + r * 0.24, r * 0.60, 0, Math.PI * 2);
        ctx.arc(tx - r * 0.24, crownY - r * 0.34, r * 0.54, 0, Math.PI * 2);
        ctx.arc(tx + r * 0.26, crownY - r * 0.28, r * 0.50, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawParkBenches(ctx, width, groundY, offsetPx, mood) {
    const off = ((offsetPx % BENCH_SPAN) + BENCH_SPAN) % BENCH_SPAN;
    const benchY = groundY - 4;
    for (let x = -off - BENCH_SPAN + 150; x < width + BENCH_SPAN; x += BENCH_SPAN) {
      if (x + 65 < 0 || x - 65 > width) continue;
      // Legs
      ctx.fillStyle = mood.benchLeg;
      ctx.fillRect(x - 24, benchY - 14, 3.5, 14);
      ctx.fillRect(x + 20, benchY - 14, 3.5, 14);
      // Wooden backrest slats
      ctx.fillStyle = mood.benchColor;
      drawRoundedRect(ctx, x - 30, benchY - 26, 60, 4.5, 1.5);
      ctx.fill();
      drawRoundedRect(ctx, x - 30, benchY - 20, 60, 4.5, 1.5);
      ctx.fill();
      // Seat slat
      drawRoundedRect(ctx, x - 32, benchY - 13, 64, 4.5, 1.5);
      ctx.fill();
    }
  }

  function drawParkLampStructure(ctx, x, topY, groundY, mood) {
    // Classic vintage park lamp post with gentle ornamental globe lantern
    ctx.fillStyle = mood.lampPole;
    ctx.beginPath();
    ctx.moveTo(x - 4, groundY);
    ctx.lineTo(x - 2, topY + 12);
    ctx.lineTo(x + 2, topY + 12);
    ctx.lineTo(x + 4, groundY);
    ctx.closePath();
    ctx.fill();

    // Ornamental base pedestal
    drawRoundedRect(ctx, x - 7, groundY - 14, 14, 14, 3);
    ctx.fill();

    // Vintage lantern collar & cap
    ctx.fillStyle = mood.lampPole;
    drawRoundedRect(ctx, x - 8, topY + 11, 16, 4, 2);
    ctx.fill();

    // Warm glowing glass globe
    ctx.fillStyle = mood.lampHead;
    ctx.beginPath();
    ctx.arc(x, topY + 4, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Pointed vintage lantern roof cap
    ctx.fillStyle = mood.lampPole;
    ctx.beginPath();
    ctx.moveTo(x - 12, topY - 2);
    ctx.quadraticCurveTo(x, topY - 13, x + 12, topY - 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawHillLayer(ctx, width, groundY, offsetPx, span, peakH, color) {
    const off = ((offsetPx % span) + span) % span;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-span, groundY + 4);
    for (let x = -off - span; x <= width + span * 2; x += span) {
      ctx.quadraticCurveTo(x + span * 0.5, groundY - peakH * 1.45, x + span, groundY + 4);
    }
    ctx.lineTo(width + span, groundY + 4);
    ctx.closePath();
    ctx.fill();
  }

  function drawBuildingLayer(ctx, width, groundY, offsetPx, list, span, bodyColor, winColor, scaleY) {
    const off = ((offsetPx % span) + span) % span;
    const startLoop = -off - span;
    for (let base = startLoop; base < width + span; base += span) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const bx = base + b.x;
        if (bx + b.w < -10 || bx > width + 10) continue;
        const bh = Math.round(b.h * scaleY);
        const by = groundY - bh;

        ctx.fillStyle = bodyColor;
        drawRoundedRect(ctx, bx, by, b.w, bh + 4, 4);
        ctx.fill();

        // Subtle roof ledge
        ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
        ctx.fillRect(bx + 2, by, b.w - 4, 2);

        // Warm glowing windows
        ctx.fillStyle = winColor;
        for (let j = 0; j < b.windows.length; j++) {
          const [wx, wy] = b.windows[j];
          const winY = by + wy * scaleY;
          if (winY + 12 < groundY - 6) {
            drawRoundedRect(ctx, bx + wx, winY, 13, 11, 2.5);
            ctx.fill();
          }
        }
      }
    }
  }

  function drawLampStructure(ctx, x, topY, groundY, mood) {
    // Tapered sleek streetlamp pole
    ctx.fillStyle = mood.lampPole;
    ctx.beginPath();
    ctx.moveTo(x - 3.5, groundY);
    ctx.lineTo(x - 1.8, topY + 6);
    ctx.lineTo(x + 1.8, topY + 6);
    ctx.lineTo(x + 3.5, groundY);
    ctx.closePath();
    ctx.fill();

    // Base plinth
    drawRoundedRect(ctx, x - 6, groundY - 12, 12, 12, 3);
    ctx.fill();

    // Modern trapezoid lamp shade
    ctx.fillStyle = "#221c2c";
    ctx.beginPath();
    ctx.moveTo(x - 11, topY + 2);
    ctx.lineTo(x + 11, topY + 2);
    ctx.lineTo(x + 16, topY + 10);
    ctx.lineTo(x - 16, topY + 10);
    ctx.closePath();
    ctx.fill();

    // Glowing warm bulb bar
    ctx.fillStyle = mood.lampHead;
    ctx.beginPath();
    ctx.ellipse(x, topY + 10, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drawn AFTER characters for atmospheric depth (soft translucent volumetric cones + floating bokeh/petals)
  function drawForegroundAtmosphere(ctx, layout, mood, scrollPx, timeSec) {
    const { width, groundY } = layout;
    const lamps = getLampPositions(width, scrollPx);
    const lampTopY = Math.round(layout.cmToY(164));
    const [lr, lg, lb] = mood.lampGlow;

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    for (let i = 0; i < lamps.length; i++) {
      const lx = lamps[i];
      const coneTopY = lampTopY + 10;

      // Volumetric light cone
      const coneGrad = ctx.createLinearGradient(lx, coneTopY, lx, groundY + 6);
      coneGrad.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, 0.34)`);
      coneGrad.addColorStop(0.45, `rgba(${lr}, ${lg}, ${lb}, 0.13)`);
      coneGrad.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 0.01)`);

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(lx - 11, coneTopY);
      ctx.lineTo(lx + 11, coneTopY);
      ctx.lineTo(lx + 104, groundY + 6);
      ctx.lineTo(lx - 104, groundY + 6);
      ctx.closePath();
      ctx.fill();

      // Halo bloom right around the lamp head
      const halo = ctx.createRadialGradient(lx, coneTopY + 2, 2, lx, coneTopY + 2, 42);
      halo.addColorStop(0, `rgba(${lr}, ${lg}, ${lb}, 0.45)`);
      halo.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lx, coneTopY + 2, 42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating particles (warm fireflies / dust / sakura petals)
    ctx.save();
    for (let i = 0; i < PARTICLES.length; i++) {
      const p = PARTICLES[i];
      const px = ((p.xFrac * width - timeSec * p.speedX) % width + width) % width;
      const py = ((p.yFrac * groundY + timeSec * p.speedY + Math.sin(timeSec * 1.6 + p.phase) * 10) % groundY + groundY) % groundY;

      if (mood.particleType === "sakura") {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(timeSec * 1.4 + p.phase);
        ctx.fillStyle = `rgba(255, 198, 218, ${(0.45 + 0.35 * Math.sin(timeSec + p.phase)).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.55, p.size * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (mood.particleType === "autumn") {
        // Warm golden sunset drifting leaves & sunlit motes
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(timeSec * 1.2 + p.phase);
        ctx.fillStyle = `rgba(255, 206, 134, ${(0.36 + 0.32 * Math.sin(timeSec * 1.3 + p.phase)).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (mood.particleType === "park-firefly") {
        // Softly pulsing golden-mint park fireflies floating near trees & path
        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timeSec * 2.4 + p.phase));
        const fy = groundY * 0.35 + (py * 0.62);
        const fHalo = ctx.createRadialGradient(px, fy, 0.5, px, fy, p.size * 3.4);
        fHalo.addColorStop(0, `rgba(246, 255, 186, ${(pulse * 0.78).toFixed(3)})`);
        fHalo.addColorStop(1, "rgba(200, 245, 145, 0)");
        ctx.fillStyle = fHalo;
        ctx.beginPath();
        ctx.arc(px, fy, p.size * 3.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const lampBoost = getLampLightFactor(px, width, scrollPx);
        const alpha = 0.08 + lampBoost * 0.36;
        ctx.fillStyle = `rgba(${lr}, ${lg}, ${lb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size * (0.8 + lampBoost * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Draw clean floating character Name + Height pills above each character (no cm ruler axis!)
  function drawRulerAndGuides(ctx, layout, coupleMeta) {
    const { width } = layout;

    ctx.save();

    const items = [coupleMeta.boy, coupleMeta.girl];

    // Floating Name + Height pills above each character, nudged slightly outward so they never cover faces/caps
    const pills = items.map((item, idx) => {
      const label = `${item.name} · ${item.cm} cm`;
      ctx.font = '600 12.5px "Be Vietnam Pro", sans-serif';
      const tw = ctx.measureText(label).width;
      const pw = tw + 24;
      const ph = 26;
      const other = items[1 - idx];
      const nudge = item.headX < other.headX ? -18 : 22;
      const px = Math.max(14, Math.min(width - pw - 14, item.headX - pw / 2 + nudge));
      const py = Math.max(12, item.headTopY - ph - 14);
      return { item, label, px, py, pw, ph };
    });

    // Simple vertical collision resolution if both heights & X positions are close
    const [p0, p1] = pills;
    const horizOverlap = !(p0.px + p0.pw + 8 < p1.px || p1.px + p1.pw + 8 < p0.px);
    const vertOverlap = Math.abs(p0.py - p1.py) < p0.ph + 6;
    if (horizOverlap && vertOverlap) {
      if (p0.item.cm >= p1.item.cm) {
        p0.py = Math.max(10, p1.py - p0.ph - 7);
      } else {
        p1.py = Math.max(10, p0.py - p1.ph - 7);
      }
    }

    for (let i = 0; i < pills.length; i++) {
      const p = pills[i];
      ctx.save();
      ctx.fillStyle = "rgba(24, 27, 37, 0.78)";
      ctx.strokeStyle = p.item.pillBorder;
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, p.px, p.py, p.pw, p.ph, 13);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 12.5px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f4f6fb";
      ctx.fillText(p.label, p.px + p.pw / 2, p.py + p.ph / 2 + 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    getLayout,
    getLampLightFactor,
    drawBackground,
    drawForegroundAtmosphere,
    drawRulerAndGuides
  };
})();
