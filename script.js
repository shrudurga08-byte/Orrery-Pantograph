// --- Game State Completion & Reset Extensions (Level 2 Completion Logic) ---

  function checkLevelCompletionConditions() {
    if (game.state !== STATES.PLAYING) return;

    // Check Win Condition: Completion >= 90% and Precision/Integrity > 50%
    if (scoring.completionPercent >= scoring.targetCompletion && scoring.precisionPercent > 50) {
      game.state = STATES.LEVEL_COMPLETE;
      canvas.style.cursor = "default";
    }
  }

  // Bind Instant Zero-Latency Reset (R Key) & Enter Key Confirmation
  window.addEventListener("keydown", (e) => {
    game.keys[e.code] = true;

    // Instant Zero-Latency Reset via 'KeyR' from any state
    if (e.code === "KeyR") {
      e.preventDefault();
      setState(STATES.PLAYING);
      return;
    }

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

  // Updated Crisp Brass Summary Card & Victory Screen Modal for Level Complete
  function drawLevelCompleteModal(title, subtitle, accentColor) {
    ctx.save();
    // Backdrop shadow overlay
    ctx.fillStyle = "rgba(11, 16, 27, 0.88)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const cardW = 620;
    const cardH = 380;
    const cardX = WIDTH / 2 - cardW / 2;
    const cardY = HEIGHT / 2 - cardH / 2;

    // Render Brass Corner Bezel Card Base
    drawBrassCornerBezel(cardX, cardY, cardW, cardH);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Title
    ctx.fillStyle = accentColor;
    ctx.font = "bold 36px Georgia, 'Times New Roman', serif";
    ctx.fillText(title, WIDTH / 2, cardY + 54);

    // Subtitle
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = "italic 18px Georgia, 'Times New Roman', serif";
    ctx.fillText(subtitle, WIDTH / 2, cardY + 102);

    // Divider Line
    ctx.strokeStyle = PALETTE.brassLight;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + 60, cardY + 135);
    ctx.lineTo(cardX + cardW - 60, cardY + 135);
    ctx.stroke();

    // Stats Grid readout inside card
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillStyle = PALETTE.brassLight;
    ctx.textAlign = "left";
    ctx.fillText("FINAL COMPLETION:", cardX + 70, cardY + 175);
    ctx.fillText("STRUCTURAL INTEGRITY:", cardX + 70, cardY + 215);
    ctx.fillText("CHAMBER STATUS:", cardX + 70, cardY + 255);

    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.goldTraced;
    ctx.fillText(`${scoring.completionPercent}% (Target: ${scoring.targetCompletion}%)`, cardX + cardW - 70, cardY + 175);
    
    ctx.fillStyle = scoring.precisionPercent > 50 ? PALETTE.brassLight : PALETTE.dangerRed;
    ctx.fillText(`${scoring.precisionPercent}%`, cardX + cardW - 70, cardY + 215);

    ctx.fillStyle = PALETTE.tideFlood;
    ctx.fillText("VICTORY (LEVEL 2 CLEARED)", cardX + cardW - 70, cardY + 255);

    // 'Next Level' / 'Victory' Action Button
    const btn = game.restartButton;
    btn.x = WIDTH / 2 - 130;
    btn.y = cardY + cardH - 75;
    btn.label = "NEXT LEVEL / VICTORY";

    const isHovered = game.mouse.hoveredButton;
    ctx.fillStyle = isHovered ? PALETTE.brassDark : "rgba(15, 22, 38, 0.95)";
    ctx.fillRect(btn.x, btn.y, btn.width, btn.height);
    ctx.strokeStyle = isHovered ? PALETTE.parchment : PALETTE.brassLight;
    ctx.lineWidth = 2;
    ctx.strokeRect(btn.x, btn.y, btn.width, btn.height);

    ctx.textAlign = "center";
    ctx.fillStyle = isHovered ? PALETTE.parchment : PALETTE.brassLight;
    ctx.font = "bold 16px Georgia, 'Times New Roman', serif";
    ctx.fillText(btn.label, btn.x + btn.width / 2, btn.y + btn.height / 2 + 1);

    ctx.restore();
  }