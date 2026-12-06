(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const WIDTH = 1280;
  const HEIGHT = 720;

  // Split Workspace Zones (Left Drafting Table & Right Divided Wall)
  const ZONES = {
    table: { x: 24, y: 66, w: 456, h: HEIGHT - 122 },
    wallUpper: { x: 504, y: 66, w: WIDTH - 528, h: (HEIGHT - 138) / 2 },
    wallLower: { x: 504, y: 66 + (HEIGHT - 138) / 2 + 16, w: WIDTH - 528, h: (HEIGHT - 138) / 2 }
  };

  // Off-screen Canvas Layers for Upper & Lower Wall Ink/Chalk
  const wallUpperCanvas = document.createElement("canvas");
  wallUpperCanvas.width = ZONES.wallUpper.w;
  wallUpperCanvas.height = ZONES.wallUpper.h;
  const wallUpperCtx = wallUpperCanvas.getContext("2d");

  const wallLowerCanvas = document.createElement("canvas");
  wallLowerCanvas.width = ZONES.wallLower.w;
  wallLowerCanvas.height = ZONES.wallLower.h;
  const wallLowerCtx = wallLowerCanvas.getContext("2d");

  // Color Palette
  const PALETTE = {
    bgDark: "#0b101b",
    canvasBg: "#0f1626",
    hudBg: "rgba(11, 16, 27, 0.94)",
    woodFrame: "#2b1d12",
    woodTrim: "#4a321f",
    blueprintPaper: "#132238",
    blueprintGrid: "rgba(100, 216, 203, 0.12)",
    stoneBase: "#181d26",
    stoneBlockAlt: "#1c222d",
    stoneMortar: "rgba(10, 14, 20, 0.75)",
    brassLight: "#d4af37",
    brassMid: "#b59029",
    brassDark: "#8c6d1f",
    brassDeep: "#4d3b10",
    parchment: "#f4e8c1",
    parchmentMuted: "rgba(244, 232, 193, 0.65)",
    cyanTrace: "#64d8cb",
    goldChalk: "#f6dfa4",
    goldTraced: "#ffd700",
    targetOutline: "rgba(244, 232, 193, 0.32)",
    targetWallUntraced: "rgba(212, 175, 55, 0.3)",
    targetWallTraced: "rgba(255, 215, 0, 0.85)",
    tideFlood: "#4db6ac",
    tideEbb: "#e57373",
    tideSlack: "#f4e8c1",
    planetOrb1: "#ffb74d",
    planetOrb2: "#ba68c8",
    warningArc: "rgba(239, 83, 80, 0.45)",
    sparkColor: "#ffca28",
    jamRed: "rgba(239, 83, 80, 0.35)",
    dangerRed: "#ef5350"
  };

  const STATES = {
    MENU: "MENU",
    PLAYING: "PLAYING",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER"
  };

  // --- Level 2: Intense Tidal System ---
  const tideSystem = {
    cycleDuration: 12.0,
    timer: 0,
    phase: "SLACK WATER",
    force: 0,
    slackThreshold: 0.16,
    maxPrimaryDrift: 0.52,
    maxEpicycleDrift: 0.85,
    timeToNextReversal: 6.0,
    particles: []
  };

  function initTideParticles() {
    tideSystem.particles = [];
    for (let i = 0; i < 48; i++) {
      tideSystem.particles.push({
        x: Math.random() * WIDTH,
        y: Math.random() * HEIGHT,
        size: 1.5 + Math.random() * 2.5,
        speedFactor: 0.8 + Math.random() * 0.7
      });
    }
  }

  function updateTideSystem(dt) {
    tideSystem.timer = (tideSystem.timer + dt) % tideSystem.cycleDuration;
    const halfCycle = tideSystem.cycleDuration * 0.5;
    const progress = (tideSystem.timer / tideSystem.cycleDuration) * Math.PI * 2;
    const rawSin = Math.sin(progress);
    tideSystem.force = Math.sign(rawSin) * Math.pow(Math.abs(rawSin), 1.35);

    if (tideSystem.timer < halfCycle) {
      tideSystem.timeToNextReversal = Math.max(0, halfCycle - tideSystem.timer);
    } else {
      tideSystem.timeToNextReversal = Math.max(0, tideSystem.cycleDuration - tideSystem.timer);
    }

    if (tideSystem.force > tideSystem.slackThreshold) {
      tideSystem.phase = "FLOOD";
    } else if (tideSystem.force < -tideSystem.slackThreshold) {
      tideSystem.phase = "EBB";
    } else {
      tideSystem.phase = "SLACK WATER";
    }

    const baseSpeed = 180 * tideSystem.force;
    tideSystem.particles.forEach(p => {
      p.x += baseSpeed * p.speedFactor * dt;
      p.y -= baseSpeed * 0.45 * p.speedFactor * dt;

      if (p.x > WIDTH) p.x -= WIDTH;
      if (p.x < 0) p.x += WIDTH;
      if (p.y > HEIGHT) p.y -= HEIGHT;
      if (p.y < 0) p.y += HEIGHT;
    });
  }

  // --- Level 2: Active Retrograde Planetary Arms ---
  const planetarySystem = {
    arms: [
      {
        pivot: { x: 488, y: 220 },
        radius: 95,
        gearRadius: 28,
        baseSpeed: 1.15,
        retrogradeInterval: 7.0,
        retrogradeDuration: 2.4,
        color: PALETTE.planetOrb1
      },
      {
        pivot: { x: 488, y: 530 },
        radius: 105,
        gearRadius: 32,
        baseSpeed: -0.95,
        retrogradeInterval: 8.5,
        retrogradeDuration: 2.8,
        color: PALETTE.planetOrb2
      }
    ],
    getRetrogradeStatus(time) {
      let isRetrograde = false;
      let isWarning = false;
      let minCountdown = 99;

      this.arms.forEach(arm => {
        const cycleTime = time % arm.retrogradeInterval;
        const retroStart = arm.retrogradeInterval - arm.retrogradeDuration;
        if (cycleTime >= retroStart) {
          isRetrograde = true;
          minCountdown = 0;
        } else {
          const timeUntil = retroStart - cycleTime;
          if (timeUntil < minCountdown) minCountdown = timeUntil;
          if (timeUntil <= 1.8) {
            isWarning = true;
          }
        }
      });

      return { isRetrograde, isWarning, minCountdown };
    },
    getArmAngle(arm, time) {
      const cycleTime = time % arm.retrogradeInterval;
      let speedMultiplier = 1.0;
      if (cycleTime >= arm.retrogradeInterval - arm.retrogradeDuration) {
        const retroProgress = (cycleTime - (arm.retrogradeInterval - arm.retrogradeDuration)) / arm.retrogradeDuration;
        speedMultiplier = 1.0 - 2.8 * Math.sin(retroProgress * Math.PI);
      }
      return time * arm.baseSpeed * speedMultiplier;
    }
  };

  // --- Mechanical Jam & Collision State ---
  const jamSystem = {
    isJammed: false,
    jamTimer: 0,
    jamDuration: 1.5,
    sparks: [],
    screenShakeTimer: 0,
    shakeMagnitude: 6,
    warningProximity: false
  };

  function spawnSparks(x, y) {
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 180;
      jamSystem.sparks.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.3 + Math.random() * 0.4,
        maxLife: 0.7
      });
    }
  }

  function updateSparks(dt) {
    for (let i = jamSystem.sparks.length - 1; i >= 0; i--) {
      const s = jamSystem.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 220 * dt;
      s.life -= dt;
      if (s.life <= 0) {
        jamSystem.sparks.splice(i, 1);
      }
    }
  }

  // --- Scoring & Structural Integrity / Precision ---
  const scoring = {
    completionPercent: 0,
    targetCompletion: 90,
    precisionPercent: 100,
    totalInkSamples: 0,
    accurateInkSamples: 0,
    toleranceRadius: 20
  };

  const targetPattern = {
    waypointsBlueprintUpper: [],
    waypointsWallUpper: [],
    waypointsBlueprintLower: [],
    waypointsWallLower: []
  };

  function buildTargetWaypoints() {
    targetPattern.waypointsBlueprintUpper = [];
    targetPattern.waypointsWallUpper = [];
    targetPattern.waypointsBlueprintLower = [];
    targetPattern.waypointsWallLower = [];

    const steps = 72;

    const rUpper = 36;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const r = rUpper * (0.85 + 0.15 * Math.cos(6 * t));
      const bx = mechanism.hub.x - 35 + Math.cos(t) * r;
      const by = mechanism.hub.y - 42 + Math.sin(t) * r;

      const wx = mechanism.fulcrum.x - mechanism.scaleRatio * (bx - mechanism.fulcrum.x);
      const wy = ZONES.wallUpper.y + ZONES.wallUpper.h / 2 - mechanism.scaleRatio * (by - mechanism.fulcrum.y) * 0.65;

      targetPattern.waypointsBlueprintUpper.push({ x: bx, y: by, traced: false });
      targetPattern.waypointsWallUpper.push({ x: wx, y: wy, traced: false });
    }

    const rLower = 38;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const r = rLower * (0.8 + 0.2 * Math.sin(5 * t));
      const bx = mechanism.hub.x + 35 + Math.cos(t) * r;
      const by = mechanism.hub.y + 42 + Math.sin(t) * r;

      const wx = mechanism.fulcrum.x - mechanism.scaleRatio * (bx - mechanism.fulcrum.x);
      const wy = ZONES.wallLower.y + ZONES.wallLower.h / 2 - mechanism.scaleRatio * (by - mechanism.fulcrum.y) * 0.65;

      targetPattern.waypointsBlueprintLower.push({ x: bx, y: by, traced: false });
      targetPattern.waypointsWallLower.push({ x: wx, y: wy, traced: false });
    }
  }

  const mechanism = {
    hub: { x: 245, y: 375 },
    primaryRadius: 70,
    epicycleRadius: 40,
    primaryAngle: -Math.PI / 4,
    epicycleAngle: Math.PI / 3,
    primarySpeed: 0.85,
    epicycleSpeed: -2.1,
    autoDrive: false,
    penDown: false,
    isDragging: false,

    scaleRatio: 3,
    fulcrum: { x: 472, y: 375 },

    joints: {
      carrierPin: { x: 0, y: 0 },
      stylus: { x: 0, y: 0 },
      nib: { x: 0, y: 0 },
      prevNib: null,
      pantographElbowA: { x: 0, y: 0 },
      pantographElbowB: { x: 0, y: 0 }
    },

    stylusTrail: [],
    maxStylusTrail: 240
  };

  const game = {
    state: STATES.MENU,
    lastTime: 0,
    elapsedTime: 0,
    keys: {},
    mouse: { x: 0, y: 0, isDown: false, hoveredButton: false },
    startButton: {
      x: WIDTH / 2 - 130,
      y: 460,
      width: 260,
      height: 58,
      label: "START LEVEL 2"
    },
    restartButton: {
      x: WIDTH / 2 - 130,
      y: 455,
      width: 260,
      height: 58,
      label: "RECALIBRATE"
    }
  };

  function clearWallInkLayers() {
    wallUpperCtx.clearRect(0, 0, wallUpperCanvas.width, wallUpperCanvas.height);
    wallLowerCtx.clearRect(0, 0, wallLowerCanvas.width, wallLowerCanvas.height);
  }

  function stampChalkStrokeOnWall(x, y) {
    if (y >= ZONES.wallUpper.y && y <= ZONES.wallUpper.y + ZONES.wallUpper.h) {
      const lx = x - ZONES.wallUpper.x;
      const ly = y - ZONES.wallUpper.y;
      wallUpperCtx.save();
      wallUpperCtx.beginPath();
      wallUpperCtx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      wallUpperCtx.fillStyle = PALETTE.goldChalk;
      wallUpperCtx.fill();
      wallUpperCtx.restore();
    } else if (y >= ZONES.wallLower.y && y <= ZONES.wallLower.y + ZONES.wallLower.h) {
      const lx = x - ZONES.wallLower.x;
      const ly = y - ZONES.wallLower.y;
      wallLowerCtx.save();
      wallLowerCtx.beginPath();
      wallLowerCtx.arc(lx, ly, 3.5, 0, Math.PI * 2);
      wallLowerCtx.fillStyle = PALETTE.goldChalk;
      wallLowerCtx.fill();
      wallLowerCtx.restore();
    }
  }

  function setState(newState) {
    game.state = newState;
    if (newState === STATES.PLAYING) {
      canvas.style.cursor = "default";
      game.mouse.hoveredButton = false;
      resetMechanism();
    }
  }

  function resetMechanism() {
    mechanism.primaryAngle = -Math.PI / 4;
    mechanism.epicycleAngle = Math.PI / 3;
    mechanism.stylusTrail = [];
    mechanism.joints.prevNib = null;
    scoring.totalInkSamples = 0;
    scoring.accurateInkSamples = 0;
    scoring.completionPercent = 0;
    scoring.precisionPercent = 100;
    tideSystem.timer = 0;
    game.elapsedTime = 0;
    jamSystem.isJammed = false;
    jamSystem.jamTimer = 0;
    jamSystem.sparks = [];
    initTideParticles();
    clearWallInkLayers();
    buildTargetWaypoints();
    updateForwardKinematics(false);
  }

  function getCanvasCoordinates(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (WIDTH / rect.width),
      y: (clientY - rect.top) * (HEIGHT / rect.height)
    };
  }

  function isPointInRect(px, py, rect) {
    return (
      px >= rect.x &&
      px <= rect.x + rect.width &&
      py >= rect.y &&
      py <= rect.y + rect.height
    );
  }

  window.addEventListener("keydown", (e) => {
    game.keys[e.code] = true;

    if (e.key === "Enter" && (game.state === STATES.MENU || game.state === STATES.LEVEL_COMPLETE || game.state === STATES.GAME_OVER)) {
      setState(STATES.PLAYING);
    } else if (game.state === STATES.PLAYING && !jamSystem.isJammed) {
      if (e.code === "Space") {
        e.preventDefault();
        mechanism.penDown = !mechanism.penDown;
        mechanism.joints.prevNib = mechanism.penDown
          ? { x: mechanism.joints.nib.x, y: mechanism.joints.nib.y }
          : null;
      } else if (e.code === "KeyM") {
        mechanism.autoDrive = !mechanism.autoDrive;
      } else if (e.code === "KeyC") {
        resetMechanism();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    game.keys[e.code] = false;
  });

  canvas.addEventListener("mousedown", (e) => {
    const pos = getCanvasCoordinates(e.clientX, e.clientY);
    game.mouse.x = pos.x;
    game.mouse.y = pos.y;
    game.mouse.isDown = true;

    if (game.state === STATES.MENU) {
      if (isPointInRect(pos.x, pos.y, game.startButton)) {
        setState(STATES.PLAYING);
      }
    } else if (game.state === STATES.LEVEL_COMPLETE || game.state === STATES.GAME_OVER) {
      if (isPointInRect(pos.x, pos.y, game.restartButton)) {
        setState(STATES.PLAYING);
      }
    } else if (game.state === STATES.PLAYING && !jamSystem.isJammed) {
      const t = ZONES.table;
      if (pos.x >= t.x && pos.x <= t.x + t.w && pos.y >= t.y && pos.y <= t.y + t.h) {
        mechanism.isDragging = true;
        mechanism.penDown = true;
        mechanism.joints.prevNib = { x: mechanism.joints.nib.x, y: mechanism.joints.nib.y };
        solveMouseSteering(pos.x, pos.y);
      }
    }
  });

  canvas.addEventListener("mousemove", (e) => {
    const pos = getCanvasCoordinates(e.clientX, e.clientY);
    game.mouse.x = pos.x;
    game.mouse.y = pos.y;

    if (game.state === STATES.MENU) {
      game.mouse.hoveredButton = isPointInRect(pos.x, pos.y, game.startButton);
      canvas.style.cursor = game.mouse.hoveredButton ? "pointer" : "default";
    } else if (game.state === STATES.LEVEL_COMPLETE || game.state === STATES.GAME_OVER) {
      game.mouse.hoveredButton = isPointInRect(pos.x, pos.y, game.restartButton);
      canvas.style.cursor = game.mouse.hoveredButton ? "pointer" : "default";
    } else if (game.state === STATES.PLAYING && mechanism.isDragging && !jamSystem.isJammed) {
      solveMouseSteering(pos.x, pos.y);
    }
  });

  window.addEventListener("mouseup", () => {
    game.mouse.isDown = false;
    if (mechanism.isDragging) {
      mechanism.isDragging = false;
      mechanism.penDown = false;
      mechanism.joints.prevNib = null;
    }
  });

  function solveMouseSteering(mx, my) {
    const { hub, primaryRadius } = mechanism;
    const dx = mx - hub.x;
    const dy = my - hub.y;
    if (Math.hypot(dx, dy) < 1) return;

    const targetGlobalAngle = Math.atan2(dy, dx);
    const angleDiff = Math.atan2(
      Math.sin(targetGlobalAngle - mechanism.primaryAngle),
      Math.cos(targetGlobalAngle - mechanism.primaryAngle)
    );
    mechanism.primaryAngle += angleDiff * 0.28;

    const currentPinX = hub.x + Math.cos(mechanism.primaryAngle) * primaryRadius;
    const currentPinY = hub.y + Math.sin(mechanism.primaryAngle) * primaryRadius;
    const toMouseAngle = Math.atan2(my - currentPinY, mx - currentPinX);

    const epicycleTargetAngle = toMouseAngle - mechanism.primaryAngle;
    const epicycleDiff = Math.atan2(
      Math.sin(epicycleTargetAngle - mechanism.epicycleAngle),
      Math.cos(epicycleTargetAngle - mechanism.epicycleAngle)
    );
    mechanism.epicycleAngle += epicycleDiff * 0.35;

    updateForwardKinematics(true);
  }

  function distPointToSegment(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    const projX = x1 + t * (x2 - x1);
    const projY = y1 + t * (y2 - y1);
    return Math.hypot(px - projX, py - projY);
  }

  function checkCollisionsAndHazards() {
    const j = mechanism.joints;
    const segments = [
      [j.stylus.x, j.stylus.y, j.pantographElbowA.x, j.pantographElbowA.y],
      [j.pantographElbowA.x, j.pantographElbowA.y, mechanism.fulcrum.x, mechanism.fulcrum.y],
      [j.stylus.x, j.stylus.y, j.pantographElbowB.x, j.pantographElbowB.y],
      [j.pantographElbowB.x, j.pantographElbowB.y, j.nib.x, j.nib.y],
      [j.stylus.x, j.stylus.y, mechanism.fulcrum.x, mechanism.fulcrum.y],
      [mechanism.fulcrum.x, mechanism.fulcrum.y, j.nib.x, j.nib.y]
    ];

    let minProximity = 999;
    let collisionDetected = false;
    let impactX = 0;
    let impactY = 0;

    planetarySystem.arms.forEach(arm => {
      const angle = planetarySystem.getArmAngle(arm, game.elapsedTime);
      const orbX = arm.pivot.x + Math.cos(angle) * arm.radius;
      const orbY = arm.pivot.y + Math.sin(angle) * arm.radius;

      segments.forEach(seg => {
        const d = distPointToSegment(orbX, orbY, seg[0], seg[1], seg[2], seg[3]);
        if (d < minProximity) {
          minProximity = d;
        }
        if (d < 24) {
          collisionDetected = true;
          impactX = orbX;
          impactY = orbY;
        }
      });
    });

    jamSystem.warningProximity = (minProximity < 55);

    if (collisionDetected && !jamSystem.isJammed) {
      triggerMechanicalJam(impactX, impactY);
    }
  }

  function triggerMechanicalJam(x, y) {
    jamSystem.isJammed = true;
    jamSystem.jamTimer = jamSystem.jamDuration;
    mechanism.penDown = false;
    mechanism.isDragging = false;
    mechanism.joints.prevNib = null;
    jamSystem.screenShakeTimer = 0.45;

    scoring.precisionPercent = Math.max(0, scoring.precisionPercent - 18);
    spawnSparks(x, y);

    if (scoring.precisionPercent <= 0 && game.state === STATES.PLAYING) {
      game.state = STATES.GAME_OVER;
    }
  }

  function updateForwardKinematics(allowInk = true) {
    const { hub, primaryRadius, epicycleRadius, primaryAngle, epicycleAngle, fulcrum, scaleRatio, joints } = mechanism;

    joints.carrierPin.x = hub.x + Math.cos(primaryAngle) * primaryRadius;
    joints.carrierPin.y = hub.y + Math.sin(primaryAngle) * primaryRadius;

    const totalEpicycleAngle = primaryAngle + epicycleAngle;
    joints.stylus.x = joints.carrierPin.x + Math.cos(totalEpicycleAngle) * epicycleRadius;
    joints.stylus.y = joints.carrierPin.y + Math.sin(totalEpicycleAngle) * epicycleRadius;

    const vx = joints.stylus.x - fulcrum.x;
    const vy = joints.stylus.y - fulcrum.y;

    joints.nib.x = fulcrum.x - scaleRatio * vx;
    joints.nib.y = fulcrum.y - scaleRatio * vy;

    const pdx = joints.nib.x - joints.stylus.x;
    const pdy = joints.nib.y - joints.stylus.y;
    const dist = Math.hypot(pdx, pdy) || 1;
    const nx = -pdy / dist;
    const ny = pdx / dist;
    const trussOffset = 44;

    joints.pantographElbowA.x = joints.stylus.x + pdx * 0.25 + nx * trussOffset;
    joints.pantographElbowA.y = joints.stylus.y + pdy * 0.25 + ny * trussOffset;

    joints.pantographElbowB.x = fulcrum.x + pdx * 0.5 - nx * (trussOffset * 1.4);
    joints.pantographElbowB.y = fulcrum.y + pdy * 0.5 - ny * (trussOffset * 1.4);

    if (allowInk) {
      mechanism.stylusTrail.push({ x: joints.stylus.x, y: joints.stylus.y });
      if (mechanism.stylusTrail.length > mechanism.maxStylusTrail) {
        mechanism.stylusTrail.shift();
      }

      if (mechanism.penDown && !jamSystem.isJammed) {
        stampChalkStrokeOnWall(joints.nib.x, joints.nib.y);

        scoring.totalInkSamples++;
        let nearWaypoint = false;
        const tol = scoring.toleranceRadius;

        targetPattern.waypointsWallUpper.forEach(wp => {
          if (Math.hypot(joints.nib.x - wp.x, joints.nib.y - wp.y) <= tol) {
            wp.traced = true;
            nearWaypoint = true;
          }
        });

        targetPattern.waypointsWallLower.forEach(wp => {
          if (Math.hypot(joints.nib.x - wp.x, joints.nib.y - wp.y) <= tol) {
            wp.traced = true;
            nearWaypoint = true;
          }
        });

        if (nearWaypoint) {
          scoring.accurateInkSamples++;
        } else {
          if (scoring.totalInkSamples % 5 === 0) {
            scoring.precisionPercent = Math.max(0, scoring.precisionPercent - 1);
          }
        }

        const totalWps = targetPattern.waypointsWallUpper.length + targetPattern.waypointsWallLower.length;
        const tracedUpper = targetPattern.waypointsWallUpper.filter(wp => wp.traced).length;
        const tracedLower = targetPattern.waypointsWallLower.filter(wp => wp.traced).length;
        scoring.completionPercent = Math.round(((tracedUpper + tracedLower) / totalWps) * 100);

        if (scoring.precisionPercent <= 0 && game.state === STATES.PLAYING) {
          game.state = STATES.GAME_OVER;
        } else if (scoring.completionPercent >= scoring.targetCompletion && game.state === STATES.PLAYING) {
          game.state = STATES.LEVEL_COMPLETE;
        }
      } else {
        joints.prevNib = null;
      }
    }
  }

  function update(dt) {
    game.elapsedTime += dt;

    if (jamSystem.screenShakeTimer > 0) {
      jamSystem.screenShakeTimer -= dt;
    }
    updateSparks(dt);

    if (game.state === STATES.PLAYING) {
      updateTideSystem(dt);

      if (jamSystem.isJammed) {
        jamSystem.jamTimer -= dt;
        if (jamSystem.jamTimer <= 0) {
          jamSystem.isJammed = false;
        }
      }

      checkCollisionsAndHazards();

      const manualSpeed = 2.2;
      let moved = false;

      if (Math.abs(tideSystem.force) > 0.01) {
        const fx = tideSystem.force;
        const fy = -tideSystem.force * 0.45;

        const primaryTorque =
          (-Math.sin(mechanism.primaryAngle) * fx + Math.cos(mechanism.primaryAngle) * fy) *
          tideSystem.maxPrimaryDrift;

        const totalEpiAngle = mechanism.primaryAngle + mechanism.epicycleAngle;
        const epicycleTorque =
          (-Math.sin(totalEpiAngle) * fx + Math.cos(totalEpiAngle) * fy) *
          tideSystem.maxEpicycleDrift;

        mechanism.primaryAngle += primaryTorque * dt;
        mechanism.epicycleAngle += epicycleTorque * dt;
        moved = true;
      }

      if (mechanism.autoDrive) {
        mechanism.primaryAngle += mechanism.primarySpeed * dt;
        mechanism.epicycleAngle += mechanism.epicycleSpeed * dt;
        moved = true;
      }

      if (!jamSystem.isJammed) {
        if (game.keys["KeyA"] || game.keys["ArrowLeft"]) {
          mechanism.primaryAngle -= manualSpeed * dt;
          moved = true;
        }
        if (game.keys["KeyD"] || game.keys["ArrowRight"]) {
          mechanism.primaryAngle += manualSpeed * dt;
          moved = true;
        }
        if (game.keys["KeyW"] || game.keys["ArrowUp"]) {
          mechanism.epicycleAngle += manualSpeed * 1.4 * dt;
          moved = true;
        }
        if (game.keys["KeyS"] || game.keys["ArrowDown"]) {
          mechanism.epicycleAngle -= manualSpeed * 1.4 * dt;
          moved = true;
        }

        if (mechanism.isDragging) {
          solveMouseSteering(game.mouse.x, game.mouse.y);
          moved = false;
        }
      }

      if (moved || jamSystem.isJammed) {
        updateForwardKinematics(true);
      }
    }
  }

  function drawBrassCornerBezel(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

    const rOffsets = [
      [x + 6, y + 6],
      [x + w - 6, y + 6],
      [x + 6, y + h - 6],
      [x + w - 6, y + h - 6]
    ];
    rOffsets.forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.brassLight;
      ctx.fill();
    });
    ctx.restore();
  }

  function drawSemicircularTideGauge(cx, topY) {
    const panelW = 350;
    const panelH = 88;
    const px = cx - panelW / 2;

    drawBrassCornerBezel(px, topY, panelW, panelH);

    ctx.save();
    const dialCx = cx;
    const dialCy = topY + 62;
    const radius = 44;

    ctx.beginPath();
    ctx.arc(dialCx, dialCy, radius, Math.PI, 0, false);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#080c14";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialCx, dialCy, radius + 4, Math.PI, 0, false);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialCx, dialCy, radius, Math.PI, Math.PI * 1.43, false);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(229, 115, 115, 0.45)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialCx, dialCy, radius, Math.PI * 1.43, Math.PI * 1.57, false);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(244, 232, 193, 0.7)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialCx, dialCy, radius, Math.PI * 1.57, Math.PI * 2, false);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(77, 182, 172, 0.45)";
    ctx.stroke();

    for (let i = 0; i <= 10; i++) {
      const tickAngle = Math.PI + (i / 10) * Math.PI;
      const innerR = i % 5 === 0 ? radius - 9 : radius - 5;
      ctx.beginPath();
      ctx.moveTo(dialCx + Math.cos(tickAngle) * innerR, dialCy + Math.sin(tickAngle) * innerR);
      ctx.lineTo(dialCx + Math.cos(tickAngle) * (radius + 2), dialCy + Math.sin(tickAngle) * (radius + 2));
      ctx.strokeStyle = PALETTE.parchmentMuted;
      ctx.lineWidth = i % 5 === 0 ? 1.5 : 1;
      ctx.stroke();
    }

    const needleAngle = Math.PI * 1.5 + tideSystem.force * (Math.PI * 0.48);
    const nx = dialCx + Math.cos(needleAngle) * (radius - 2);
    const ny = dialCy + Math.sin(needleAngle) * (radius - 2);

    ctx.beginPath();
    ctx.moveTo(dialCx, dialCy);
    ctx.lineTo(nx, ny);
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialCx, dialCy, 6, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fill();
    ctx.strokeStyle = PALETTE.bgDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.tideEbb;
    ctx.fillText("◀ EBB", px + 14, topY + 24);

    ctx.fillStyle = PALETTE.parchmentMuted;
    ctx.font = "11px Georgia, serif";
    ctx.fillText(`DRIFT: ${Math.round(Math.abs(tideSystem.force) * 100)}%`, px + 14, topY + 42);

    ctx.textAlign = "right";
    ctx.font = "bold 11px Georgia, serif";
    ctx.fillStyle = PALETTE.tideFlood;
    ctx.fillText("FLOOD ▶", px + panelW - 14, topY + 24);

    ctx.fillStyle = PALETTE.brassLight;
    ctx.font = "11px Georgia, serif";
    ctx.fillText(`REV: ${tideSystem.timeToNextReversal.toFixed(1)}s`, px + panelW - 14, topY + 42);

    ctx.textAlign = "center";
    ctx.font = "bold 11px Georgia, serif";
    ctx.fillStyle = tideSystem.phase === "SLACK WATER"
      ? PALETTE.tideSlack
      : (tideSystem.phase === "FLOOD" ? PALETTE.tideFlood : PALETTE.tideEbb);
    ctx.fillText(tideSystem.phase, dialCx, topY + 80);

    ctx.restore();
  }

  function drawBrassPressureDial(cx, cy, radius, value, maxVal, label, subLabel, accentColor, targetMark = null) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#0a0f1a";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.stroke();

    const startA = Math.PI * 0.75;
    const spanA = Math.PI * 1.5;
    const endA = startA + spanA;

    ctx.beginPath();
    ctx.arc(cx, cy, radius - 8, startA, endA);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(244, 232, 193, 0.14)";
    ctx.stroke();

    const clampedRatio = Math.max(0, Math.min(1, value / maxVal));
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 8, startA, startA + spanA * clampedRatio);
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentColor;
    ctx.stroke();

    if (targetMark !== null) {
      const targetA = startA + spanA * (targetMark / maxVal);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(targetA) * (radius - 13), cy + Math.sin(targetA) * (radius - 13));
      ctx.lineTo(cx + Math.cos(targetA) * (radius - 4), cy + Math.sin(targetA) * (radius - 4));
      ctx.strokeStyle = PALETTE.goldTraced;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const needleA = startA + spanA * clampedRatio;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleA) * (radius - 10), cy + Math.sin(needleA) * (radius - 10));
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fill();

    ctx.textAlign = "center";
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillStyle = accentColor;
    ctx.fillText(`${Math.round(value)}%`, cx, cy + radius - 7);
    ctx.restore();
  }

  function drawRetrogradeIndicator(x, y, w, h) {
    drawBrassCornerBezel(x, y, w, h);

    const status = planetarySystem.getRetrogradeStatus(game.elapsedTime);
    const pulse = 0.5 + 0.5 * Math.sin(game.elapsedTime * 9);

    ctx.save();
    const iconCx = x + 32;
    const iconCy = y + h / 2;

    ctx.beginPath();
    ctx.arc(iconCx, iconCy, 14, 0, Math.PI * 2);
    if (status.isRetrograde) {
      ctx.strokeStyle = PALETTE.dangerRed;
      ctx.lineWidth = 2.5;
    } else if (status.isWarning) {
      ctx.strokeStyle = `rgba(255, 183, 77, ${0.4 + 0.6 * pulse})`;
      ctx.lineWidth = 2.5;
    } else {
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.lineWidth = 1.5;
    }
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 16px Georgia, serif";
    ctx.fillStyle = status.isRetrograde
      ? PALETTE.dangerRed
      : (status.isWarning ? `rgba(255, 202, 40, ${0.5 + 0.5 * pulse})` : PALETTE.parchmentMuted);
    ctx.fillText("℞", iconCx, iconCy + 1);

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = "bold 11px Georgia, serif";
    if (status.isRetrograde) {
      ctx.fillStyle = PALETTE.dangerRed;
      ctx.fillText("RETROGRADE ACTIVE", x + 56, y + 23);
      ctx.font = "11px Georgia, serif";
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText("ORBITS REVERSED!", x + 56, y + 40);
    } else if (status.isWarning) {
      ctx.fillStyle = PALETTE.sparkColor;
      ctx.fillText("RETROGRADE IMMINENT", x + 56, y + 23);
      ctx.font = "11px Georgia, serif";
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText(`REVERSAL IN ${status.minCountdown.toFixed(1)}s`, x + 56, y + 40);
    } else {
      ctx.fillStyle = PALETTE.brassLight;
      ctx.fillText("ORRERY ORBIT: PROGRADE", x + 56, y + 23);
      ctx.font = "11px Georgia, serif";
      ctx.fillStyle = PALETTE.parchmentMuted;
      ctx.fillText(`NEXT ℞ IN ${status.minCountdown.toFixed(1)}s`, x + 56, y + 40);
    }

    ctx.restore();
  }

  function drawTopAndBottomHUD() {
    const leftPanelX = 24;
    const topY = 8;
    const leftPanelW = 420;
    const panelH = 54;

    drawBrassCornerBezel(leftPanelX, topY, leftPanelW, panelH);

    const compColor = scoring.completionPercent >= scoring.targetCompletion
      ? PALETTE.goldTraced
      : PALETTE.cyanTrace;
    drawBrassPressureDial(
      leftPanelX + 34,
      topY + 27,
      23,
      scoring.completionPercent,
      100,
      "COMPLETION",
      "TARGET 90%",
      compColor,
      scoring.targetCompletion
    );

    ctx.save();
    ctx.textAlign = "left";
    ctx.font = "bold 11px Georgia, serif";
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fillText("COMPLETION", leftPanelX + 64, topY + 23);
    ctx.font = "11px Georgia, serif";
    ctx.fillStyle = PALETTE.parchmentMuted;
    ctx.fillText(`GOAL: ${scoring.targetCompletion}%`, leftPanelX + 64, topY + 39);
    ctx.restore();

    const integColor = scoring.precisionPercent > 40
      ? PALETTE.brassLight
      : (scoring.precisionPercent > 20 ? PALETTE.sparkColor : PALETTE.dangerRed);
    drawBrassPressureDial(
      leftPanelX + 225,
      topY + 27,
      23,
      scoring.precisionPercent,
      100,
      "INTEGRITY",
      "PRECISION",
      integColor,
      null
    );

    ctx.save();
    ctx.textAlign = "left";
    ctx.font = "bold 11px Georgia, serif";
    ctx.fillStyle = integColor;
    ctx.fillText("INTEGRITY", leftPanelX + 255, topY + 23);
    ctx.font = "11px Georgia, serif";
    ctx.fillStyle = PALETTE.parchmentMuted;
    ctx.fillText("PRECISION", leftPanelX + 255, topY + 39);
    ctx.restore();

    drawSemicircularTideGauge(WIDTH / 2, topY);

    const rightPanelW = 420;
    const rightPanelX = WIDTH - 24 - rightPanelW;
    drawRetrogradeIndicator(rightPanelX, topY, 248, panelH);

    const nibBoxX = rightPanelX + 254;
    const nibBoxW = rightPanelW - 254;
    drawBrassCornerBezel(nibBoxX, topY, nibBoxW, panelH);

    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 11px Georgia, serif";
    if (jamSystem.isJammed) {
      ctx.fillStyle = PALETTE.dangerRed;
      ctx.fillText("⚠️ JAMMED", nibBoxX + nibBoxW / 2, topY + 23);
      ctx.font = "11px Georgia, serif";
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText(`STUN: ${jamSystem.jamTimer.toFixed(1)}s`, nibBoxX + nibBoxW / 2, topY + 40);
    } else {
      ctx.fillStyle = mechanism.penDown ? PALETTE.goldTraced : PALETTE.parchmentMuted;
      ctx.fillText(mechanism.penDown ? "NIB: ENGAGED" : "NIB: LIFTED", nibBoxX + nibBoxW / 2, topY + 23);
      ctx.font = "11px Georgia, serif";
      ctx.fillStyle = PALETTE.brassLight;
      ctx.fillText(mechanism.autoDrive ? "DRIVE: MOTOR" : "DRIVE: MANUAL", nibBoxX + nibBoxW / 2, topY + 40);
    }
    ctx.restore();

    const botY = HEIGHT - 46;
    const botH = 36;
    drawBrassCornerBezel(24, botY, WIDTH - 48, botH);

    ctx.save();
    ctx.font = "12px Georgia, serif";
    ctx.textBaseline = "middle";
    const midY = botY + botH / 2;

    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillText(
      "LEVEL 2 CONTROLS:   [DRAG BLUEPRINT] Transition Upper/Lower   •   [SPACE] Toggle Nib   •   [W/S/A/D] Counter-Steer",
      42,
      midY
    );

    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fillText(
      "[M] Motor Drive   •   [C] Recalibrate",
      WIDTH - 42,
      midY
    );
    ctx.restore();
  }

  function drawDraftingTableZone() {
    const t = ZONES.table;
    ctx.save();
    ctx.fillStyle = PALETTE.woodFrame;
    ctx.fillRect(t.x, t.y, t.w, t.h);

    ctx.strokeStyle = PALETTE.woodTrim;
    ctx.lineWidth = 8;
    ctx.strokeRect(t.x + 4, t.y + 4, t.w - 8, t.h - 8);

    ctx.fillStyle = PALETTE.brassDark;
    const cornerSize = 18;
    ctx.fillRect(t.x, t.y, cornerSize, cornerSize);
    ctx.fillRect(t.x + t.w - cornerSize, t.y, cornerSize, cornerSize);
    ctx.fillRect(t.x, t.y + t.h - cornerSize, cornerSize, cornerSize);
    ctx.fillRect(t.x + t.w - cornerSize, t.y + t.h - cornerSize, cornerSize, cornerSize);

    const bp = { x: t.x + 22, y: t.y + 36, w: t.w - 44, h: t.h - 56 };
    ctx.fillStyle = PALETTE.blueprintPaper;
    ctx.fillRect(bp.x, bp.y, bp.w, bp.h);

    ctx.strokeStyle = PALETTE.blueprintGrid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = bp.x + 20; gx < bp.x + bp.w; gx += 20) {
      ctx.moveTo(gx, bp.y);
      ctx.lineTo(gx, bp.y + bp.h);
    }
    for (let gy = bp.y + 20; gy < bp.y + bp.h; gy += 20) {
      ctx.moveTo(bp.x, gy);
      ctx.lineTo(bp.x + bp.w, gy);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(100, 216, 203, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bp.x + 6, bp.y + 6, bp.w - 12, bp.h - 12);

    if (targetPattern.waypointsBlueprintUpper.length > 1) {
      ctx.beginPath();
      ctx.moveTo(targetPattern.waypointsBlueprintUpper[0].x, targetPattern.waypointsBlueprintUpper[0].y);
      for (let i = 1; i < targetPattern.waypointsBlueprintUpper.length; i++) {
        ctx.lineTo(targetPattern.waypointsBlueprintUpper[i].x, targetPattern.waypointsBlueprintUpper[i].y);
      }
      ctx.closePath();
      ctx.strokeStyle = PALETTE.targetOutline;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (targetPattern.waypointsBlueprintLower.length > 1) {
      ctx.beginPath();
      ctx.moveTo(targetPattern.waypointsBlueprintLower[0].x, targetPattern.waypointsBlueprintLower[0].y);
      for (let i = 1; i < targetPattern.waypointsBlueprintLower.length; i++) {
        ctx.lineTo(targetPattern.waypointsBlueprintLower[i].x, targetPattern.waypointsBlueprintLower[i].y);
      }
      ctx.closePath();
      ctx.strokeStyle = PALETTE.targetOutline;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText("DRAFTING TABLE  •  DUAL BLUEPRINT (1x)", t.x + 24, t.y + 24);
    ctx.restore();
  }

  function drawDividedWallZones() {
    const u = ZONES.wallUpper;
    ctx.save();
    ctx.fillStyle = PALETTE.stoneBase;
    ctx.fillRect(u.x, u.y, u.w, u.h);
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 5;
    ctx.strokeRect(u.x + 3, u.y + 3, u.w - 6, u.h - 6);

    const l = ZONES.wallLower;
    ctx.fillStyle = PALETTE.stoneBase;
    ctx.fillRect(l.x, l.y, l.w, l.h);
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 5;
    ctx.strokeRect(l.x + 3, l.y + 3, l.w - 6, l.h - 6);

    const bridgeY = u.y + u.h;
    ctx.fillStyle = PALETTE.woodFrame;
    ctx.fillRect(u.x, bridgeY, u.w, 16);
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(u.x, bridgeY, u.w, 16);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("✦ CENTRAL PLANETARY GEAR HOUSING & PIVOT MATRIX ✦", u.x + u.w / 2, bridgeY + 12);

    ctx.restore();
  }

  function drawTargetWaypointsOnWall() {
    ctx.save();
    ctx.beginPath();
    ctx.rect(ZONES.wallUpper.x + 12, ZONES.wallUpper.y + 12, ZONES.wallUpper.w - 24, ZONES.wallUpper.h - 24);
    ctx.clip();

    targetPattern.waypointsWallUpper.forEach(wp => {
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, wp.traced ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = wp.traced ? PALETTE.targetWallTraced : PALETTE.targetWallUntraced;
      ctx.fill();
    });
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(ZONES.wallLower.x + 12, ZONES.wallLower.y + 12, ZONES.wallLower.w - 24, ZONES.wallLower.h - 24);
    ctx.clip();

    targetPattern.waypointsWallLower.forEach(wp => {
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, wp.traced ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = wp.traced ? PALETTE.targetWallTraced : PALETTE.targetWallUntraced;
      ctx.fill();
    });
    ctx.restore();
  }

  function drawPlanetaryArms() {
    planetarySystem.arms.forEach((arm) => {
      const angle = planetarySystem.getArmAngle(arm, game.elapsedTime);
      const orbX = arm.pivot.x + Math.cos(angle) * arm.radius;
      const orbY = arm.pivot.y + Math.sin(angle) * arm.radius;

      ctx.save();
      ctx.beginPath();
      ctx.arc(arm.pivot.x, arm.pivot.y, arm.radius, angle, angle + Math.PI * 0.75);
      ctx.strokeStyle = jamSystem.warningProximity ? "rgba(239, 83, 80, 0.85)" : PALETTE.warningArc;
      ctx.lineWidth = jamSystem.warningProximity ? 4 : 3;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = PALETTE.brassDark;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(arm.pivot.x, arm.pivot.y);
      ctx.lineTo(orbX, orbY);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.brassLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(arm.pivot.x, arm.pivot.y);
      ctx.lineTo(orbX, orbY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(arm.pivot.x, arm.pivot.y, arm.gearRadius, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.stoneBase;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.brassLight;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(orbX, orbY, 12, 0, Math.PI * 2);
      ctx.fillStyle = arm.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = PALETTE.parchment;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(orbX, orbY, 20, 0, Math.PI * 2);
      ctx.strokeStyle = arm.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    });
  }

  function drawSparksAndJamFX() {
    if (jamSystem.isJammed) {
      ctx.save();
      ctx.fillStyle = PALETTE.jamRed;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.restore();
    }

    if (jamSystem.sparks.length > 0) {
      ctx.save();
      jamSystem.sparks.forEach(s => {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.sparkColor;
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fill();
      });
      ctx.restore();
    }
  }

  function drawAmbientTideParticles() {
    const absForce = Math.abs(tideSystem.force);
    if (absForce > 0.05) {
      ctx.save();
      const isFlood = tideSystem.force > 0;
      ctx.strokeStyle = isFlood ? PALETTE.tideFlood : PALETTE.tideEbb;
      ctx.globalAlpha = absForce * 0.22;
      ctx.lineWidth = 1.5;

      const streakLen = 18 + absForce * 36;
      tideSystem.particles.forEach(p => {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(
          p.x - (isFlood ? 1 : -1) * streakLen,
          p.y + (isFlood ? 0.45 : -0.45) * streakLen
        );
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  function drawGear(cx, cy, outerRadius, teeth, angle, fill, stroke) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const innerRadius = outerRadius - 6;
    const step = (Math.PI * 2) / teeth;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.25;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.75;

      if (i === 0) {
        ctx.moveTo(Math.cos(a0) * innerRadius, Math.sin(a0) * innerRadius);
      } else {
        ctx.lineTo(Math.cos(a0) * innerRadius, Math.sin(a0) * innerRadius);
      }
      ctx.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
      ctx.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
      ctx.lineTo(Math.cos(a3) * innerRadius, Math.sin(a3) * innerRadius);
    }
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerRadius * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * 10, Math.sin(sa) * 10);
      ctx.lineTo(Math.cos(sa) * (innerRadius * 0.72), Math.sin(sa) * (innerRadius * 0.72));
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBrassLinkageBar(x1, y1, x2, y2, width, highlight = false) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const len = Math.hypot(x2 - x1, y2 - y1);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);

    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(0, -width / 2 + 3, len, width);

    ctx.fillStyle = highlight ? PALETTE.brassLight : PALETTE.brassDark;
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.roundRect(-width * 0.3, -width / 2, len + width * 0.6, width, width / 2);
    ctx.fill();
    ctx.stroke();

    if (len > 36) {
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(len - 14, 0);
      ctx.strokeStyle = PALETTE.brassDeep;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawRivet(x, y, radius = 6) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.bgDark;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, radius * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassDeep;
    ctx.fill();
    ctx.restore();
  }

  function drawStylusTrail() {
    const pts = mechanism.stylusTrail;
    if (pts.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < pts.length; i++) {
      const alpha = i / pts.length;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = PALETTE.cyanTrace;
      ctx.globalAlpha = alpha * 0.7;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlaying() {
    ctx.save();
    if (jamSystem.screenShakeTimer > 0) {
      const sx = (Math.random() - 0.5) * jamSystem.shakeMagnitude;
      const sy = (Math.random() - 0.5) * jamSystem.shakeMagnitude;
      ctx.translate(sx, sy);
    }

    const { hub, fulcrum, joints, primaryRadius } = mechanism;

    drawDraftingTableZone();
    drawDividedWallZones();
    drawTargetWaypointsOnWall();

    drawPlanetaryArms();

    ctx.drawImage(wallUpperCanvas, ZONES.wallUpper.x, ZONES.wallUpper.y);
    ctx.drawImage(wallLowerCanvas, ZONES.wallLower.x, ZONES.wallLower.y);

    drawAmbientTideParticles();
    drawStylusTrail();

    drawGear(hub.x, hub.y, primaryRadius, 28, mechanism.primaryAngle, "rgba(140, 109, 31, 0.28)", PALETTE.brassLight);
    drawGear(joints.carrierPin.x, joints.carrierPin.y, 24, 14, mechanism.primaryAngle + mechanism.epicycleAngle, "rgba(212, 175, 55, 0.35)", PALETTE.parchment);

    drawBrassLinkageBar(hub.x, hub.y, joints.carrierPin.x, joints.carrierPin.y, 12, false);
    drawBrassLinkageBar(joints.carrierPin.x, joints.carrierPin.y, joints.stylus.x, joints.stylus.y, 10, true);

    drawBrassLinkageBar(joints.stylus.x, joints.stylus.y, joints.pantographElbowA.x, joints.pantographElbowA.y, 8, false);
    drawBrassLinkageBar(joints.pantographElbowA.x, joints.pantographElbowA.y, fulcrum.x, fulcrum.y, 8, false);
    drawBrassLinkageBar(joints.stylus.x, joints.stylus.y, joints.pantographElbowB.x, joints.pantographElbowB.y, 8, false);
    drawBrassLinkageBar(joints.pantographElbowB.x, joints.pantographElbowB.y, joints.nib.x, joints.nib.y, 9, false);

    drawBrassLinkageBar(joints.stylus.x, joints.stylus.y, fulcrum.x, fulcrum.y, 11, true);
    drawBrassLinkageBar(fulcrum.x, fulcrum.y, joints.nib.x, joints.nib.y, 13, true);

    ctx.save();
    ctx.beginPath();
    ctx.arc(fulcrum.x, fulcrum.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.bgDark;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.stroke();

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("1:3 PIVOT", fulcrum.x, fulcrum.y + 34);
    ctx.restore();

    drawRivet(hub.x, hub.y, 8);
    drawRivet(joints.carrierPin.x, joints.carrierPin.y, 6);
    drawRivet(joints.pantographElbowA.x, joints.pantographElbowA.y, 5);
    drawRivet(joints.pantographElbowB.x, joints.pantographElbowB.y, 5);
    drawRivet(fulcrum.x, fulcrum.y, 7);

    ctx.save();
    ctx.beginPath();
    ctx.arc(joints.stylus.x, joints.stylus.y, mechanism.isDragging ? 9 : 7, 0, Math.PI * 2);
    ctx.fillStyle = mechanism.isDragging ? PALETTE.brassLight : PALETTE.cyanTrace;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PALETTE.bgDark;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    const nibRadius = mechanism.penDown ? 12 : 8;
    ctx.beginPath();
    ctx.arc(joints.nib.x, joints.nib.y, nibRadius, 0, Math.PI * 2);
    ctx.fillStyle = mechanism.penDown ? PALETTE.goldChalk : PALETTE.parchmentMuted;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = PALETTE.bgDark;
    ctx.stroke();

    if (mechanism.penDown) {
      ctx.beginPath();
      ctx.arc(joints.nib.x, joints.nib.y, 19, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(246, 223, 164, 0.65)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(joints.nib.x, joints.nib.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.bgDark;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(joints.nib.x, joints.nib.y, 14, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(244, 232, 193, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
    }
    ctx.restore();

    drawSparksAndJamFX();
    drawTopAndBottomHUD();

    ctx.restore();
  }

  function drawDecorativeOrrery(cx, cy, time) {
    ctx.save();
    ctx.translate(cx, cy);
    const radii = [180, 235, 290];
    radii.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 1 ? PALETTE.brassLight : PALETTE.brassDark;
      ctx.lineWidth = idx === 1 ? 1.5 : 1;
      ctx.globalAlpha = 0.28;
      ctx.stroke();

      const speed = (idx % 2 === 0 ? 1 : -1) * (0.25 + idx * 0.12);
      const angle = time * speed + idx * 1.4;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * r, Math.sin(angle) * r, 4 + idx, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.brassLight;
      ctx.globalAlpha = 0.45;
      ctx.fill();
    });
    ctx.restore();
  }

  function drawMenu() {
    drawDecorativeOrrery(WIDTH / 2, HEIGHT / 2, game.elapsedTime);

    ctx.save();
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, WIDTH - 72, HEIGHT - 72);
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 1;
    ctx.strokeRect(44, 44, WIDTH - 88, HEIGHT - 88);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "bold 64px Georgia, 'Times New Roman', serif";
    ctx.fillText("ORRERY PANTOGRAPH", WIDTH / 2, 245);

    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2 - 240, 298);
    ctx.lineTo(WIDTH / 2 + 240, 298);
    ctx.stroke();

    ctx.fillStyle = PALETTE.parchmentMuted;
    ctx.font = "italic 22px Georgia, 'Times New Roman', serif";
    ctx.fillText("Level 2: Dual-Target Astrolabe & Sextant", WIDTH / 2, 342);

    const btn = game.startButton;
    const isHovered = game.mouse.hoveredButton;

    ctx.fillStyle = isHovered ? PALETTE.brassDark : "rgba(15, 22, 38, 0.9)";
    ctx.fillRect(btn.x, btn.y, btn.width, btn.height);
    ctx.strokeStyle = isHovered ? PALETTE.parchment : PALETTE.brassLight;
    ctx.lineWidth = 2;
    ctx.strokeRect(btn.x, btn.y, btn.width, btn.height);

    ctx.fillStyle = isHovered ? PALETTE.parchment : PALETTE.brassLight;
    ctx.font = "bold 24px Georgia, 'Times New Roman', serif";
    ctx.fillText(btn.label, btn.x + btn.width / 2, btn.y + btn.height / 2 + 1);

    ctx.fillStyle = PALETTE.parchmentMuted;
    ctx.font = "16px Georgia, 'Times New Roman', serif";
    ctx.fillText("Press ENTER or click START to begin Level 2", WIDTH / 2, 550);
    ctx.restore();
  }

  function drawEndModal(title, subtitle, accentColor) {
    ctx.save();
    ctx.fillStyle = "rgba(11, 16, 27, 0.9)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = accentColor;
    ctx.font = "bold 48px Georgia, 'Times New Roman', serif";
    ctx.fillText(title, WIDTH / 2, HEIGHT / 2 - 65);

    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "22px Georgia, 'Times New Roman', serif";
    ctx.fillText(subtitle, WIDTH / 2, HEIGHT / 2 - 15);

    ctx.font = "18px Georgia, 'Times New Roman', serif";
    ctx.fillStyle = PALETTE.parchmentMuted;
    ctx.fillText(
      `Final Completion: ${scoring.completionPercent}% (Goal: ${scoring.targetCompletion}%)   •   Structural Integrity: ${scoring.precisionPercent}%`,
      WIDTH / 2,
      HEIGHT / 2 + 25
    );

    const btn = game.restartButton;
    const isHovered = game.mouse.hoveredButton;

    ctx.fillStyle = isHovered ? PALETTE.brassDark : "rgba(15, 22, 38, 0.9)";
    ctx.fillRect(btn.x, btn.y, btn.width, btn.height);
    ctx.strokeStyle = isHovered ? PALETTE.parchment : PALETTE.brassLight;
    ctx.lineWidth = 2;
    ctx.strokeRect(btn.x, btn.y, btn.width, btn.height);

    ctx.fillStyle = isHovered ? PALETTE.parchment : PALETTE.brassLight;
    ctx.font = "bold 20px Georgia, 'Times New Roman', serif";
    ctx.fillText(btn.label, btn.x + btn.width / 2, btn.y + btn.height / 2 + 1);
    ctx.restore();
  }

  function render() {
    ctx.fillStyle = PALETTE.canvasBg;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    switch (game.state) {
      case STATES.MENU:
        drawMenu();
        break;
      case STATES.PLAYING:
        drawPlaying();
        break;
      case STATES.LEVEL_COMPLETE:
        drawPlaying();
        drawEndModal("CHAMBER CONQUERED", "Dual Astrolabe and Sextant constellations successfully inscribed.", PALETTE.goldTraced);
        break;
      case STATES.GAME_OVER:
        drawPlaying();
        drawEndModal("STRUCTURAL FAILURE", "Pantograph linkage integrity compromised by planetary collisions.", PALETTE.dangerRed);
        break;
    }
  }

  function gameLoop(timestamp) {
    if (!game.lastTime) game.lastTime = timestamp;
    const dt = Math.min((timestamp - game.lastTime) / 1000, 0.1);
    game.lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();