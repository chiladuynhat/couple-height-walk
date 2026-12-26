window.CoupleWalk = window.CoupleWalk || {};

window.CoupleWalk.CharacterRenderer = (function () {
  // Analytical 2-bone Inverse Kinematics solver for natural elbow & knee bending
  function solveTwoBoneIK(sx, sy, tx, ty, l1, l2, bendSign) {
    const dx = tx - sx;
    const dy = ty - sy;
    const rawDist = Math.hypot(dx, dy) || 0.0001;
    const maxDist = l1 + l2 - 0.4;
    const minDist = Math.abs(l1 - l2) + 0.4;
    const dist = Math.max(minDist, Math.min(maxDist, rawDist));

    const baseAngle = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
    const angleA = Math.acos(cosA);
    const shoulderAngle = baseAngle + bendSign * angleA;

    const jx = sx + Math.cos(shoulderAngle) * l1;
    const jy = sy + Math.sin(shoulderAngle) * l1;
    const ex = sx + (dx / rawDist) * dist;
    const ey = sy + (dy / rawDist) * dist;
    return { jx, jy, ex, ey };
  }

  // C2-smooth Hermite foot trajectory + 2-bone leg IK (zero jerk at lift-off or heel-strike!)
  function computeLegPose(hipX, hipY, groundY, soleH, thighLen, shinLen, phase, strideScale, H) {
    const u = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    const strideLen = H * 0.25 * strideScale;
    const stepLift = H * 0.044 * strideScale;
    const stanceEnd = 0.55;

    let footOffsetX = 0;
    let liftY = 0;
    let footPitch = 0;

    if (u < stanceEnd) {
      // Stance phase: foot glides steadily backward on sidewalk at exact constant speed
      const s = u / stanceEnd;
      footOffsetX = (0.5 - s) * strideLen;

      if (s < 0.14) {
        const k = Math.cos((s / 0.14) * (Math.PI * 0.5));
        footPitch = -0.09 * k * k * strideScale;
        liftY = 0;
      } else if (s > 0.82) {
        const k = Math.sin(((s - 0.82) / 0.18) * (Math.PI * 0.5));
        footPitch = 0.18 * k * k * strideScale;
        liftY = H * 0.005 * k * k * strideScale;
      } else {
        footPitch = 0;
        liftY = 0;
      }
    } else {
      // Swing phase: Cubic Hermite spline matching stance backward tangent at both ends (zero velocity snap!)
      const t = (u - stanceEnd) / (1 - stanceEnd);
      const t2 = t * t;
      const t3 = t2 * t;
      const p0 = -0.5 * strideLen;
      const p1 = 0.5 * strideLen;
      // Tangent m in swing-parameter t matching stance velocity (-strideLen / stanceEnd) * (1 - stanceEnd)
      const m = -strideLen * ((1 - stanceEnd) / stanceEnd) * 0.45;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      footOffsetX = h00 * p0 + h10 * m + h01 * p1 + h11 * m;

      // Smooth bell lift curve (zero slope at lift-off and landing!)
      const liftCurve = Math.pow(Math.sin(t * Math.PI), 1.65);
      liftY = H * 0.005 * (1 - t) * strideScale + liftCurve * stepLift;

      // Smooth cosine blend for foot pitch across swing
      const pitchBlend = 0.5 - 0.5 * Math.cos(t * Math.PI);
      footPitch = (0.18 * (1 - pitchBlend) - 0.09 * pitchBlend) * strideScale;
    }

    const targetAnkleX = hipX + footOffsetX;
    const targetAnkleY = groundY - soleH - liftY;

    // Solve 2-bone IK with bendSign = -1 so the knee ALWAYS bends forward (+X) naturally
    const ik = solveTwoBoneIK(hipX, hipY, targetAnkleX, targetAnkleY, thighLen, shinLen, -1);

    return {
      hipX,
      hipY,
      kneeX: ik.jx,
      kneeY: ik.jy,
      ankleX: ik.ex,
      ankleY: ik.ey,
      footPitch
    };
  }

  // Organic staggered blink (returns 0 = open, 1 = closed)
  function getBlinkAmount(timeSec, seedOffset) {
    const cycle = 4.3;
    const t = ((timeSec + seedOffset) % cycle + cycle) % cycle;
    if (t > 0.14) return 0;
    return Math.sin((t / 0.14) * Math.PI);
  }

  // Compute skeleton landmarks calibrated so bottom of sole = groundY and crown = groundY - heightPx
  function buildSkeleton(opts) {
    const {
      x,
      groundY,
      heightPx,
      gender,
      phase,
      isWalking,
      walkBlend,
      timeSec
    } = opts;

    const isBoy = gender === "boy";
    const H = heightPx;

    // Continuous smooth walk blend (0 = calm standing breathing, 1 = full graceful stroll)
    const blend = typeof walkBlend === "number" ? walkBlend : (isWalking ? 1.0 : 0.0);
    const strideScale = blend;
    const breathe = Math.sin(timeSec * 2.1) * (H * 0.0022) * (1 - blend * 0.6);
    const walkBob = ((-Math.cos(phase * 2) * 0.5 + 0.5) * (H * 0.011)) * blend + breathe;

    // Exact anatomical landmarks calibrated so sole rests flush on groundY (0 cm) and crown hits groundY - H
    const soleH = H * 0.038;
    const thighLen = H * (isBoy ? 0.246 : 0.244);
    const shinLen = H * (isBoy ? 0.240 : 0.238);

    // Tall graceful pelvis height (nearly straight supporting leg at mid-stance, zero crouch!)
    const hipX = x;
    const hipY = groundY - soleH - (thighLen + shinLen) * 0.982 - walkBob;

    const legFront = computeLegPose(hipX, hipY, groundY, soleH, thighLen, shinLen, phase, strideScale, H);
    const legBack = computeLegPose(hipX, hipY, groundY, soleH, thighLen, shinLen, phase + Math.PI, strideScale, H);

    // Proud, upright, confident walking posture (zero forward hunch/slouch!)
    const lean = Math.sin(phase * 2 - 0.35) * 0.004 * blend;
    const headLagBob = Math.sin(phase * 2 - 0.55) * (H * 0.0024) * blend;
    const headH = H * (isBoy ? 0.132 : 0.140);
    const headW = headH * (isBoy ? 0.88 : 0.89);
    const neckLen = H * (isBoy ? 0.036 : 0.038);

    const headTopY = groundY - H - walkBob + headLagBob;
    const headCenterY = headTopY + headH * 0.56;
    const headBaseY = headCenterY + headH * 0.44;
    const shoulderY = headBaseY + neckLen;

    const torsoSpanY = Math.max(H * 0.24, hipY - shoulderY);
    const shoulderX = hipX + Math.sin(lean) * torsoSpanY;
    const waistX = hipX + Math.sin(lean) * (torsoSpanY * 0.36);
    const waistY = hipY - torsoSpanY * 0.36;

    // Keep head & neck aligned vertically right over the shoulders (no forward head poke!)
    const headBaseX = shoulderX;
    const headCenterX = shoulderX + H * 0.002;

    // Arm lengths proportional to exact torso & H
    const upperArmLen = H * (isBoy ? 0.168 : 0.160);
    const foreArmLen = H * (isBoy ? 0.156 : 0.148);

    // Default FK arm swing (opposite to same-side leg)
    const makeFKArm = (armPhase) => {
      const aSwing = Math.sin(armPhase + Math.PI) * 0.24 * strideScale;
      const elbowBend = 0.22 + Math.max(0, Math.sin(armPhase + Math.PI)) * 0.18 * strideScale;
      const ex = shoulderX + Math.sin(aSwing) * upperArmLen;
      const ey = shoulderY + Math.cos(aSwing) * upperArmLen;
      const wx = ex + Math.sin(aSwing + elbowBend) * foreArmLen;
      const wy = ey + Math.cos(aSwing + elbowBend) * foreArmLen;
      return { sx: shoulderX, sy: shoulderY, ex, ey, wx, wy };
    };

    const armFront = makeFKArm(phase);
    const armBack = makeFKArm(phase + Math.PI);

    return {
      x,
      groundY,
      H,
      isBoy,
      soleH,
      hipX,
      hipY,
      waistX,
      waistY,
      shoulderX,
      shoulderY,
      headBaseX,
      headBaseY,
      headCenterX,
      headCenterY,
      headTopY,
      headH,
      headW,
      lean,
      upperArmLen,
      foreArmLen,
      legFront,
      legBack,
      armFront,
      armBack,
      phase,
      walkBob
    };
  }

  // Apply 2-bone IK so trailing character's front hand gently holds leading character's back hand
  function applyHandHoldingIK(trailingSkel, leadingSkel, phase, isWalking) {
    const swayX = isWalking ? Math.sin(phase) * (trailingSkel.H * 0.018) : 0;
    const swayY = isWalking ? Math.cos(phase * 2) * (trailingSkel.H * 0.004) : 0;

    // Clasp sits warmly right between their close shoulders at natural hanging wrist height
    const midX = trailingSkel.shoulderX * 0.44 + leadingSkel.shoulderX * 0.56 + swayX;
    const trailNaturalY = trailingSkel.shoulderY + (trailingSkel.upperArmLen + trailingSkel.foreArmLen) * 0.90;
    const leadNaturalY = leadingSkel.shoulderY + (leadingSkel.upperArmLen + leadingSkel.foreArmLen) * 0.90;
    // Slightly higher toward the shorter partner's wrist so neither arm stretches awkwardly straight
    const midY = Math.min(trailNaturalY, leadNaturalY) * 0.58 + Math.max(trailNaturalY, leadNaturalY) * 0.42 + swayY;

    // Trailing arm elbow bends gently back (+1); leading arm bends naturally depending on reach
    const trailIK = solveTwoBoneIK(
      trailingSkel.shoulderX,
      trailingSkel.shoulderY,
      midX,
      midY,
      trailingSkel.upperArmLen,
      trailingSkel.foreArmLen,
      1
    );

    const leadBendSign = midX >= leadingSkel.shoulderX - leadingSkel.H * 0.045 ? 1 : -1;
    const leadIK = solveTwoBoneIK(
      leadingSkel.shoulderX,
      leadingSkel.shoulderY,
      trailIK.ex,
      trailIK.ey,
      leadingSkel.upperArmLen,
      leadingSkel.foreArmLen,
      leadBendSign
    );

    const claspX = (trailIK.ex + leadIK.ex) * 0.5;
    const claspY = (trailIK.ey + leadIK.ey) * 0.5;

    const finalTrail = solveTwoBoneIK(
      trailingSkel.shoulderX,
      trailingSkel.shoulderY,
      claspX,
      claspY,
      trailingSkel.upperArmLen,
      trailingSkel.foreArmLen,
      1
    );
    const finalLead = solveTwoBoneIK(
      leadingSkel.shoulderX,
      leadingSkel.shoulderY,
      claspX,
      claspY,
      leadingSkel.upperArmLen,
      leadingSkel.foreArmLen,
      leadBendSign
    );

    trailingSkel.armFront = {
      sx: trailingSkel.shoulderX,
      sy: trailingSkel.shoulderY,
      ex: finalTrail.jx,
      ey: finalTrail.jy,
      wx: finalTrail.ex,
      wy: finalTrail.ey,
      isHolding: true
    };
    leadingSkel.armBack = {
      sx: leadingSkel.shoulderX,
      sy: leadingSkel.shoulderY,
      ex: finalLead.jx,
      ey: finalLead.jy,
      wx: finalLead.ex,
      wy: finalLead.ey,
      isHolding: true
    };

    return {
      claspX,
      claspY,
      trailingAngle: Math.atan2(finalTrail.ey - finalTrail.jy, finalTrail.ex - finalTrail.jx),
      leadingAngle: Math.atan2(finalLead.ey - finalLead.jy, finalLead.ex - finalLead.jx),
      trailingIsBoy: trailingSkel.isBoy
    };
  }

  // Helper: draw smooth solid tapered limb capsule (zero self-intersection holes at joints!)
  function drawTaperedSegment(ctx, x1, y1, x2, y2, r1, r2, fillStyle) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
    ctx.lineTo(x2 - nx * r2, y2 - ny * r2);
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x1, y1, r1, 0, Math.PI * 2);
    ctx.arc(x2, y2, r2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Detailed Shoe renderer (sneakers, platform sneakers, loafers, Mary Janes, heels)
  function drawShoe(ctx, leg, soleH, H, outfit, isBoy, isBack) {
    ctx.save();
    ctx.translate(leg.ankleX, leg.ankleY);
    ctx.rotate(leg.footPitch);

    const shoeLen = H * (isBoy ? 0.112 : 0.095);
    const heelBack = -shoeLen * 0.28;
    const toeFront = shoeLen * 0.72;
    const bottomY = soleH;
    const topY = -soleH * 0.25;

    const mainCol = isBack ? darkenHex(outfit.shoeColor, 0.82) : outfit.shoeColor;
    const soleCol = isBack ? darkenHex(outfit.soleColor, 0.82) : outfit.soleColor;
    const accentCol = isBack ? darkenHex(outfit.shoeAccent, 0.82) : outfit.shoeAccent;

    if (!isBoy && outfit.shoeStyle === "heel") {
      // Elegant low-heel ankle-strap pump
      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(heelBack, topY + soleH * 0.3);
      ctx.lineTo(heelBack + shoeLen * 0.14, bottomY);
      ctx.lineTo(heelBack + shoeLen * 0.25, bottomY);
      ctx.lineTo(heelBack + shoeLen * 0.27, bottomY - soleH * 0.45);
      ctx.quadraticCurveTo(shoeLen * 0.25, bottomY - soleH * 0.35, toeFront, bottomY);
      ctx.quadraticCurveTo(toeFront + shoeLen * 0.08, bottomY - soleH * 0.4, toeFront - shoeLen * 0.12, topY + soleH * 0.45);
      ctx.quadraticCurveTo(shoeLen * 0.12, topY + soleH * 0.7, heelBack + shoeLen * 0.16, topY + soleH * 0.2);
      ctx.closePath();
      ctx.fill();

      // Delicate ankle strap
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = Math.max(1.2, H * 0.006);
      ctx.beginPath();
      ctx.moveTo(heelBack + shoeLen * 0.06, topY + soleH * 0.1);
      ctx.lineTo(shoeLen * 0.18, topY + soleH * 0.15);
      ctx.stroke();
    } else if (!isBoy && outfit.shoeStyle === "maryjane") {
      // Glossy Mary Jane with chunky sole & gold buckle strap
      ctx.fillStyle = soleCol;
      ctx.beginPath();
      ctx.roundRect(heelBack, bottomY - soleH * 0.48, shoeLen, soleH * 0.48, soleH * 0.22);
      ctx.fill();

      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(heelBack + 1, bottomY - soleH * 0.38);
      ctx.lineTo(heelBack + 2, topY + soleH * 0.12);
      ctx.quadraticCurveTo(shoeLen * 0.12, topY + soleH * 0.65, shoeLen * 0.35, topY + soleH * 0.48);
      ctx.quadraticCurveTo(toeFront, topY + soleH * 0.32, toeFront, bottomY - soleH * 0.38);
      ctx.closePath();
      ctx.fill();

      // Strap across instep
      ctx.strokeStyle = mainCol;
      ctx.lineWidth = Math.max(1.6, H * 0.008);
      ctx.beginPath();
      ctx.moveTo(shoeLen * 0.05, topY + soleH * 0.32);
      ctx.lineTo(shoeLen * 0.28, topY + soleH * 0.45);
      ctx.stroke();

      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.arc(shoeLen * 0.18, topY + soleH * 0.39, H * 0.0055, 0, Math.PI * 2);
      ctx.fill();
    } else if (!isBoy && outfit.shoeStyle === "boot") {
      // Sleek minimalist ankle boot with low block heel
      ctx.fillStyle = soleCol;
      ctx.beginPath();
      ctx.roundRect(heelBack, bottomY - soleH * 0.42, shoeLen, soleH * 0.42, soleH * 0.16);
      ctx.fill();

      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(heelBack + 1, bottomY - soleH * 0.34);
      ctx.lineTo(heelBack + 1, -soleH * 1.45);
      ctx.lineTo(shoeLen * 0.24, -soleH * 1.45);
      ctx.lineTo(shoeLen * 0.28, topY + soleH * 0.28);
      ctx.quadraticCurveTo(toeFront, topY + soleH * 0.28, toeFront, bottomY - soleH * 0.34);
      ctx.closePath();
      ctx.fill();

      // Subtle side gusset & pull seam
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = Math.max(1.0, H * 0.004);
      ctx.beginPath();
      ctx.moveTo(heelBack + shoeLen * 0.16, -soleH * 1.32);
      ctx.lineTo(heelBack + shoeLen * 0.16, bottomY - soleH * 0.52);
      ctx.stroke();
    } else if (isBoy && outfit.shoeStyle === "loafer") {
      // Polished leather gentleman loafer
      ctx.fillStyle = soleCol;
      ctx.beginPath();
      ctx.roundRect(heelBack, bottomY - soleH * 0.36, shoeLen, soleH * 0.36, soleH * 0.15);
      ctx.fill();

      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(heelBack, bottomY - soleH * 0.3);
      ctx.lineTo(heelBack + 2, topY + soleH * 0.05);
      ctx.quadraticCurveTo(shoeLen * 0.22, topY + soleH * 0.25, toeFront - shoeLen * 0.1, topY + soleH * 0.45);
      ctx.quadraticCurveTo(toeFront + shoeLen * 0.05, bottomY - soleH * 0.45, toeFront, bottomY - soleH * 0.3);
      ctx.closePath();
      ctx.fill();

      // Subtle highlight along leather vamp
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(shoeLen * 0.15, topY + soleH * 0.45);
      ctx.quadraticCurveTo(shoeLen * 0.42, topY + soleH * 0.45, toeFront - shoeLen * 0.16, topY + soleH * 0.58);
      ctx.stroke();
    } else {
      // Clean stylized minimalist / platform sneaker
      const soleThickness = outfit.shoeStyle === "platform" ? soleH * 0.56 : soleH * 0.42;

      // Upper body
      ctx.fillStyle = mainCol;
      ctx.beginPath();
      ctx.moveTo(heelBack + 1, bottomY - soleThickness + 1);
      ctx.lineTo(heelBack + 2, topY + soleH * 0.05);
      ctx.quadraticCurveTo(shoeLen * 0.12, topY + soleH * 0.18, shoeLen * 0.36, topY + soleH * 0.35);
      ctx.quadraticCurveTo(toeFront - shoeLen * 0.04, topY + soleH * 0.38, toeFront, bottomY - soleThickness + 1);
      ctx.closePath();
      ctx.fill();

      // Heel accent tab
      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.roundRect(heelBack + 1, topY + soleH * 0.08, shoeLen * 0.2, soleH * 0.42, 2);
      ctx.fill();

      // Crisp midsole
      ctx.fillStyle = soleCol;
      ctx.beginPath();
      ctx.roundRect(heelBack, bottomY - soleThickness, shoeLen + 1, soleThickness, soleThickness * 0.42);
      ctx.fill();

      // Subtle lace strokes
      ctx.strokeStyle = "rgba(120, 128, 145, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(shoeLen * 0.18, topY + soleH * 0.28);
      ctx.lineTo(shoeLen * 0.28, topY + soleH * 0.34);
      ctx.moveTo(shoeLen * 0.26, topY + soleH * 0.34);
      ctx.lineTo(shoeLen * 0.36, topY + soleH * 0.39);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Draw one leg (tailored pants, wide-leg flowing trousers, or slender leg + sock for skirts)
  function drawLeg(ctx, skel, leg, outfit, isBack) {
    const { H, isBoy, soleH } = skel;
    const isSkirtOrDress = !isBoy && (outfit.bottomStyle === "pleated-skirt" || outfit.bottomStyle === "midi-dress");

    if (isSkirtOrDress) {
      const skinTone = isBack ? "#e5bfa9" : "#fbe0d0";
      const thighR = H * 0.029;
      const kneeR = H * 0.022;
      const ankleR = H * 0.015;

      drawTaperedSegment(ctx, leg.hipX, leg.hipY, leg.kneeX, leg.kneeY, thighR, kneeR, skinTone);
      drawTaperedSegment(ctx, leg.kneeX, leg.kneeY, leg.ankleX, leg.ankleY, kneeR, ankleR, skinTone);

      // Mid-calf white socks for pleated skirt outfit
      if (outfit.sockColor) {
        const sockStartX = leg.kneeX + (leg.ankleX - leg.kneeX) * 0.52;
        const sockStartY = leg.kneeY + (leg.ankleY - leg.kneeY) * 0.52;
        const sockCol = isBack ? darkenHex(outfit.sockColor, 0.85) : outfit.sockColor;
        drawTaperedSegment(ctx, sockStartX, sockStartY, leg.ankleX, leg.ankleY, ankleR * 1.18, ankleR * 1.06, sockCol);
      }

      drawShoe(ctx, leg, soleH, H, outfit, isBoy, isBack);
      return;
    }

    // Pants / Wide-leg flowing trousers
    const baseCol = isBoy ? outfit.pantsColor : outfit.bottomColor;
    const shadowCol = isBoy ? outfit.pantsShadow : outfit.bottomShadow;
    const fillCol = isBack ? shadowCol : baseCol;

    const isWide = !isBoy && outfit.bottomStyle === "wide-pants";
    const isRelaxed = isBoy && outfit.pantsStyle === "relaxed";

    const hipR = H * (isWide ? 0.044 : isBoy ? 0.045 : 0.040);
    const kneeR = H * (isWide ? 0.041 : isRelaxed ? 0.036 : 0.031);
    const cuffR = H * (isWide ? 0.046 : isRelaxed ? 0.033 : 0.026);

    // Draw shoe slightly tucked behind cuff for wide-leg trousers
    if (isWide) {
      drawShoe(ctx, leg, soleH, H, outfit, isBoy, isBack);
    }

    // Smooth pant polygon from hip -> knee -> ankle hem (avoids harsh circle joints)
    const drawPantCloth = () => {
      const dx1 = leg.kneeX - leg.hipX;
      const dy1 = leg.kneeY - leg.hipY;
      const len1 = Math.hypot(dx1, dy1) || 1;
      const nx1 = -dy1 / len1;
      const ny1 = dx1 / len1;

      const dx2 = leg.ankleX - leg.kneeX;
      const dy2 = leg.ankleY - leg.kneeY;
      const len2 = Math.hypot(dx2, dy2) || 1;
      const nx2 = -dy2 / len2;
      const ny2 = dx2 / len2;

      const nkxRaw = nx1 + nx2;
      const nkyRaw = ny1 + ny2;
      const nkLen = Math.hypot(nkxRaw, nkyRaw) || 1;
      const nkx = nkxRaw / nkLen;
      const nky = nkyRaw / nkLen;

      // Hem drapes neatly to top of shoe midsole without ever poking below the sole
      const hemExt = isWide ? soleH * 0.18 : -soleH * 0.04;
      const hemX = leg.ankleX + (dx2 / len2) * hemExt;
      const hemY = leg.ankleY + (dy2 / len2) * hemExt;

      // Two-segment articulated trouser polygon following true thigh -> knee -> cuff silhouette
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.moveTo(leg.hipX + nx1 * hipR, leg.hipY + ny1 * hipR);
      ctx.lineTo(leg.kneeX + nkx * kneeR, leg.kneeY + nky * kneeR);
      ctx.lineTo(hemX + nx2 * cuffR, hemY + ny2 * cuffR);
      ctx.lineTo(hemX - nx2 * cuffR, hemY - ny2 * cuffR);
      ctx.lineTo(leg.kneeX - nkx * kneeR, leg.kneeY - nky * kneeR);
      ctx.lineTo(leg.hipX - nx1 * hipR, leg.hipY - ny1 * hipR);
      ctx.closePath();
      ctx.fill();

      // Smooth rounded hip & knee caps for seamless silhouette
      ctx.beginPath();
      ctx.arc(leg.hipX, leg.hipY, hipR * 0.98, 0, Math.PI * 2);
      ctx.arc(leg.kneeX, leg.kneeY, kneeR * 0.94, 0, Math.PI * 2);
      ctx.fill();

      // Subtle center-crease / fabric highlight on front leg
      if (!isBack) {
        ctx.strokeStyle = isWide ? "rgba(180, 170, 175, 0.32)" : "rgba(255, 255, 255, 0.08)";
        ctx.lineWidth = Math.max(1, H * 0.0045);
        ctx.beginPath();
        ctx.moveTo(leg.hipX + nx1 * hipR * 0.3, leg.hipY + H * 0.03);
        ctx.lineTo(leg.kneeX + nkx * kneeR * 0.25, leg.kneeY);
        ctx.lineTo(hemX + nx2 * cuffR * 0.2, hemY - 2);
        ctx.stroke();
      }
    };

    drawPantCloth();

    if (!isWide) {
      drawShoe(ctx, leg, soleH, H, outfit, isBoy, isBack);
    }
  }

  // Flowing Skirt or Midi Dress (layered between back leg and front leg or draping over both)
  function drawSkirtOrDressBottom(ctx, skel, outfit) {
    const { H, waistX, waistY, legFront, legBack, phase } = skel;
    const isMidi = outfit.bottomStyle === "midi-dress";
    const skirtLen = H * (isMidi ? 0.34 : 0.175);

    const strideSpread = Math.abs(legFront.kneeX - legBack.kneeX);
    const swayBack = -H * (isMidi ? 0.075 : 0.052) - strideSpread * 0.28 + Math.sin(phase * 2) * (H * 0.008);
    const swayFront = H * (isMidi ? 0.078 : 0.056) + strideSpread * 0.32;

    const topW = H * 0.044;
    const hemY = waistY + skirtLen;

    // Back hem depth shadow
    ctx.fillStyle = outfit.bottomShadow;
    ctx.beginPath();
    ctx.moveTo(waistX - topW, waistY);
    ctx.quadraticCurveTo(waistX + swayBack * 0.55, waistY + skirtLen * 0.55, waistX + swayBack - H * 0.014, hemY - H * 0.006);
    ctx.lineTo(waistX + swayFront + H * 0.01, hemY - H * 0.004);
    ctx.quadraticCurveTo(waistX + swayFront * 0.55, waistY + skirtLen * 0.55, waistX + topW, waistY);
    ctx.closePath();
    ctx.fill();

    // Main flowing fabric silhouette
    ctx.fillStyle = outfit.bottomColor;
    ctx.beginPath();
    ctx.moveTo(waistX - topW * 0.92, waistY);
    ctx.quadraticCurveTo(waistX + swayBack * 0.5, waistY + skirtLen * 0.55, waistX + swayBack, hemY);
    ctx.quadraticCurveTo(waistX + (swayBack + swayFront) * 0.5, hemY + H * (isMidi ? 0.018 : 0.01), waistX + swayFront, hemY - H * 0.006);
    ctx.quadraticCurveTo(waistX + swayFront * 0.55, waistY + skirtLen * 0.55, waistX + topW * 0.95, waistY);
    ctx.closePath();
    ctx.fill();

    // Crisp pleats or chiffon folds
    const foldCount = isMidi ? 3 : 4;
    ctx.strokeStyle = isMidi ? "rgba(255, 255, 255, 0.18)" : "rgba(15, 18, 30, 0.32)";
    ctx.lineWidth = Math.max(1, H * 0.0045);
    for (let i = 1; i <= foldCount; i++) {
      const t = i / (foldCount + 1);
      const tx = waistX - topW * 0.85 + t * (topW * 1.75);
      const bx = waistX + swayBack + t * (swayFront - swayBack);
      ctx.beginPath();
      ctx.moveTo(tx, waistY + H * 0.012);
      ctx.quadraticCurveTo((tx + bx) * 0.5, waistY + skirtLen * 0.58, bx, hemY - H * 0.004);
      ctx.stroke();
    }

    // Cinched waistband / ribbon belt
    ctx.fillStyle = isMidi ? outfit.outerHighlight : outfit.bottomShadow;
    ctx.beginPath();
    ctx.roundRect(waistX - topW, waistY - H * 0.01, topW * 2, H * 0.02, 2);
    ctx.fill();
  }

  // Draw one arm (sleeve + cuff + graceful hand)
  function drawArm(ctx, skel, arm, outfit, isBack, rimBoost) {
    const { H, isBoy } = skel;
    const upperR = H * (isBoy ? 0.027 : 0.021);
    const elbowR = H * (isBoy ? 0.023 : 0.018);
    const wristR = H * (isBoy ? 0.018 : 0.014);

    const sleeveBase = isBoy && outfit.sleeveColor ? outfit.sleeveColor : outfit.outerColor;
    const sleeveCol = isBack ? darkenHex(sleeveBase, 0.78) : sleeveBase;
    const skinCol = isBoy
      ? isBack ? "#d6ab90" : "#f3d4bd"
      : isBack ? "#e2baa3" : "#fce0d0";

    // Puffed sleeve option for chiffon dress
    const uR = !isBoy && outfit.topStyle === "dress" ? upperR * 1.38 : upperR;

    drawTaperedSegment(ctx, arm.sx, arm.sy, arm.ex, arm.ey, uR, elbowR, sleeveCol);
    drawTaperedSegment(ctx, arm.ex, arm.ey, arm.wx, arm.wy, elbowR, wristR * 1.15, sleeveCol);

    // Subtle sleeve depth outline & cuff accent so front arm reads cleanly against torso
    if (!isBack) {
      ctx.save();
      ctx.strokeStyle = "rgba(18, 16, 26, 0.22)";
      ctx.lineWidth = Math.max(1.0, H * 0.0042);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(arm.sx - upperR * 0.85, arm.sy + H * 0.015);
      ctx.lineTo(arm.ex - elbowR * 0.85, arm.ey);
      ctx.lineTo(arm.wx - wristR * 0.9, arm.wy);
      ctx.stroke();
      ctx.restore();

      const cuffCol = outfit.collarColor || outfit.outerHighlight || "rgba(255,255,255,0.25)";
      ctx.strokeStyle = cuffCol;
      ctx.lineWidth = Math.max(1.4, H * 0.0068);
      const dx = arm.wx - arm.ex;
      const dy = arm.wy - arm.ey;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      ctx.beginPath();
      ctx.moveTo(arm.wx + nx * wristR * 1.15, arm.wy + ny * wristR * 1.15);
      ctx.lineTo(arm.wx - nx * wristR * 1.15, arm.wy - ny * wristR * 1.15);
      ctx.stroke();
    }

    // Skip individual hand ellipse while holding hands — drawClaspedHands renders one clean interlocked clasp!
    if (!arm.isHolding) {
      const handAngle = Math.atan2(arm.wy - arm.ey, arm.wx - arm.ex);
      ctx.save();
      ctx.translate(arm.wx, arm.wy);
      ctx.rotate(handAngle);
      ctx.fillStyle = skinCol;
      ctx.beginPath();
      ctx.ellipse(H * 0.015, 0, H * 0.020, H * 0.012, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle rim light along top edge of front arm
    if (!isBack && rimBoost > 0.08) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 165, ${(rimBoost * 0.34).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.1, H * 0.005);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(arm.sx + upperR * 0.7, arm.sy);
      ctx.lineTo(arm.ex + elbowR * 0.7, arm.ey);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Tailored Torso (jackets, trench coat, varsity, feminine fitted cardigan, tweed, dress)
  function drawTorso(ctx, skel, outfit, accessories, rimBoost) {
    const { H, isBoy, shoulderX, shoulderY, waistX, waistY, hipX, hipY, phase } = skel;

    const chestFront = H * (isBoy ? 0.078 : 0.062);
    const chestBack = H * (isBoy ? 0.072 : 0.044);
    const waistFront = H * (isBoy ? 0.064 : 0.038);
    const waistBack = H * (isBoy ? 0.060 : 0.036);
    const bustY = shoulderY + (waistY - shoulderY) * 0.44;
    const hemY = isBoy
      ? outfit.topStyle === "trench" ? hipY + H * 0.145 : hipY + H * 0.005
      : outfit.topStyle === "cardigan" || outfit.topStyle === "tweed" ? waistY + H * 0.025 : waistY + H * 0.012;

    // 1. Inner shirt / turtleneck / camisole base
    ctx.fillStyle = outfit.innerColor;
    ctx.beginPath();
    ctx.moveTo(shoulderX - chestBack * 0.72, shoulderY - H * 0.010);
    if (isBoy) {
      ctx.lineTo(shoulderX + chestFront * 0.88, shoulderY - H * 0.004);
      ctx.quadraticCurveTo(waistX + waistFront * 1.06, waistY, hipX + waistFront * 0.98, hipY + H * 0.024);
      ctx.lineTo(hipX - waistBack * 0.94, hipY + H * 0.024);
      ctx.quadraticCurveTo(waistX - waistBack * 0.95, waistY, shoulderX - chestBack * 0.72, shoulderY - H * 0.010);
    } else {
      // Soft slender feminine contour (gentle bust -> nipped waist -> delicate hip)
      ctx.quadraticCurveTo(shoulderX + chestFront * 1.05, bustY, waistX + waistFront * 1.02, waistY);
      ctx.quadraticCurveTo(hipX + waistFront * 1.18, hipY - H * 0.01, hipX + waistFront * 1.12, hipY + H * 0.012);
      ctx.lineTo(hipX - waistBack * 1.18, hipY + H * 0.012);
      ctx.quadraticCurveTo(waistX - waistBack * 0.92, waistY, shoulderX - chestBack * 0.72, shoulderY - H * 0.010);
    }
    ctx.closePath();
    ctx.fill();

    // Turtleneck / dainty neckline collar
    if (isBoy) {
      ctx.fillStyle = outfit.collarColor;
      ctx.beginPath();
      ctx.roundRect(shoulderX - H * 0.020, shoulderY - H * 0.032, H * 0.044, H * 0.026, H * 0.008);
      ctx.fill();
    } else {
      // Soft delicate scoop/ribbon neckline detail
      ctx.fillStyle = outfit.innerColor;
      ctx.beginPath();
      ctx.ellipse(shoulderX + H * 0.004, shoulderY - H * 0.006, H * 0.024, H * 0.010, 0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Outer structured garment (smooth rounded upper back shoulder!)
    const coatSway = isBoy && outfit.topStyle === "trench" ? -H * 0.032 - Math.abs(Math.sin(phase)) * H * 0.016 : 0;

    ctx.fillStyle = outfit.outerColor;
    ctx.beginPath();
    ctx.moveTo(shoulderX - chestBack * 0.62, shoulderY - H * 0.016);
    ctx.quadraticCurveTo(shoulderX, shoulderY - H * 0.026, shoulderX + chestFront * 0.74, shoulderY + H * 0.008);

    if (isBoy) {
      const frontCut = outfit.topStyle === "trench" ? 0.62 : outfit.topStyle === "shirt" || outfit.topStyle === "hoodie" ? 0.92 : outfit.topStyle === "blazer" ? 0.74 : 0.78;
      ctx.quadraticCurveTo(waistX + waistFront * 1.04, waistY, waistX + waistFront * frontCut, hemY);
      ctx.lineTo(waistX - waistBack * 1.02 + coatSway, hemY + (outfit.topStyle === "trench" ? H * 0.01 : 0));
      ctx.bezierCurveTo(
        waistX - waistBack * 0.96, waistY,
        shoulderX - chestBack * 0.90, shoulderY + H * 0.02,
        shoulderX - chestBack * 0.60, shoulderY - H * 0.016
      );
    } else {
      // Fitted feminine cardigan / tweed / dress / sweater / blouse bodice with straight upright back
      const frontCut = outfit.topStyle === "cardigan" ? 0.80 : outfit.topStyle === "sweater" ? 1.02 : 0.94;
      ctx.bezierCurveTo(
        shoulderX + chestFront * 1.08, bustY,
        waistX + waistFront * 1.08, waistY - H * 0.01,
        waistX + waistFront * frontCut, hemY
      );
      ctx.lineTo(waistX - waistBack * 1.06, hemY);
      ctx.bezierCurveTo(
        waistX - waistBack * 0.90, waistY,
        shoulderX - chestBack * 0.88, shoulderY + H * 0.018,
        shoulderX - chestBack * 0.60, shoulderY - H * 0.016
      );
    }
    ctx.closePath();
    ctx.fill();

    // Boy outfit details: shirt tie, hoodie hood, blazer lapel, trench/bomber lapel, varsity hem
    if (isBoy && (outfit.topStyle === "trench" || outfit.topStyle === "bomber" || outfit.topStyle === "blazer")) {
      ctx.fillStyle = outfit.outerHighlight;
      ctx.beginPath();
      ctx.moveTo(shoulderX + chestFront * 0.32, shoulderY - H * 0.014);
      ctx.lineTo(shoulderX + chestFront * 0.85, shoulderY + H * 0.036);
      ctx.lineTo(shoulderX + chestFront * 0.48, shoulderY + H * (outfit.topStyle === "blazer" ? 0.095 : 0.072));
      ctx.lineTo(shoulderX + chestFront * 0.14, shoulderY + H * 0.012);
      ctx.closePath();
      ctx.fill();

      if (outfit.topStyle === "blazer") {
        // Subtle front blazer button
        ctx.fillStyle = "#22181c";
        ctx.beginPath();
        ctx.arc(waistX + waistFront * 0.64, waistY - H * 0.012, H * 0.0055, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isBoy && outfit.topStyle === "shirt") {
      // Crisp pointed dress-shirt collar
      ctx.fillStyle = outfit.outerHighlight;
      ctx.beginPath();
      ctx.moveTo(shoulderX + H * 0.004, shoulderY - H * 0.018);
      ctx.lineTo(shoulderX + chestFront * 0.72, shoulderY + H * 0.016);
      ctx.lineTo(shoulderX + chestFront * 0.28, shoulderY + H * 0.022);
      ctx.closePath();
      ctx.fill();

      // Subtle sleek navy necktie
      if (outfit.tieColor) {
        ctx.fillStyle = outfit.tieColor;
        ctx.beginPath();
        ctx.moveTo(shoulderX + chestFront * 0.56, shoulderY + H * 0.004);
        ctx.lineTo(shoulderX + chestFront * 0.72, shoulderY + H * 0.008);
        ctx.lineTo(waistX + waistFront * 0.84, waistY + H * 0.018);
        ctx.lineTo(waistX + waistFront * 0.72, waistY + H * 0.034);
        ctx.lineTo(waistX + waistFront * 0.60, waistY + H * 0.018);
        ctx.closePath();
        ctx.fill();
      }

      // Clean leather belt band at hem
      ctx.fillStyle = "#1b1d24";
      ctx.fillRect(hipX - waistBack * 0.96, hemY - H * 0.012, (waistBack + waistFront) * 0.95, H * 0.014);
    }

    if (isBoy && outfit.topStyle === "hoodie") {
      // Soft folded hood draped neatly behind upper back & neck
      ctx.fillStyle = outfit.outerShadow;
      ctx.beginPath();
      ctx.moveTo(shoulderX - chestBack * 0.35, shoulderY - H * 0.022);
      ctx.quadraticCurveTo(shoulderX - chestBack * 1.28, shoulderY - H * 0.018, shoulderX - chestBack * 1.15, shoulderY + H * 0.055);
      ctx.quadraticCurveTo(shoulderX - chestBack * 0.72, shoulderY + H * 0.042, shoulderX - chestBack * 0.45, shoulderY + H * 0.018);
      ctx.closePath();
      ctx.fill();

      // Subtle front kangaroo pocket seam & ribbed hem
      ctx.fillStyle = outfit.outerShadow;
      ctx.fillRect(waistX - waistBack * 1.02, hemY - H * 0.015, (waistBack + waistFront) * 0.98, H * 0.015);
      ctx.strokeStyle = "rgba(242, 240, 236, 0.72)";
      ctx.lineWidth = Math.max(1.0, H * 0.004);
      ctx.beginPath();
      ctx.moveTo(shoulderX + chestFront * 0.62, shoulderY + H * 0.01);
      ctx.lineTo(shoulderX + chestFront * 0.64, shoulderY + H * 0.072);
      ctx.stroke();
    }

    if (isBoy && outfit.topStyle === "varsity") {
      ctx.fillStyle = outfit.sleeveColor;
      ctx.fillRect(waistX - waistBack * 1.04, hemY - H * 0.014, (waistBack + waistFront) * 0.96, H * 0.014);
    }

    // Girl outfit details: cardigan/tweed buttons, cozy knit sweater rib, sailor blouse bow
    if (!isBoy && (outfit.topStyle === "cardigan" || outfit.topStyle === "tweed")) {
      ctx.fillStyle = outfit.buttonColor;
      for (let i = 0; i < 3; i++) {
        const t = 0.25 + i * 0.26;
        const bx = shoulderX + chestFront * 0.68 * (1 - t * 0.12);
        const by = shoulderY + (hemY - shoulderY) * t;
        ctx.beginPath();
        ctx.arc(bx, by, H * 0.0058, 0, Math.PI * 2);
        ctx.fill();
      }
      if (outfit.topStyle === "tweed") {
        ctx.strokeStyle = outfit.innerColor;
        ctx.lineWidth = Math.max(1.3, H * 0.006);
        ctx.beginPath();
        ctx.moveTo(waistX - waistBack * 1.04, hemY - 1);
        ctx.lineTo(waistX + waistFront * 0.86, hemY - 1);
        ctx.stroke();
      }
    }

    if (!isBoy && outfit.topStyle === "sweater") {
      // Soft knit turtleneck/ribbed collar & hem band
      ctx.fillStyle = outfit.outerShadow;
      ctx.fillRect(waistX - waistBack * 1.08, hemY - H * 0.016, (waistBack + waistFront) * 1.06, H * 0.016);
      ctx.fillStyle = outfit.outerHighlight;
      ctx.beginPath();
      ctx.roundRect(shoulderX - H * 0.022, shoulderY - H * 0.028, H * 0.048, H * 0.026, H * 0.009);
      ctx.fill();
    }

    if (!isBoy && outfit.topStyle === "blouse") {
      // Crisp sailor / peter-pan collar drape
      ctx.fillStyle = outfit.collarBowColor || "#425e8f";
      ctx.beginPath();
      ctx.moveTo(shoulderX - chestBack * 0.88, shoulderY - H * 0.012);
      ctx.lineTo(shoulderX + chestFront * 0.72, shoulderY + H * 0.018);
      ctx.lineTo(shoulderX + chestFront * 0.56, shoulderY + H * 0.044);
      ctx.lineTo(shoulderX - chestBack * 0.96, shoulderY + H * 0.032);
      ctx.closePath();
      ctx.fill();

      // Dainty ribbon bow tie at chest
      const bowX = shoulderX + chestFront * 0.76;
      const bowY = shoulderY + H * 0.036;
      ctx.fillStyle = outfit.collarBowColor || "#425e8f";
      ctx.beginPath();
      ctx.moveTo(bowX, bowY);
      ctx.lineTo(bowX + H * 0.022, bowY + H * 0.042);
      ctx.lineTo(bowX + H * 0.008, bowY + H * 0.045);
      ctx.lineTo(bowX - H * 0.004, bowY + H * 0.01);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(bowX + H * 0.006, bowY - H * 0.002, H * 0.013, H * 0.008, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle fabric shading on back side of torso
    ctx.fillStyle = "rgba(10, 12, 20, 0.14)";
    ctx.beginPath();
    ctx.moveTo(shoulderX - chestBack * 0.62, shoulderY - H * 0.012);
    ctx.bezierCurveTo(
      shoulderX - chestBack * 1.04, shoulderY + H * 0.02,
      waistX - waistBack * 1.06, waistY,
      waistX - waistBack * 1.06 + coatSway, hemY
    );
    ctx.lineTo(waistX - waistBack * 0.50 + coatSway * 0.5, hemY);
    ctx.quadraticCurveTo(waistX - waistBack * 0.50, waistY, shoulderX - chestBack * 0.45, shoulderY);
    ctx.closePath();
    ctx.fill();

    // Crossbody bag / mini shoulder bag accessory
    if (accessories.bag) {
      drawCrossbodyBag(ctx, skel, outfit);
    }

    // Cozy knitted scarf accessory (wrapped neck + softly fluttering tail behind shoulder)
    if (accessories.scarf) {
      drawScarf(ctx, skel, outfit);
    }

    // Dynamic golden rim-light along top of shoulder & chest when under streetlamp
    if (rimBoost > 0.06) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 160, ${(rimBoost * 0.45).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.4, H * 0.0065);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(shoulderX - chestBack * 0.5, shoulderY - H * 0.016);
      ctx.quadraticCurveTo(shoulderX + chestFront * 0.2, shoulderY - H * 0.022, shoulderX + chestFront * 0.72, shoulderY + H * 0.012);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCrossbodyBag(ctx, skel, outfit) {
    const { H, isBoy, shoulderX, shoulderY, hipX, hipY, phase } = skel;
    const bagSway = Math.sin(phase) * (H * 0.008);

    // Diagonal strap across torso
    ctx.save();
    ctx.strokeStyle = outfit.bagStrap;
    ctx.lineWidth = Math.max(1.8, H * (isBoy ? 0.012 : 0.0075));
    ctx.beginPath();
    ctx.moveTo(shoulderX + H * 0.02, shoulderY - H * 0.012);
    ctx.quadraticCurveTo(shoulderX - H * 0.015, (shoulderY + hipY) * 0.5, hipX - H * 0.042 + bagSway, hipY - H * 0.02);
    ctx.stroke();

    // Structured bag body resting cleanly on hip
    const bw = H * (isBoy ? 0.072 : 0.056);
    const bh = H * (isBoy ? 0.078 : 0.048);
    const bx = hipX - H * 0.052 - bw * 0.4 + bagSway;
    const by = hipY - bh * 0.45;

    ctx.fillStyle = outfit.bagColor;
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, H * 0.01);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Flap stitch & tiny clasp
    ctx.strokeStyle = "rgba(0, 0, 0, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 2, by + bh * 0.36);
    ctx.lineTo(bx + bw - 2, by + bh * 0.36);
    ctx.stroke();

    ctx.fillStyle = "#e2c37c";
    ctx.beginPath();
    ctx.arc(bx + bw * 0.52, by + bh * 0.38, H * 0.005, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sculpted Anime/Editorial Side-Profile Head, Handsome/Pretty Face, Blinking Eye, Flowing Hair & Accessories
  function drawHeadAndHair(ctx, skel, config, rimBoost, timeSec) {
    const {
      H,
      isBoy,
      shoulderX,
      shoulderY,
      headCenterX: cx,
      headCenterY: cy,
      headH,
      headW,
      phase
    } = skel;
    const { hairColor, hairStyle, outfit, accessories } = config;
    const hairBounce = Math.sin(phase * 2 - 0.6) * (H * 0.006);

    const skinBase = isBoy ? "#f5d7c1" : "#fde3d4";
    const skinShadow = isBoy ? "#dfb69c" : "#e8c0aa";

    // 1. Back hair mass (drawn BEHIND neck & face!)
    if (!isBoy) {
      drawGirlBackHair(ctx, skel, hairColor, hairStyle, outfit, accessories, hairBounce, timeSec);
    } else {
      drawBoyBackHair(ctx, skel, hairColor, hairStyle, hairBounce);
    }

    // 2. Straight upright sculpted neck aligned directly over shoulders (zero hunch or jaw gap!)
    const neckW = headW * (isBoy ? 0.35 : 0.29);
    ctx.fillStyle = skinBase;
    ctx.beginPath();
    ctx.moveTo(cx - neckW * 0.56, cy + headH * 0.08);
    ctx.lineTo(cx + neckW * 0.50, cy + headH * 0.14);
    ctx.lineTo(shoulderX + neckW * 0.48, shoulderY + H * 0.012);
    ctx.lineTo(shoulderX - neckW * 0.56, shoulderY + H * 0.012);
    ctx.closePath();
    ctx.fill();

    // Soft cast shadow tucked delicately right beneath chin onto neck
    ctx.fillStyle = skinShadow;
    ctx.beginPath();
    ctx.moveTo(cx - neckW * 0.44, cy + headH * 0.24);
    ctx.lineTo(cx + neckW * 0.46, cy + headH * 0.24);
    ctx.lineTo(cx + neckW * 0.40, cy + headH * 0.44);
    ctx.quadraticCurveTo(cx - neckW * 0.04, cy + headH * 0.42, cx - neckW * 0.46, cy + headH * 0.46);
    ctx.closePath();
    ctx.fill();

    // 3. Sculpted Side-Profile Head & Facial Contour (facing right +X)
    const rX = headW * 0.5;
    const rY = headH * 0.5;

    ctx.fillStyle = skinBase;
    ctx.beginPath();
    // Start at top-back of skull
    ctx.moveTo(cx - rX * 0.1, cy - rY * 1.02);
    // Forehead curve down to brow bridge
    ctx.bezierCurveTo(
      cx + rX * 0.78, cy - rY * 0.98,
      cx + rX * 0.94, cy - rY * 0.48,
      cx + rX * 0.92, cy - rY * 0.12
    );
    // Refined nose bridge & tip
    if (isBoy) {
      // Clean straight handsome anime nose bridge (refined tip)
      ctx.lineTo(cx + rX * 1.11, cy + rY * 0.15);
      ctx.quadraticCurveTo(cx + rX * 1.12, cy + rY * 0.22, cx + rX * 0.94, cy + rY * 0.25);
      // Upper lip & subtle smile
      ctx.lineTo(cx + rX * 0.97, cy + rY * 0.34);
      ctx.quadraticCurveTo(cx + rX * 0.90, cy + rY * 0.41, cx + rX * 0.94, cy + rY * 0.47);
      // Clean masculine chin & sharp jawline
      ctx.quadraticCurveTo(cx + rX * 0.93, cy + rY * 0.70, cx + rX * 0.72, cy + rY * 0.76);
      ctx.quadraticCurveTo(cx + rX * 0.22, cy + rY * 0.78, cx - rX * 0.14, cy + rY * 0.46);
    } else {
      // Sweet petite anime heroine nose, delicate rosy lips & dainty rounded chin
      ctx.quadraticCurveTo(cx + rX * 0.95, cy + rY * 0.06, cx + rX * 1.05, cy + rY * 0.17);
      ctx.quadraticCurveTo(cx + rX * 1.04, cy + rY * 0.23, cx + rX * 0.92, cy + rY * 0.26);
      // Soft delicate lips with cute smile contour
      ctx.quadraticCurveTo(cx + rX * 0.96, cy + rY * 0.33, cx + rX * 0.90, cy + rY * 0.39);
      ctx.quadraticCurveTo(cx + rX * 0.94, cy + rY * 0.45, cx + rX * 0.89, cy + rY * 0.50);
      // Petite soft chin & graceful feminine jawline
      ctx.quadraticCurveTo(cx + rX * 0.85, cy + rY * 0.68, cx + rX * 0.62, cy + rY * 0.72);
      ctx.quadraticCurveTo(cx + rX * 0.16, cy + rY * 0.72, cx - rX * 0.14, cy + rY * 0.42);
    }
    // Back of head curving smoothly up to crown
    ctx.bezierCurveTo(
      cx - rX * 0.95, cy + rY * 0.36,
      cx - rX * 1.02, cy - rY * 0.92,
      cx - rX * 0.1, cy - rY * 1.02
    );
    ctx.closePath();
    ctx.fill();

    // Crisp editorial anime front-profile linework (forehead -> nose -> lips -> chin -> jaw) for sharp clarity!
    ctx.save();
    ctx.strokeStyle = isBoy ? "rgba(136, 94, 80, 0.72)" : "rgba(176, 112, 102, 0.72)";
    ctx.lineWidth = Math.max(0.95, H * 0.0042);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx + rX * 0.88, cy - rY * 0.34);
    ctx.quadraticCurveTo(cx + rX * 0.94, cy - rY * 0.22, cx + rX * 0.92, cy - rY * 0.12);
    if (isBoy) {
      ctx.lineTo(cx + rX * 1.11, cy + rY * 0.15);
      ctx.quadraticCurveTo(cx + rX * 1.12, cy + rY * 0.22, cx + rX * 0.94, cy + rY * 0.25);
      ctx.lineTo(cx + rX * 0.97, cy + rY * 0.34);
      ctx.quadraticCurveTo(cx + rX * 0.90, cy + rY * 0.41, cx + rX * 0.94, cy + rY * 0.47);
      ctx.quadraticCurveTo(cx + rX * 0.93, cy + rY * 0.70, cx + rX * 0.72, cy + rY * 0.76);
      ctx.quadraticCurveTo(cx + rX * 0.26, cy + rY * 0.77, cx - rX * 0.04, cy + rY * 0.52);
    } else {
      ctx.quadraticCurveTo(cx + rX * 0.95, cy + rY * 0.06, cx + rX * 1.05, cy + rY * 0.17);
      ctx.quadraticCurveTo(cx + rX * 1.04, cy + rY * 0.23, cx + rX * 0.92, cy + rY * 0.26);
      ctx.quadraticCurveTo(cx + rX * 0.96, cy + rY * 0.33, cx + rX * 0.90, cy + rY * 0.39);
      ctx.quadraticCurveTo(cx + rX * 0.94, cy + rY * 0.45, cx + rX * 0.89, cy + rY * 0.50);
      ctx.quadraticCurveTo(cx + rX * 0.85, cy + rY * 0.68, cx + rX * 0.62, cy + rY * 0.72);
      ctx.quadraticCurveTo(cx + rX * 0.22, cy + rY * 0.72, cx - rX * 0.05, cy + rY * 0.48);
    }
    ctx.stroke();
    ctx.restore();

    // Warm joyful cheek blush & happy smiling expression
    if (!isBoy) {
      const blushGrad = ctx.createRadialGradient(
        cx + rX * 0.54, cy + rY * 0.23, 0,
        cx + rX * 0.54, cy + rY * 0.23, rX * 0.40
      );
      blushGrad.addColorStop(0, "rgba(250, 128, 158, 0.48)");
      blushGrad.addColorStop(0.55, "rgba(250, 128, 158, 0.18)");
      blushGrad.addColorStop(1, "rgba(250, 128, 158, 0)");
      ctx.fillStyle = blushGrad;
      ctx.beginPath();
      ctx.arc(cx + rX * 0.54, cy + rY * 0.23, rX * 0.40, 0, Math.PI * 2);
      ctx.fill();

      // Joyful rosy upturned smile with sweet lower lip highlight
      ctx.fillStyle = "rgba(238, 114, 140, 0.48)";
      ctx.beginPath();
      ctx.ellipse(cx + rX * 0.85, cy + rY * 0.40, rX * 0.095, rY * 0.06, -0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(196, 84, 110, 0.88)";
      ctx.lineWidth = Math.max(1.2, H * 0.0048);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + rX * 0.66, cy + rY * 0.35);
      ctx.quadraticCurveTo(cx + rX * 0.81, cy + rY * 0.45, cx + rX * 0.93, cy + rY * 0.37);
      ctx.stroke();

      // Subtle cute upturned smile dimple stroke
      ctx.strokeStyle = "rgba(218, 122, 136, 0.62)";
      ctx.lineWidth = Math.max(0.8, H * 0.003);
      ctx.beginPath();
      ctx.arc(cx + rX * 0.63, cy + rY * 0.33, rX * 0.05, 0.2, 1.5);
      ctx.stroke();
    } else {
      // Subtle warm healthy cheek tint for boy
      const boyBlush = ctx.createRadialGradient(
        cx + rX * 0.52, cy + rY * 0.24, 0,
        cx + rX * 0.52, cy + rY * 0.24, rX * 0.30
      );
      boyBlush.addColorStop(0, "rgba(228, 140, 126, 0.20)");
      boyBlush.addColorStop(1, "rgba(228, 140, 126, 0)");
      ctx.fillStyle = boyBlush;
      ctx.beginPath();
      ctx.arc(cx + rX * 0.52, cy + rY * 0.24, rX * 0.30, 0, Math.PI * 2);
      ctx.fill();

      // Warm confident happy smile curve
      ctx.strokeStyle = "rgba(148, 92, 78, 0.82)";
      ctx.lineWidth = Math.max(1.15, H * 0.0046);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + rX * 0.66, cy + rY * 0.36);
      ctx.quadraticCurveTo(cx + rX * 0.82, cy + rY * 0.45, cx + rX * 0.94, cy + rY * 0.38);
      ctx.stroke();
    }

    // 4. Refined Side-Profile Eye & Eyebrow (with natural blinking!)
    const blink = getBlinkAmount(timeSec, isBoy ? 0.8 : 2.5);
    drawProfileEye(ctx, cx + rX * 0.62, cy - rY * 0.02, headH, isBoy, hairColor.shadow, blink);

    // 5. Ear & subtle jewelry
    const earX = cx - rX * 0.08;
    const earY = cy + rY * 0.16;
    ctx.fillStyle = skinBase;
    ctx.beginPath();
    ctx.ellipse(earX, earY, rX * 0.15, rY * 0.22, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = skinShadow;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(earX, earY + rY * 0.02, rX * 0.08, -1.2, 1.4);
    ctx.stroke();

    if (!isBoy) {
      if (accessories.earrings !== false) {
        // Dainty gold stud + pearl drop earring
        ctx.fillStyle = "#e6c47e";
        ctx.beginPath();
        ctx.arc(earX + rX * 0.02, earY + rY * 0.18, Math.max(1.0, H * 0.004), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff9f5";
        ctx.beginPath();
        ctx.arc(earX + rX * 0.02, earY + rY * 0.28, Math.max(1.6, H * 0.0068), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Subtle silver ear stud
      ctx.fillStyle = "#e3e8f0";
      ctx.beginPath();
      ctx.arc(earX + rX * 0.02, earY + rY * 0.16, Math.max(1.1, H * 0.0042), 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Optional Stylish Glasses (thin gold/dark metal rim in profile)
    if (accessories.glasses) {
      ctx.save();
      ctx.strokeStyle = isBoy ? "#cfd6e3" : "#e5c687";
      ctx.lineWidth = Math.max(1.1, H * 0.0046);
      // Temple arm back to ear
      ctx.beginPath();
      ctx.moveTo(earX - rX * 0.04, earY - rY * 0.08);
      ctx.lineTo(cx + rX * 0.66, cy - rY * 0.04);
      ctx.stroke();
      // Profile lens oval
      ctx.fillStyle = "rgba(215, 232, 255, 0.18)";
      ctx.beginPath();
      ctx.ellipse(cx + rX * 0.80, cy - rY * 0.01, rX * 0.16, rY * 0.17, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 7. Front Hair Layer & Stylish Headwear / Headphones
    if (isBoy) {
      drawBoyFrontHair(ctx, skel, hairColor, hairStyle, hairBounce, rimBoost);
      if (accessories.cap) {
        drawBaseballCap(ctx, skel, outfit, rimBoost);
      } else if (accessories.beanie) {
        drawBeanie(ctx, skel, outfit, rimBoost);
      }
      if (accessories.headphones) {
        drawHeadphones(ctx, skel, Boolean(accessories.cap || accessories.beanie));
      }
    } else {
      drawGirlFrontHair(ctx, skel, hairColor, hairStyle, hairBounce, rimBoost);
      if (accessories.beret) {
        drawBeret(ctx, skel, outfit, rimBoost);
      }
    }
  }

  function drawProfileEye(ctx, ex, ey, headH, isBoy, lashCol, blink) {
    const eyeW = headH * (isBoy ? 0.13 : 0.175);
    const eyeH = headH * (isBoy ? 0.105 : 0.172) * (1 - blink * 0.92);

    ctx.save();
    // Eyebrow
    ctx.strokeStyle = lashCol;
    ctx.lineWidth = Math.max(1.15, headH * (isBoy ? 0.045 : 0.028));
    ctx.lineCap = "round";
    ctx.beginPath();
    if (isBoy) {
      ctx.moveTo(ex - eyeW * 0.72, ey - headH * 0.145);
      ctx.quadraticCurveTo(ex + eyeW * 0.1, ey - headH * 0.168, ex + eyeW * 0.85, ey - headH * 0.135);
    } else {
      ctx.moveTo(ex - eyeW * 0.62, ey - headH * 0.175);
      ctx.quadraticCurveTo(ex + eyeW * 0.08, ey - headH * 0.215, ex + eyeW * 0.72, ey - headH * 0.16);
    }
    ctx.stroke();

    if (blink > 0.72) {
      // Graceful closed blinking lash arc
      ctx.strokeStyle = "#1b1822";
      ctx.lineWidth = Math.max(1.3, headH * 0.042);
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.55, ey + headH * 0.01);
      ctx.quadraticCurveTo(ex + eyeW * 0.1, ey + headH * 0.048, ex + eyeW * 0.65, ey + headH * 0.01);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Soft double-eyelid crease for expressive pretty girl eyes
    if (!isBoy) {
      ctx.strokeStyle = "rgba(175, 118, 108, 0.55)";
      ctx.lineWidth = Math.max(0.8, headH * 0.018);
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.42, ey - eyeH * 0.62);
      ctx.quadraticCurveTo(ex + eyeW * 0.1, ey - eyeH * 0.86, ex + eyeW * 0.52, ey - eyeH * 0.58);
      ctx.stroke();
    }

    // Crisp sclera
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(ex + eyeW * 0.04, ey, eyeW * 0.58, eyeH * 0.54, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Expressive rich iris positioned forward in profile gaze
    ctx.fillStyle = isBoy ? "#232533" : "#3b2434";
    ctx.beginPath();
    ctx.ellipse(ex + eyeW * 0.20, ey + eyeH * 0.02, eyeW * 0.36, eyeH * 0.50, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous lower iris gradient highlight (gives sparkling anime heroine gaze!)
    ctx.fillStyle = isBoy ? "rgba(116, 138, 178, 0.45)" : "rgba(224, 138, 168, 0.62)";
    ctx.beginPath();
    ctx.ellipse(ex + eyeW * 0.22, ey + eyeH * 0.22, eyeW * 0.24, eyeH * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil center
    ctx.fillStyle = "#16111c";
    ctx.beginPath();
    ctx.ellipse(ex + eyeW * 0.22, ey + eyeH * 0.02, eyeW * 0.16, eyeH * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin specular catchlight sparkles!
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex + eyeW * 0.12, ey - eyeH * 0.18, Math.max(1.1, headH * (isBoy ? 0.025 : 0.032)), 0, Math.PI * 2);
    ctx.fill();
    if (!isBoy) {
      ctx.beginPath();
      ctx.arc(ex + eyeW * 0.30, ey + eyeH * 0.14, Math.max(0.75, headH * 0.017), 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp upper eyelash line
    ctx.strokeStyle = "#16111c";
    ctx.lineWidth = Math.max(1.5, headH * (isBoy ? 0.048 : 0.055));
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ex - eyeW * 0.60, ey - eyeH * 0.08);
    ctx.quadraticCurveTo(ex + eyeW * 0.12, ey - eyeH * 0.76, ex + eyeW * 0.66, ey - eyeH * 0.18);
    ctx.stroke();

    // Gentle happy smiling lower-lid rim ("mắt cười" warm sparkle!)
    ctx.strokeStyle = isBoy ? "rgba(92, 68, 66, 0.45)" : "rgba(138, 86, 94, 0.52)";
    ctx.lineWidth = Math.max(0.85, headH * 0.020);
    ctx.beginPath();
    ctx.moveTo(ex - eyeW * 0.44, ey + eyeH * 0.46);
    ctx.quadraticCurveTo(ex + eyeW * 0.12, ey + eyeH * 0.34, ex + eyeW * 0.52, ey + eyeH * 0.42);
    ctx.stroke();

    // Delicate curled anime eyelashes for girl
    if (!isBoy) {
      ctx.strokeStyle = "#16111c";
      ctx.lineWidth = Math.max(1.05, headH * 0.030);
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.54, ey - eyeH * 0.12);
      ctx.quadraticCurveTo(ex - eyeW * 0.70, ey - eyeH * 0.30, ex - eyeW * 0.78, ey - eyeH * 0.44);
      ctx.moveTo(ex + eyeW * 0.56, ey - eyeH * 0.22);
      ctx.quadraticCurveTo(ex + eyeW * 0.74, ey - eyeH * 0.34, ex + eyeW * 0.82, ey - eyeH * 0.50);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBoyBackHair(ctx, skel, hairColor, hairStyle, bounce) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;

    ctx.fillStyle = hairColor.shadow;
    if (hairStyle === "wolf") {
      // Feathered mullet/wolf nape strands
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.3, cy + rY * 0.25);
      ctx.quadraticCurveTo(cx - rX * 1.1, cy + rY * 0.65, cx - rX * 1.05, cy + rY * 1.28 + bounce);
      ctx.quadraticCurveTo(cx - rX * 0.65, cy + rY * 1.05, cx - rX * 0.55, cy + rY * 1.24 + bounce * 0.8);
      ctx.quadraticCurveTo(cx - rX * 0.2, cy + rY * 0.9, cx - rX * 0.12, cy + rY * 0.55);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === "two-block") {
      // Crisp slightly undercut back nape fade
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.36, cy + rY * 0.22);
      ctx.lineTo(cx - rX * 0.66, cy + rY * 0.62);
      ctx.lineTo(cx - rX * 0.26, cy + rY * 0.68);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawScarf(ctx, skel, outfit) {
    const { H, isBoy, shoulderX, shoulderY, phase } = skel;
    const wave = Math.sin(phase - 0.6) * (H * 0.012);
    const scarfCol = outfit.scarfColor || "#e6ddd2";
    const scarfShadow = darkenHex(scarfCol, 0.86);

    ctx.save();
    // Trailing fluttering scarf tail behind shoulder
    ctx.fillStyle = scarfShadow;
    ctx.beginPath();
    ctx.moveTo(shoulderX - H * 0.036, shoulderY - H * 0.012);
    ctx.quadraticCurveTo(shoulderX - H * 0.095 + wave * 0.5, shoulderY + H * 0.048, shoulderX - H * 0.115 + wave, shoulderY + H * 0.135);
    ctx.lineTo(shoulderX - H * 0.082 + wave * 0.95, shoulderY + H * 0.145);
    ctx.quadraticCurveTo(shoulderX - H * 0.062 + wave * 0.4, shoulderY + H * 0.06, shoulderX - H * 0.012, shoulderY + H * 0.004);
    ctx.closePath();
    ctx.fill();

    // Soft knit neck wrap
    ctx.fillStyle = scarfCol;
    ctx.beginPath();
    ctx.roundRect(shoulderX - H * (isBoy ? 0.048 : 0.040), shoulderY - H * 0.038, H * (isBoy ? 0.104 : 0.088), H * 0.038, H * 0.016);
    ctx.fill();

    // Subtle folded knit line
    ctx.strokeStyle = scarfShadow;
    ctx.lineWidth = Math.max(1.0, H * 0.0042);
    ctx.beginPath();
    ctx.moveTo(shoulderX - H * 0.032, shoulderY - H * 0.018);
    ctx.quadraticCurveTo(shoulderX + H * 0.006, shoulderY - H * 0.010, shoulderX + H * 0.042, shoulderY - H * 0.022);
    ctx.stroke();
    ctx.restore();
  }

  function drawBeanie(ctx, skel, outfit, rimBoost) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;
    const beanieCol = outfit.capColor || "#2c313d";
    const cuffCol = darkenHex(beanieCol, 0.84);

    ctx.save();
    // Cozy knit dome
    ctx.fillStyle = beanieCol;
    ctx.beginPath();
    ctx.moveTo(cx - rX * 1.14, cy - rY * 0.18);
    ctx.bezierCurveTo(
      cx - rX * 1.18, cy - rY * 1.32,
      cx + rX * 0.82, cy - rY * 1.42,
      cx + rX * 0.96, cy - rY * 0.42
    );
    ctx.closePath();
    ctx.fill();

    // Folded ribbed cuff band hugging crown
    ctx.fillStyle = cuffCol;
    ctx.beginPath();
    ctx.moveTo(cx - rX * 1.16, cy - rY * 0.14);
    ctx.quadraticCurveTo(cx - rX * 0.12, cy - rY * 0.58, cx + rX * 0.98, cy - rY * 0.36);
    ctx.lineTo(cx + rX * 0.94, cy - rY * 0.68);
    ctx.quadraticCurveTo(cx - rX * 0.14, cy - rY * 0.92, cx - rX * 1.12, cy - rY * 0.48);
    ctx.closePath();
    ctx.fill();

    // Ribbed knit seams
    ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
    ctx.lineWidth = 1;
    for (let i = -3; i <= 2; i++) {
      const tx = cx + i * rX * 0.28;
      ctx.beginPath();
      ctx.moveTo(tx, cy - rY * 0.44);
      ctx.lineTo(tx - rX * 0.06, cy - rY * 0.72);
      ctx.stroke();
    }

    if (rimBoost > 0.06) {
      ctx.strokeStyle = `rgba(255, 226, 168, ${(rimBoost * 0.48).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.72, cy - rY * 1.05);
      ctx.quadraticCurveTo(cx + rX * 0.18, cy - rY * 1.32, cx + rX * 0.88, cy - rY * 0.62);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHeadphones(ctx, skel, hasHat) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;
    const earX = cx - rX * 0.10;
    const earY = cy + rY * 0.14;

    ctx.save();
    // Sleek metallic headband arc (nestles flush over hat crown when wearing cap/beanie)
    ctx.strokeStyle = "#cfd5e2";
    ctx.lineWidth = Math.max(2.3, headH * 0.070);
    ctx.lineCap = "round";
    ctx.beginPath();
    if (hasHat) {
      ctx.moveTo(earX - rX * 0.02, earY - rY * 0.16);
      ctx.bezierCurveTo(
        cx - rX * 0.22, cy - rY * 1.18,
        cx + rX * 0.02, cy - rY * 1.24,
        cx + rX * 0.10, cy - rY * 1.06
      );
    } else {
      ctx.moveTo(earX, earY - rY * 0.15);
      ctx.bezierCurveTo(
        cx - rX * 0.26, cy - rY * 1.30,
        cx + rX * 0.08, cy - rY * 1.30,
        cx + rX * 0.18, cy - rY * 1.08
      );
    }
    ctx.stroke();

    // Cushioned matte ear cup
    ctx.fillStyle = "#1d2029";
    ctx.beginPath();
    ctx.ellipse(earX, earY, rX * 0.29, rY * 0.34, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Brushed metallic outer ring accent
    ctx.strokeStyle = "#a8b2c7";
    ctx.lineWidth = Math.max(1.2, headH * 0.032);
    ctx.beginPath();
    ctx.ellipse(earX, earY, rX * 0.18, rY * 0.22, -0.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBeret(ctx, skel, outfit, rimBoost) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;
    const beretCol = outfit.beretColor || "#e8dfd2";
    const beretDark = darkenHex(beretCol, 0.84);

    ctx.save();
    ctx.translate(cx - rX * 0.18, cy - rY * 0.88);
    ctx.rotate(-0.20);

    // Base band hugging hair
    ctx.fillStyle = beretDark;
    ctx.beginPath();
    ctx.ellipse(0, rY * 0.14, rX * 0.96, rY * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft puffed French wool dome
    ctx.fillStyle = beretCol;
    ctx.beginPath();
    ctx.ellipse(-rX * 0.08, -rY * 0.04, rX * 1.22, rY * 0.42, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Cute wool stem on top
    ctx.strokeStyle = beretDark;
    ctx.lineWidth = Math.max(1.8, headH * 0.048);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-rX * 0.10, -rY * 0.44);
    ctx.quadraticCurveTo(-rX * 0.14, -rY * 0.58, -rX * 0.06, -rY * 0.62);
    ctx.stroke();

    if (rimBoost > 0.06) {
      ctx.strokeStyle = `rgba(255, 228, 174, ${(rimBoost * 0.48).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-rX * 0.08, -rY * 0.04, rX * 1.12, rY * 0.34, -0.05, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBoyFrontHair(ctx, skel, hairColor, hairStyle, bounce, rimBoost) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;

    ctx.fillStyle = hairColor.base;
    ctx.beginPath();
    // Voluminous crown & back contour
    ctx.moveTo(cx - rX * 0.25, cy + rY * 0.58);
    ctx.quadraticCurveTo(cx - rX * 1.08, cy + rY * 0.48, cx - rX * 1.12, cy - rY * 0.18);
    ctx.bezierCurveTo(
      cx - rX * 1.12, cy - rY * 1.02,
      cx - rX * 0.28, cy - rY * 1.24,
      cx + rX * 0.42, cy - rY * 1.12
    );

    if (hairStyle === "sidepart") {
      // Sleek romantic swept-back / 6-4 parting bangs
      ctx.quadraticCurveTo(cx + rX * 1.05, cy - rY * 0.96, cx + rX * 1.08, cy - rY * 0.36 + bounce * 0.4);
      ctx.quadraticCurveTo(cx + rX * 0.76, cy - rY * 0.55, cx + rX * 0.58, cy - rY * 0.22);
      ctx.quadraticCurveTo(cx + rX * 0.35, cy - rY * 0.52, cx + rX * 0.08, cy + rY * 0.12);
    } else if (hairStyle === "wolf") {
      // Textured layered bangs + longer sideburns
      ctx.quadraticCurveTo(cx + rX * 1.08, cy - rY * 0.88, cx + rX * 1.16, cy - rY * 0.16 + bounce * 0.6);
      ctx.quadraticCurveTo(cx + rX * 0.86, cy - rY * 0.38, cx + rX * 0.66, cy - rY * 0.04 + bounce * 0.5);
      ctx.quadraticCurveTo(cx + rX * 0.38, cy - rY * 0.24, cx + rX * 0.12, cy + rY * 0.35);
    } else if (hairStyle === "fluffy-curls") {
      // Soft cloud-like Korean perm curls framing forehead
      ctx.quadraticCurveTo(cx + rX * 1.14, cy - rY * 1.02, cx + rX * 1.16, cy - rY * 0.46 + bounce * 0.5);
      ctx.quadraticCurveTo(cx + rX * 1.24, cy - rY * 0.18, cx + rX * 0.96, cy - rY * 0.16 + bounce * 0.4);
      ctx.quadraticCurveTo(cx + rX * 0.82, cy - rY * 0.42, cx + rX * 0.62, cy - rY * 0.14);
      ctx.quadraticCurveTo(cx + rX * 0.36, cy - rY * 0.36, cx + rX * 0.10, cy + rY * 0.14);
    } else if (hairStyle === "slick-back") {
      // Clean high-forehead CEO swept-back profile
      ctx.quadraticCurveTo(cx + rX * 0.96, cy - rY * 1.08, cx + rX * 0.92, cy - rY * 0.58);
      ctx.quadraticCurveTo(cx + rX * 0.58, cy - rY * 0.72, cx + rX * 0.28, cy - rY * 0.38);
      ctx.quadraticCurveTo(cx + rX * 0.14, cy - rY * 0.18, cx + rX * 0.04, cy + rY * 0.08);
    } else if (hairStyle === "two-block") {
      // Neat straight Korean two-block bangs
      ctx.quadraticCurveTo(cx + rX * 1.08, cy - rY * 0.92, cx + rX * 1.12, cy - rY * 0.30 + bounce * 0.35);
      ctx.lineTo(cx + rX * 0.58, cy - rY * 0.26 + bounce * 0.3);
      ctx.quadraticCurveTo(cx + rX * 0.26, cy - rY * 0.28, cx + rX * 0.06, cy + rY * 0.10);
    } else {
      // Korean Comma bangs (classic handsome K-drama silhouette!)
      ctx.quadraticCurveTo(cx + rX * 1.06, cy - rY * 0.92, cx + rX * 1.14, cy - rY * 0.18 + bounce * 0.5);
      ctx.quadraticCurveTo(cx + rX * 0.94, cy - rY * 0.44, cx + rX * 0.72, cy - rY * 0.08 + bounce * 0.4);
      ctx.quadraticCurveTo(cx + rX * 0.45, cy - rY * 0.42, cx + rX * 0.14, cy + rY * 0.18);
    }

    // Taper neatly behind the ear
    ctx.quadraticCurveTo(cx - rX * 0.02, cy + rY * 0.02, cx - rX * 0.18, cy + rY * 0.06);
    ctx.quadraticCurveTo(cx - rX * 0.26, cy + rY * 0.32, cx - rX * 0.25, cy + rY * 0.58);
    ctx.closePath();
    ctx.fill();

    // Hair highlight gloss arc
    ctx.strokeStyle = hairColor.highlight;
    ctx.lineWidth = Math.max(1.5, headH * 0.06);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - rX * 0.58, cy - rY * 0.66);
    ctx.quadraticCurveTo(cx - rX * 0.05, cy - rY * 0.92, cx + rX * 0.54, cy - rY * 0.76);
    ctx.stroke();

    // Warm golden streetlamp rim-light on crown & bangs
    if (rimBoost > 0.06) {
      ctx.strokeStyle = `rgba(255, 224, 162, ${(rimBoost * 0.5).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.3, headH * 0.048);
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.35, cy - rY * 1.12);
      ctx.quadraticCurveTo(cx + rX * 0.35, cy - rY * 1.18, cx + rX * 0.95, cy - rY * 0.65);
      ctx.stroke();
    }
  }

  function drawBaseballCap(ctx, skel, outfit, rimBoost) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;

    // Structured dome
    ctx.fillStyle = outfit.capColor;
    ctx.beginPath();
    ctx.moveTo(cx - rX * 1.06, cy - rY * 0.24);
    ctx.bezierCurveTo(
      cx - rX * 1.04, cy - rY * 1.18,
      cx + rX * 0.75, cy - rY * 1.32,
      cx + rX * 0.94, cy - rY * 0.44
    );
    ctx.closePath();
    ctx.fill();

    // Top button
    ctx.fillStyle = outfit.capBrim;
    ctx.beginPath();
    ctx.arc(cx - rX * 0.06, cy - rY * 1.18, rX * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Curved forward visor brim
    ctx.fillStyle = outfit.capBrim;
    ctx.beginPath();
    ctx.moveTo(cx + rX * 0.35, cy - rY * 0.48);
    ctx.quadraticCurveTo(cx + rX * 1.35, cy - rY * 0.62, cx + rX * 1.62, cy - rY * 0.36);
    ctx.quadraticCurveTo(cx + rX * 1.18, cy - rY * 0.36, cx + rX * 0.45, cy - rY * 0.34);
    ctx.closePath();
    ctx.fill();

    // Subtle panel seam line
    ctx.strokeStyle = "rgba(0, 0, 0, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - rX * 0.06, cy - rY * 1.14);
    ctx.quadraticCurveTo(cx + rX * 0.32, cy - rY * 0.8, cx + rX * 0.34, cy - rY * 0.44);
    ctx.stroke();

    if (rimBoost > 0.06) {
      ctx.strokeStyle = `rgba(255, 226, 168, ${(rimBoost * 0.52).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.65, cy - rY * 1.0);
      ctx.quadraticCurveTo(cx + rX * 0.25, cy - rY * 1.24, cx + rX * 0.92, cy - rY * 0.54);
      ctx.stroke();
    }
  }

  function drawGirlBackHair(ctx, skel, hairColor, hairStyle, outfit, accessories, bounce, timeSec) {
    const { H, headCenterX: cx, headCenterY: cy, headH, headW, phase } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;
    const wave = Math.sin(phase - 0.8) * (H * 0.016) + Math.sin(timeSec * 2.1) * (H * 0.005);

    if (hairStyle === "high-bun") {
      // Chic voluminous high bun at upper-back crown
      const bunX = cx - rX * 0.86;
      const bunY = cy - rY * 0.76 + bounce * 0.6;

      ctx.fillStyle = hairColor.shadow;
      ctx.beginPath();
      ctx.ellipse(bunX - rX * 0.05, bunY + rY * 0.04, rX * 0.48, rY * 0.44, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hairColor.base;
      ctx.beginPath();
      ctx.ellipse(bunX, bunY, rX * 0.46, rY * 0.41, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Bun silk highlight
      ctx.strokeStyle = hairColor.highlight;
      ctx.lineWidth = Math.max(1.3, headH * 0.048);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(bunX + rX * 0.05, bunY - rY * 0.04, rX * 0.26, -2.5, -0.8);
      ctx.stroke();

      // Delicate flowing ribbon bow & trailing tails!
      if (accessories.ribbon) {
        drawHairRibbon(ctx, bunX + rX * 0.16, bunY + rY * 0.26, H, outfit.ribbonColor, wave);
      }

      // Soft loose nape tendrils tucked cleanly behind jawline
      ctx.fillStyle = hairColor.shadow;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.54, cy + rY * 0.38);
      ctx.quadraticCurveTo(cx - rX * 0.84, cy + rY * 0.74, cx - rX * 0.74 + wave * 0.3, cy + rY * 1.05);
      ctx.quadraticCurveTo(cx - rX * 0.54, cy + rY * 0.78, cx - rX * 0.40, cy + rY * 0.46);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === "high-ponytail") {
      // Energetic flowing high ponytail bouncing smoothly as she walks
      const tieX = cx - rX * 0.86;
      const tieY = cy - rY * 0.52 + bounce * 0.4;
      const tailLen = H * 0.23;

      ctx.fillStyle = hairColor.shadow;
      ctx.beginPath();
      ctx.moveTo(tieX, tieY);
      ctx.bezierCurveTo(
        tieX - rX * 1.18, tieY - rY * 0.18,
        tieX - rX * 1.38 + wave * 0.7, tieY + tailLen * 0.52,
        tieX - rX * 0.88 + wave * 1.3, tieY + tailLen
      );
      ctx.quadraticCurveTo(tieX - rX * 0.42 + wave * 0.65, tieY + tailLen * 0.54, tieX + rX * 0.08, tieY + rY * 0.22);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hairColor.base;
      ctx.beginPath();
      ctx.moveTo(tieX, tieY);
      ctx.bezierCurveTo(
        tieX - rX * 1.02, tieY - rY * 0.12,
        tieX - rX * 1.16 + wave * 0.6, tieY + tailLen * 0.50,
        tieX - rX * 0.72 + wave * 1.15, tieY + tailLen * 0.90
      );
      ctx.quadraticCurveTo(tieX - rX * 0.32 + wave * 0.5, tieY + tailLen * 0.46, tieX + rX * 0.08, tieY + rY * 0.14);
      ctx.closePath();
      ctx.fill();

      if (accessories.ribbon) {
        drawHairRibbon(ctx, tieX, tieY + rY * 0.06, H, outfit.ribbonColor, wave);
      }
    } else if (hairStyle === "short-bob") {
      // Chic jawline-grazing Korean C-curl bob
      ctx.fillStyle = hairColor.shadow;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.38, cy - rY * 0.56);
      ctx.bezierCurveTo(
        cx - rX * 1.34, cy - rY * 0.12,
        cx - rX * 1.42 + wave * 0.3, cy + rY * 0.86,
        cx - rX * 0.58 + wave * 0.2, cy + rY * 1.08
      );
      ctx.quadraticCurveTo(cx - rX * 0.28, cy + rY * 0.86, cx - rX * 0.32, cy + rY * 0.32);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hairColor.base;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.44, cy - rY * 0.48);
      ctx.bezierCurveTo(
        cx - rX * 1.24, cy - rY * 0.06,
        cx - rX * 1.28 + wave * 0.25, cy + rY * 0.78,
        cx - rX * 0.54 + wave * 0.18, cy + rY * 1.02
      );
      ctx.quadraticCurveTo(cx - rX * 0.36, cy + rY * 0.74, cx - rX * 0.36, cy + rY * 0.32);
      ctx.closePath();
      ctx.fill();

      if (accessories.ribbon) {
        drawHairRibbon(ctx, cx - rX * 0.78, cy - rY * 0.36, H * 0.82, outfit.ribbonColor, wave * 0.5);
      }
    } else if (hairStyle === "low-braid") {
      // Romantic sculpted side/back braided plait cascading down with gentle sway
      const startX = cx - rX * 0.68;
      const startY = cy + rY * 0.34;
      const segs = 6;
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const bx = startX - rX * 0.16 * t + wave * t * 0.75;
        const by = startY + i * (H * 0.036);
        const rx = rX * (0.28 - t * 0.08);
        const ry = rY * (0.24 - t * 0.05);
        ctx.fillStyle = i % 2 === 0 ? hairColor.base : hairColor.shadow;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, i % 2 === 0 ? 0.32 : -0.32, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cute hair tie & wispy tail tip
      const tipX = startX - rX * 0.16 + wave * 0.78;
      const tipY = startY + segs * (H * 0.035);
      ctx.fillStyle = hairColor.base;
      ctx.beginPath();
      ctx.ellipse(tipX + wave * 0.15, tipY + rY * 0.18, rX * 0.14, rY * 0.24, -0.15, 0, Math.PI * 2);
      ctx.fill();
      if (accessories.ribbon) {
        drawHairRibbon(ctx, tipX, tipY - rY * 0.02, H * 0.78, outfit.ribbonColor, wave * 0.6);
      }
    } else if (hairStyle === "long-wave") {
      // Luxurious long flowing wavy hair streaming down past shoulders
      const hairLen = H * 0.29;
      ctx.fillStyle = hairColor.shadow;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.35, cy - rY * 0.65);
      ctx.bezierCurveTo(
        cx - rX * 1.45, cy - rY * 0.15,
        cx - rX * 1.48 + wave * 0.6, cy + hairLen * 0.52,
        cx - rX * 1.25 + wave, cy + hairLen
      );
      ctx.quadraticCurveTo(cx - rX * 0.65 + wave * 0.7, cy + hairLen * 0.92, cx - rX * 0.35 + wave * 0.5, cy + hairLen * 1.03);
      ctx.quadraticCurveTo(cx - rX * 0.08 + wave * 0.2, cy + hairLen * 0.58, cx + rX * 0.05, cy + rY * 0.45);
      ctx.closePath();
      ctx.fill();

      // Main mid-tone flowing wave lock
      ctx.fillStyle = hairColor.base;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.4, cy - rY * 0.55);
      ctx.bezierCurveTo(
        cx - rX * 1.32, cy,
        cx - rX * 1.32 + wave * 0.5, cy + hairLen * 0.52,
        cx - rX * 1.05 + wave * 0.9, cy + hairLen * 0.94
      );
      ctx.quadraticCurveTo(cx - rX * 0.52 + wave * 0.5, cy + hairLen * 0.84, cx - rX * 0.2, cy + rY * 0.52);
      ctx.closePath();
      ctx.fill();

      if (accessories.ribbon) {
        drawHairRibbon(ctx, cx - rX * 0.85, cy - rY * 0.2, H, outfit.ribbonColor, wave);
      }
    } else {
      // Half-up flowing waves + dainty bow at mid-back
      const hairLen = H * 0.23;
      ctx.fillStyle = hairColor.shadow;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.35, cy - rY * 0.5);
      ctx.bezierCurveTo(
        cx - rX * 1.35, cy + rY * 0.1,
        cx - rX * 1.38 + wave * 0.6, cy + hairLen * 0.58,
        cx - rX * 1.1 + wave, cy + hairLen
      );
      ctx.quadraticCurveTo(cx - rX * 0.45 + wave * 0.5, cy + hairLen * 0.9, cx - rX * 0.12, cy + rY * 0.46);
      ctx.closePath();
      ctx.fill();

      // Half-up ponytail sweep
      ctx.fillStyle = hairColor.base;
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.86, cy - rY * 0.3);
      ctx.bezierCurveTo(
        cx - rX * 1.55, cy - rY * 0.05,
        cx - rX * 1.58 + wave * 0.8, cy + hairLen * 0.48,
        cx - rX * 1.25 + wave * 1.15, cy + hairLen * 0.78
      );
      ctx.quadraticCurveTo(cx - rX * 0.92 + wave * 0.5, cy + hairLen * 0.42, cx - rX * 0.78, cy - rY * 0.08);
      ctx.closePath();
      ctx.fill();

      if (accessories.ribbon) {
        drawHairRibbon(ctx, cx - rX * 0.88, cy - rY * 0.22, H, outfit.ribbonColor, wave);
      }
    }
  }

  function drawHairRibbon(ctx, rx, ry, H, color, wave) {
    ctx.save();
    ctx.translate(rx, ry);
    ctx.fillStyle = color;

    // Two fluttering ribbon tails
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-H * 0.025 + wave * 0.3, H * 0.032, -H * 0.036 + wave * 0.7, H * 0.068);
    ctx.lineTo(-H * 0.022 + wave * 0.65, H * 0.062);
    ctx.quadraticCurveTo(-H * 0.012 + wave * 0.25, H * 0.03, 0, H * 0.005);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-H * 0.006 + wave * 0.2, H * 0.036, -H * 0.014 + wave * 0.55, H * 0.072);
    ctx.lineTo(H * 0.002 + wave * 0.5, H * 0.066);
    ctx.quadraticCurveTo(H * 0.005 + wave * 0.2, H * 0.03, H * 0.004, H * 0.004);
    ctx.closePath();
    ctx.fill();

    // Cute twin bow loops
    ctx.beginPath();
    ctx.ellipse(-H * 0.016, -H * 0.006, H * 0.017, H * 0.0095, -0.45, 0, Math.PI * 2);
    ctx.ellipse(H * 0.012, H * 0.004, H * 0.016, H * 0.009, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Center knot
    ctx.fillStyle = darkenHex(color, 0.88);
    ctx.beginPath();
    ctx.arc(0, 0, H * 0.0065, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGirlFrontHair(ctx, skel, hairColor, hairStyle, bounce, rimBoost) {
    const { headCenterX: cx, headCenterY: cy, headH, headW } = skel;
    const rX = headW * 0.5;
    const rY = headH * 0.5;

    ctx.fillStyle = hairColor.base;
    ctx.beginPath();
    // Tucked smoothly behind ear/jawline so no dark sliver pokes under chin
    ctx.moveTo(cx - rX * 0.32, cy + rY * 0.42);
    ctx.quadraticCurveTo(cx - rX * 1.12, cy + rY * 0.36, cx - rX * 1.14, cy - rY * 0.24);
    ctx.bezierCurveTo(
      cx - rX * 1.14, cy - rY * 1.12,
      cx - rX * 0.18, cy - rY * 1.28,
      cx + rX * 0.50, cy - rY * 1.12
    );
    // Airy curved bangs sweeping gently above brow so her sparkling eye shines clearly!
    ctx.quadraticCurveTo(cx + rX * 1.06, cy - rY * 0.90, cx + rX * 1.04, cy - rY * 0.34 + bounce * 0.42);
    ctx.quadraticCurveTo(cx + rX * 0.86, cy - rY * 0.56, cx + rX * 0.68, cy - rY * 0.28 + bounce * 0.32);
    ctx.quadraticCurveTo(cx + rX * 0.50, cy - rY * 0.62, cx + rX * 0.30, cy - rY * 0.20);
    ctx.quadraticCurveTo(cx + rX * 0.06, cy - rY * 0.36, cx - rX * 0.14, cy - rY * 0.06);
    ctx.quadraticCurveTo(cx - rX * 0.34, cy + rY * 0.18, cx - rX * 0.32, cy + rY * 0.42);
    ctx.closePath();
    ctx.fill();

    // Graceful curved face-framing side lock (mái bay ôm má) tapering to soft inward curl
    ctx.fillStyle = hairColor.base;
    ctx.beginPath();
    ctx.moveTo(cx + rX * 0.28, cy - rY * 0.34);
    ctx.bezierCurveTo(
      cx + rX * 0.36, cy + rY * 0.24,
      cx + rX * 0.24 + bounce * 0.6, cy + rY * 0.78,
      cx + rX * 0.38 + bounce * 0.85, cy + rY * 1.14
    );
    ctx.bezierCurveTo(
      cx + rX * 0.06 + bounce * 0.5, cy + rY * 0.82,
      cx + rX * 0.04, cy + rY * 0.30,
      cx + rX * 0.06, cy - rY * 0.18
    );
    ctx.closePath();
    ctx.fill();

    // Glossy twin silk highlight arcs (anime angel-ring sheen!)
    ctx.strokeStyle = hairColor.highlight;
    ctx.lineWidth = Math.max(1.6, headH * 0.062);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - rX * 0.64, cy - rY * 0.64);
    ctx.quadraticCurveTo(cx - rX * 0.06, cy - rY * 0.96, cx + rX * 0.42, cy - rY * 0.82);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.0, headH * 0.032);
    ctx.beginPath();
    ctx.moveTo(cx + rX * 0.56, cy - rY * 0.74);
    ctx.quadraticCurveTo(cx + rX * 0.74, cy - rY * 0.64, cx + rX * 0.84, cy - rY * 0.48);
    ctx.stroke();

    // Warm golden rim-light along crown & forehead bangs
    if (rimBoost > 0.06) {
      ctx.strokeStyle = `rgba(255, 226, 172, ${(rimBoost * 0.55).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.3, headH * 0.046);
      ctx.beginPath();
      ctx.moveTo(cx - rX * 0.42, cy - rY * 1.14);
      ctx.quadraticCurveTo(cx + rX * 0.32, cy - rY * 1.20, cx + rX * 0.94, cy - rY * 0.62);
      ctx.stroke();
    }
  }

  // Soft ground contact shadow beneath character
  function drawContactShadow(ctx, skel) {
    const spread = Math.abs(skel.legFront.ankleX - skel.legBack.ankleX);
    const rx = skel.H * 0.115 + spread * 0.42;
    const ry = Math.max(4.5, skel.H * 0.026);
    const midX = (skel.legFront.ankleX + skel.legBack.ankleX) * 0.5;

    const grad = ctx.createRadialGradient(midX, skel.groundY + 1, 2, midX, skel.groundY + 1, rx);
    grad.addColorStop(0, "rgba(8, 6, 14, 0.54)");
    grad.addColorStop(0.65, "rgba(8, 6, 14, 0.22)");
    grad.addColorStop(1, "rgba(8, 6, 14, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(midX, skel.groundY + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Render full character from precomputed skeleton & style config
  function drawCharacter(ctx, skel, config, rimBoost, timeSec) {
    const { outfit, accessories } = config;
    const isSkirtOrDress = !skel.isBoy && (outfit.bottomStyle === "pleated-skirt" || outfit.bottomStyle === "midi-dress");

    ctx.save();
    // 1. Soft sidewalk contact shadow
    drawContactShadow(ctx, skel);

    // 2. Back arm (if not clasped on top)
    drawArm(ctx, skel, skel.armBack, outfit, true, 0);

    // 3. Back leg
    drawLeg(ctx, skel, skel.legBack, outfit, true);

    // 4. Front leg
    drawLeg(ctx, skel, skel.legFront, outfit, false);

    // 5. Flowing skirt / midi dress drapes gracefully over legs
    if (isSkirtOrDress) {
      drawSkirtOrDressBottom(ctx, skel, outfit);
    }

    // 6. Tailored torso + accessories
    drawTorso(ctx, skel, outfit, accessories, rimBoost);

    // 7. Detailed head, face, blinking eye, layered hair & headwear
    drawHeadAndHair(ctx, skel, config, rimBoost, timeSec);

    // 8. Front arm
    drawArm(ctx, skel, skel.armFront, outfit, false, rimBoost);

    ctx.restore();
  }

  // Tender, sculpted interlocked hands clasp (single clean silhouette — zero triple-blob overlap!)
  function drawClaspedHands(ctx, clasp, H) {
    const cx = clasp.claspX;
    const cy = clasp.claspY;
    const angle = (clasp.trailingAngle + clasp.leadingAngle) * 0.22 - 0.18;
    const girlSkin = "#fce0d0";
    const boySkin = "#f2d2bc";
    const boyInBack = !clasp.trailingIsBoy;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Subtle soft shadow right behind clasp for depth
    ctx.fillStyle = "rgba(18, 12, 22, 0.22)";
    ctx.beginPath();
    ctx.ellipse(0, H * 0.004, H * 0.025, H * 0.017, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner (back) partner's softly cupped palm
    ctx.fillStyle = boyInBack ? boySkin : girlSkin;
    ctx.beginPath();
    ctx.ellipse(-H * 0.002, H * 0.003, H * 0.020, H * 0.014, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Outer (front) partner's hand wrapping lovingly across
    ctx.fillStyle = boyInBack ? girlSkin : boySkin;
    ctx.beginPath();
    ctx.ellipse(H * 0.003, -H * 0.002, H * 0.022, H * 0.013, 0.16, 0, Math.PI * 2);
    ctx.fill();

    // Delicate thumb curve + interlocked finger seams
    ctx.strokeStyle = "rgba(170, 118, 98, 0.52)";
    ctx.lineWidth = Math.max(0.9, H * 0.0036);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-H * 0.009, H * 0.004);
    ctx.quadraticCurveTo(0, H * 0.010, H * 0.011, H * 0.005);
    ctx.moveTo(-H * 0.002, -H * 0.004);
    ctx.quadraticCurveTo(H * 0.005, 0, H * 0.004, H * 0.008);
    ctx.moveTo(H * 0.006, -H * 0.005);
    ctx.quadraticCurveTo(H * 0.012, -H * 0.001, H * 0.011, H * 0.006);
    ctx.stroke();

    ctx.restore();
  }

  // Helper to darken hex colors cleanly for 2.5D back-limb depth separation
  function darkenHex(hex, factor) {
    if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
    const r = Math.round(parseInt(hex.slice(1, 3), 16) * factor);
    const g = Math.round(parseInt(hex.slice(3, 5), 16) * factor);
    const b = Math.round(parseInt(hex.slice(5, 7), 16) * factor);
    return `rgb(${r}, ${g}, ${b})`;
  }

  return {
    buildSkeleton,
    applyHandHoldingIK,
    drawCharacter,
    drawClaspedHands
  };
})();
