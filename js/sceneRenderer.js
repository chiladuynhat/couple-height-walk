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

  const LAMP_SPACING = 300;

  // Ambient particles (bokeh / dust / sakura petals)
  const PARTICLES = Array.from({ length: 28 }, (_, i) => ({
    seed: i * 137.5,
    xFrac: (i * 0.371) % 1,
    yFrac: (i * 0.619) % 1,
    size: 1.4 + ((i * 29) % 10) * 0.24,
    speedX: 8 + ((i * 17) % 18),
    speedY: 4 + ((i * 23) % 12),
    phase: (i * 1.17) % (Math.PI * 2)
  }));

  const STARS = Array.from({ length: 34 }, (_, i) => ({
    xFrac: ((i * 73 + 19) % 100) / 100,
    yFrac: ((i * 41 + 7) % 44) / 100,
    r: 0.6 + ((i * 13) % 10) * 0.11,
    phase: i * 0.9
  }));

  function getLayout(width, height) {
    const groundY = Math.round(height * 0.835);
    const topRulerY = Math.round(height * 0.165);
    const pxPerCm = (groundY - topRulerY) / 200;
    const rulerX = Math.max(76, Math.round(width * 0.13));
    const centerX = Math.round(width * 0.545);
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

    // 1. Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, mood.skyTop);
    skyGrad.addColorStop(0.58, mood.skyMid);
    skyGrad.addColorStop(1, mood.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, groundY + 4);

    // Subtle moon / atmospheric glow in upper right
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

    // Twinkling subtle stars (dimmer in sunset)
    const starAlphaScale = mood.id === "golden-sunset" ? 0.25 : 0.72;
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 1.4 + s.phase);
      ctx.fillStyle = `rgba(255, 246, 232, ${(twinkle * starAlphaScale * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.xFrac * width, s.yFrac * groundY, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Soft rolling distant foliage / hill mounds (matching the cozy curved hills in the video)
    drawHillLayer(ctx, width, groundY, scrollPx * 0.12, 240, 62, mood.hillBack);
    drawHillLayer(ctx, width, groundY, scrollPx * 0.22 + 90, 190, 46, mood.hillFront);

    // 3. Distant city buildings with warm lit windows
    drawBuildingLayer(ctx, width, groundY, scrollPx * 0.28, FAR_BUILDINGS, FAR_SPAN, mood.buildingFar, mood.windowColor, 0.78);
    drawBuildingLayer(ctx, width, groundY, scrollPx * 0.48, NEAR_BUILDINGS, NEAR_SPAN, mood.buildingNear, mood.windowColor, 0.92);

    // 4. Streetlamps behind the couple (poles + lamp heads)
    const lamps = getLampPositions(width, scrollPx);
    const lampTopY = Math.round(layout.cmToY(164));
    for (let i = 0; i < lamps.length; i++) {
      drawLampStructure(ctx, lamps[i], lampTopY, groundY, mood);
    }

    // 5. Sidewalk & Asphalt Road
    const curbH = Math.max(8, Math.round(height * 0.025));
    const sidewalkTopY = groundY - Math.round(curbH * 0.5);

    // Sidewalk band
    ctx.fillStyle = mood.sidewalkTop;
    ctx.fillRect(0, sidewalkTopY, width, curbH + 10);

    // Sidewalk curb line
    ctx.fillStyle = mood.sidewalkEdge;
    ctx.fillRect(0, sidewalkTopY + curbH + 4, width, 4);

    // Road gradient
    const roadY = sidewalkTopY + curbH + 8;
    const roadGrad = ctx.createLinearGradient(0, roadY, 0, height);
    roadGrad.addColorStop(0, mood.roadTop);
    roadGrad.addColorStop(1, mood.roadBottom);
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, roadY, width, height - roadY);

    // Scrolling sidewalk tiles / joints
    const tileStep = 72;
    const tileOff = ((scrollPx % tileStep) + tileStep) % tileStep;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -tileOff; x < width + tileStep; x += tileStep) {
      ctx.moveTo(x, sidewalkTopY);
      ctx.lineTo(x - 10, sidewalkTopY + curbH + 4);
    }
    ctx.stroke();

    // Scrolling road dashed markings
    const dashStep = 94;
    const dashOff = ((scrollPx * 1.06) % dashStep + dashStep) % dashStep;
    const dashY = roadY + (height - roadY) * 0.5;
    ctx.fillStyle = mood.roadDash;
    for (let x = -dashOff; x < width + dashStep; x += dashStep) {
      drawRoundedRect(ctx, x, dashY - 2, 42, 4, 2);
      ctx.fill();
    }

    // Soft warm pools of light cast onto the sidewalk beneath each lamp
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

  // Draw the precision cm vertical ruler, dotted guides, and floating character height pills
  function drawRulerAndGuides(ctx, layout, coupleMeta) {
    const { rulerX, groundY, topRulerY, cmToY, width } = layout;

    ctx.save();

    // Vertical main axis line
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(rulerX, topRulerY - 8);
    ctx.lineTo(rulerX, groundY);
    ctx.stroke();

    // Subtle ground baseline across stage
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.beginPath();
    ctx.moveTo(rulerX, groundY);
    ctx.lineTo(width - 18, groundY);
    ctx.stroke();

    // Minor ticks every 20 cm, major labeled ticks every 40 cm (0, 40, 80, 120, 160, 200)
    ctx.font = '500 12px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let cm = 0; cm <= 200; cm += 20) {
      const y = cmToY(cm);
      const isMajor = cm % 40 === 0;
      ctx.strokeStyle = isMajor ? "rgba(255, 255, 255, 0.38)" : "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = isMajor ? 1.25 : 1;
      ctx.beginPath();
      ctx.moveTo(rulerX - (isMajor ? 6 : 3.5), y);
      ctx.lineTo(rulerX, y);
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = "rgba(232, 237, 246, 0.78)";
        ctx.fillText(`${cm} cm`, rulerX - 10, y);
      }
    }

    // Draw dotted guide lines & glowing ruler nodes for each character
    const items = [coupleMeta.boy, coupleMeta.girl];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const y = item.headTopY;

      // Dotted horizontal guide from ruler axis to character crown X
      ctx.save();
      ctx.strokeStyle = item.guideColor;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([2.5, 4.5]);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(rulerX + 5, y);
      ctx.lineTo(item.headX, y);
      ctx.stroke();
      ctx.restore();

      // Glowing dot on ruler axis
      ctx.fillStyle = item.dotGlow;
      ctx.beginPath();
      ctx.arc(rulerX, y, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = item.dotColor;
      ctx.beginPath();
      ctx.arc(rulerX, y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating Name + Height pills above each character, nudged slightly outward so they never cover faces/caps
    const pills = items.map((item, idx) => {
      const label = `${item.name} · ${item.cm} cm`;
      ctx.font = '600 12.5px "Be Vietnam Pro", sans-serif';
      const tw = ctx.measureText(label).width;
      const pw = tw + 24;
      const ph = 26;
      const other = items[1 - idx];
      const nudge = item.headX < other.headX ? -18 : 22;
      const px = Math.max(rulerX + 12, Math.min(width - pw - 12, item.headX - pw / 2 + nudge));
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
