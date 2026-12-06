// --- Enhanced Visual Systems: Dust Motes, Embers & Astrolabe Rings ---
  const visualFX = {
    dustMotes: [],
    embers: [],
    initParticles() {
      this.dustMotes = [];
      for (let i = 0; i < 35; i++) {
        this.dustMotes.push({
          x: Math.random() * WIDTH,
          y: Math.random() * HEIGHT,
          radius: 1 + Math.random() * 2,
          speedY: -0.2 - Math.random() * 0.4,
          speedX: (Math.random() - 0.5) * 0.3,
          alpha: 0.15 + Math.random() * 0.4
        });
      }
    },
    updateAndDrawDust(ctx, dt) {
      ctx.save();
      this.dustMotes.forEach(mote => {
        mote.y += mote.speedY;
        mote.x += mote.speedX + tideSystem.force * 0.2;

        if (mote.y < 0) mote.y = HEIGHT;
        if (mote.x < 0) mote.x = WIDTH;
        if (mote.x > WIDTH) mote.x = 0;

        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.goldChalk;
        ctx.globalAlpha = mote.alpha;
        ctx.fill();
      });
      ctx.restore();
    },
    spawnEmbers(x, y) {
      for (let i = 0; i < 2; i++) {
        this.embers.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 20,
          vy: -15 - Math.random() * 25,
          life: 0.4 + Math.random() * 0.3,
          maxLife: 0.7,
          size: 1.5 + Math.random() * 2
        });
      }
    },
    updateAndDrawEmbers(ctx, dt) {
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const e = this.embers[i];
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.life -= dt;

        if (e.life <= 0) {
          this.embers.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fillStyle = "#ff7043";
        ctx.shadowColor = "#ffca28";
        ctx.shadowBlur = 8;
        ctx.globalAlpha = Math.max(0, e.life / e.maxLife);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  // Initialize particles on startup
  visualFX.initParticles();

  // Procedural Brass Metallic Gradient Helper
  function createProceduralBrassGradient(ctx, x1, y1, x2, y2) {
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, "#4d3b10");
    grad.addColorStop(0.25, "#8c6d1f");
    grad.addColorStop(0.5, "#d4af37");
    grad.addColorStop(0.75, "#b59029");
    grad.addColorStop(1, "#38290a");
    return grad;
  }

  // Rotating Background Astrolabe Rings influenced by tide
  function drawBackgroundAstrolabeRings(cx, cy, time) {
    ctx.save();
    const tideRotationOffset = tideSystem.timer * 0.15;

    // Outer Ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.08 + tideRotationOffset);
    ctx.strokeStyle = "rgba(212, 175, 55, 0.14)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 160, 0, Math.PI * 2);
    ctx.setLineDash([8, 12]);
    ctx.stroke();
    ctx.restore();

    // Inner Ring (Counter-rotating)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-time * 0.12 - tideRotationOffset * 0.5);
    ctx.strokeStyle = "rgba(100, 216, 203, 0.12)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 115, 0, Math.PI * 2);
    ctx.setLineDash([6, 8]);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }