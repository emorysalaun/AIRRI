(function() {
	// src/AIRRI/canvas/drawText.ts
	function measureWordWidth(ctx, word, charSpacing) {
		if (charSpacing <= 0) return ctx.measureText(word).width;
		let w = 0;
		for (let i = 0; i < word.length; i++) {
			const ch = word[i];
			w += ctx.measureText(ch).width;
			if (i < word.length - 1) w += charSpacing;
		}
		return w;
	}
	function wrapLines(ctx, text, maxWidth, wordSpacing = 0, charSpacing = 0) {
		const lines = [];
		const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
		const spaceW = ctx.measureText(" ").width;
		function breakLongWord(word) {
			const chunks = [];
			let chunk = "";
			let chunkW = 0;
			for (const ch of word) {
				const chW = ctx.measureText(ch).width;
				const nextW = chunk === "" ? chW : chunkW + charSpacing + chW;
				if (nextW <= maxWidth) {
					chunk += ch;
					chunkW = nextW;
				} else {
					if (chunk.length > 0) chunks.push(chunk);
					chunk = ch;
					chunkW = chW;
				}
			}
			if (chunk.length > 0) chunks.push(chunk);
			return chunks;
		}
		for (const paragraph of paragraphs) {
			if (paragraph === "") {
				lines.push("");
				continue;
			}
			const words = paragraph.split(" ");
			let currentWords = [];
			let currentW = 0;
			for (const word of words) {
				const wordW = measureWordWidth(ctx, word, charSpacing);
				let nextW;
				if (currentWords.length === 0) nextW = wordW;
				else nextW = currentW + spaceW + wordSpacing + wordW;
				if (nextW <= maxWidth) {
					currentWords.push(word);
					currentW = nextW;
					continue;
				}
				if (currentWords.length > 0) {
					lines.push(currentWords.join(" "));
					currentWords = [];
					currentW = 0;
				}
				if (wordW <= maxWidth) {
					currentWords = [word];
					currentW = wordW;
				} else {
					const chunks = breakLongWord(word);
					for (let i = 0; i < chunks.length; i++) {
						const chunk = chunks[i];
						const chunkW = measureWordWidth(ctx, chunk, charSpacing);
						if (i < chunks.length - 1) lines.push(chunk);
						else {
							currentWords = [chunk];
							currentW = chunkW;
						}
					}
				}
			}
			lines.push(currentWords.join(" "));
		}
		return lines;
	}
	function measureTextHeight(canvas, text, fontSize, lineSpacing = 0, wordSpacing = 0, charSpacing = 0) {
		const ctx = canvas.getContext("2d");
		if (!ctx) return 0;
		const rect = canvas.getBoundingClientRect();
		ctx.font = `${fontSize}px 'Roboto Mono', monospace`;
		const lineHeight = fontSize + 4 + lineSpacing;
		return 32 + wrapLines(ctx, text, rect.width - 32, wordSpacing, charSpacing).length * lineHeight;
	}
	function drawLineWithSpacing(ctx, line, x, y, charSpacing, wordSpacing, opacityJitter = 0, random = Math.random) {
		const spaceW = ctx.measureText(" ").width;
		const words = line.split(" ");
		for (let wi = 0; wi < words.length; wi++) {
			const word = words[wi];
			for (let i = 0; i < word.length; i++) {
				const ch = word[i];
				ctx.fillStyle = `rgba(17,17,17,${1 - random() * opacityJitter})`;
				ctx.fillText(ch, x, y);
				x += ctx.measureText(ch).width;
				if (i < word.length - 1) x += charSpacing;
			}
			if (wi < words.length - 1) x += spaceW + wordSpacing;
		}
	}
	function drawText(canvas, text, fontSize, lineSpacing = 0, wordSpacing = 0, charSpacing = 0, opacityJitter = 0, random = Math.random) {
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const dpr = window.devicePixelRatio || 1;
		const rect = canvas.getBoundingClientRect();
		canvas.width = Math.floor(rect.width * dpr);
		canvas.height = Math.floor(rect.height * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.fillStyle = "#fff";
		ctx.fillRect(0, 0, rect.width, rect.height);
		ctx.fillStyle = "#111";
		ctx.font = `${fontSize}px 'Roboto Mono', monospace`;
		ctx.textBaseline = "top";
		const padding = 16;
		const baseLineHeight = fontSize + 4;
		const lineHeight = baseLineHeight + lineSpacing;
		const lines = wrapLines(ctx, text, rect.width - 32, wordSpacing, charSpacing);
		const lineYs = [];
		let y = padding;
		for (const line of lines) {
			lineYs.push(y);
			drawLineWithSpacing(ctx, line, padding, y, charSpacing, wordSpacing, opacityJitter, random);
			y += lineHeight;
		}
		return {
			lines,
			lineYs,
			padding,
			lineHeight,
			baseLineHeight
		};
	}
	// src/AIRRI/canvas/perturbations/noise.ts
	function drawNoise(ctx, w, h, amount, color = "#000000", random = Math.random) {
		ctx.save();
		ctx.globalAlpha = amount;
		ctx.fillStyle = color;
		const dots = Math.floor(w * h / 625 * amount);
		for (let i = 0; i < dots; i++) {
			const x = random() * w;
			const y = random() * h;
			const r = .8 + random() * 1.6;
			ctx.beginPath();
			ctx.arc(x, y, r, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.restore();
	}
	// src/AIRRI/canvas/seededRng.ts
	/** Mulberry32 PRNG — same seed yields the same sequence of values in [0, 1). */
	function createSeededRng(seed) {
		let state = normalizeSeed(seed);
		return () => {
			state = state + 1831565813 >>> 0;
			let t = state;
			t = Math.imul(t ^ t >>> 15, t | 1);
			t ^= t + Math.imul(t ^ t >>> 7, t | 61);
			return ((t ^ t >>> 14) >>> 0) / 4294967296;
		};
	}
	function normalizeSeed(seed) {
		return Math.trunc(seed) >>> 0 || 0;
	}
	/** Derive an independent sub-stream from a base seed and a label. */
	function deriveSeed(base, salt) {
		let h = normalizeSeed(base);
		for (let i = 0; i < salt.length; i++) h = Math.imul(31, h) + salt.charCodeAt(i) | 0;
		return h >>> 0;
	}
	// src/AIRRI/canvas/perturbations/stripes.ts
	function drawStripes(ctx, w, h, amount, stripeWidth = 8, gapWidth = 8, color = "rgba(255,255,255,0.12)", stripeAngle = 45) {
		const distanceBetweenStripes = stripeWidth + gapWidth;
		if (distanceBetweenStripes <= 0) return;
		const tile = document.createElement("canvas");
		tile.width = distanceBetweenStripes;
		tile.height = distanceBetweenStripes;
		const t = tile.getContext("2d");
		if (!t) return;
		t.fillStyle = color;
		t.fillRect(0, 0, stripeWidth, distanceBetweenStripes);
		const pattern = ctx.createPattern(tile, "repeat");
		if (!pattern) return;
		ctx.save();
		ctx.globalAlpha = amount;
		const cx = w / 2;
		const cy = h / 2;
		ctx.translate(cx, cy);
		ctx.rotate(stripeAngle * Math.PI / 180);
		ctx.translate(-cx, -cy);
		ctx.fillStyle = pattern;
		const diag = Math.hypot(w, h);
		ctx.fillRect(-diag, -diag, w + diag * 2, h + diag * 2);
		ctx.restore();
	}
	function drawBetweenLineStripes(ctx, w, lineYs, baseLineHeight, lineSpacing, amount, color = "rgba(0,0,0,1)") {
		if (lineYs.length < 2) return;
		ctx.save();
		ctx.globalAlpha = amount;
		ctx.fillStyle = color;
		for (let i = 0; i < lineYs.length - 1; i++) {
			const gapY = lineYs[i] + baseLineHeight - 3;
			const gapHeight = lineSpacing - 15;
			if (gapHeight > 0) ctx.fillRect(0, gapY, w, gapHeight);
		}
		ctx.restore();
	}
	// src/AIRRI/renderer.ts
	function renderAIRRI(canvas, text, config) {
		const { noise, stripes, fontSize, lineSpacing, charSpacing, wordSpacing, perturbationColor, stripeAngle, stripeMode, opacityJitter, seed } = config;
		const height = measureTextHeight(canvas, text, fontSize, lineSpacing, wordSpacing, charSpacing);
		canvas.style.height = `${height}px`;
		const layout = drawText(canvas, text, fontSize, lineSpacing, wordSpacing, charSpacing, opacityJitter, createSeededRng(deriveSeed(seed, "opacityJitter")));
		if (!layout) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;
		const rect = canvas.getBoundingClientRect();
		if (noise > 0) {
			const noiseRandom = createSeededRng(deriveSeed(seed, "noise"));
			drawNoise(ctx, rect.width, rect.height, noise, perturbationColor, noiseRandom);
		}
		if (stripes > 0) {
			if (stripeMode === "global") drawStripes(ctx, rect.width, rect.height, stripes, 8, 8, perturbationColor, stripeAngle);
			else drawBetweenLineStripes(ctx, rect.width, layout.lineYs, fontSize, layout.lineHeight, stripes, perturbationColor);
		}
	}
	// src/AIRRI/config.ts
	var defaultConfig = {
		noise: 0,
		stripes: .2,
		fontSize: 16,
		lineSpacing: 0,
		charSpacing: 3,
		wordSpacing: 15,
		perturbationColor: "#000000",
		stripeAngle: 25,
		stripeMode: "global",
		opacityJitter: .6,
		seed: 0
	};
	// src/AIRRI/configurations.ts
	var configurations = [
		{
			id: "readability",
			name: "Readability-focused",
			description: "Lighter perturbations for easier reading.",
			config: {
				...defaultConfig,
				stripes: .08,
				opacityJitter: .2,
				charSpacing: 1,
				wordSpacing: 6
			},
			metrics: {
				cerIncrease: null,
				werIncrease: null,
				ler: null
			}
		},
		{
			id: "balanced",
			name: "Balanced",
			description: "Configuration evaluated in the AIRRI paper.",
			config: {
				...defaultConfig,
				fontSize: 16,
				charSpacing: 3,
				wordSpacing: 15,
				lineSpacing: 0,
				stripes: .2,
				stripeAngle: 25,
				opacityJitter: .6,
				noise: 0
			},
			metrics: {
				cerIncrease: 54.71,
				werIncrease: 53.27,
				ler: null,
				ocrModels: {
					easyOCR: {
						cleanCER: 6.94,
						protectedCER: 55.95,
						cleanWER: 24.86,
						protectedWER: 96.67
					},
					tesseract: {
						cleanCER: 2.26,
						protectedCER: 100,
						cleanWER: 10.65,
						protectedWER: 100
					},
					gotOCR2: {
						cleanCER: 30.7,
						protectedCER: 48.09,
						cleanWER: 63.26,
						protectedWER: 61.9
					}
				}
			}
		},
		{
			id: "resistance",
			name: "Resistance-focused",
			description: "Stronger perturbations to challenge OCR.",
			config: {
				...defaultConfig,
				stripes: .35,
				opacityJitter: .75,
				charSpacing: 3,
				wordSpacing: 15
			},
			metrics: {
				cerIncrease: null,
				werIncrease: null,
				ler: null
			}
		}
	];
	// src/AIRRI/recommendations.ts
	function getRecommendations() {
		return configurations.slice(0, 3);
	}
	// src/ui/selector.ts
	function formatMetric(value) {
		return value === null ? "Pending" : `${value.toFixed(1)}%`;
	}
	function createSelectorPanel(shadow, selectedText, onClose) {
		const recommendations = getRecommendations();
		let selected = recommendations[0];
		const panel = document.createElement("div");
		panel.className = "airri-panel";
		panel.innerHTML = `
    <div class="airri-header">
      <div>
        <h2>AIRRI Recommendations</h2>
        <p>Choose your preferred balance of readability and machine resistance.</p>
      </div>
      <button class="airri-close" type="button" aria-label="Close">✕</button>
    </div>

    <div class="airri-options"></div>

    <div class="airri-detail">
      <h3>Selected configuration</h3>
      <p class="airri-selected-name"></p>
      <canvas class="airri-full-canvas"></canvas>
      <button class="airri-download" type="button">
        Download PNG
      </button>
    </div>

    <p class="airri-note">
      Performance metrics are pending experimental evaluation.
      Configuration previews are illustrative candidates.
    </p>
  `;
		shadow.appendChild(panel);
		const options = panel.querySelector(".airri-options");
		const fullCanvas = panel.querySelector(".airri-full-canvas");
		const selectedName = panel.querySelector(".airri-selected-name");
		panel.querySelector(".airri-close").addEventListener("click", onClose);
		const cards = [];
		function selectCandidate(candidate) {
			selected = candidate;
			selectedName.textContent = candidate.name;
			cards.forEach((card) => {
				card.classList.toggle("airri-selected", card.dataset.id === candidate.id);
			});
			renderAIRRI(fullCanvas, selectedText, selected.config);
		}
		for (const candidate of recommendations) {
			const card = document.createElement("div");
			card.className = "airri-option";
			card.dataset.id = candidate.id;
			const title = document.createElement("h3");
			title.textContent = candidate.name;
			const description = document.createElement("p");
			description.textContent = candidate.description;
			const canvas = document.createElement("canvas");
			canvas.className = "airri-preview-canvas";
			const metrics = document.createElement("div");
			metrics.className = "airri-metrics";
			const ocr = document.createElement("div");
			ocr.innerHTML = "<span>Avg. CER increase</span>";
			const ocrValue = document.createElement("strong");
			ocrValue.textContent = candidate.metrics.cerIncrease === null ? "Pending" : `+${candidate.metrics.cerIncrease.toFixed(1)} pp`;
			ocr.appendChild(ocrValue);
			const ler = document.createElement("div");
			ler.innerHTML = "<span>LER</span>";
			const lerValue = document.createElement("strong");
			lerValue.textContent = formatMetric(candidate.metrics.ler);
			ler.appendChild(lerValue);
			metrics.append(ocr, ler);
			const choose = document.createElement("button");
			choose.className = "airri-choose";
			choose.textContent = "Select";
			choose.type = "button";
			card.append(title, description, canvas, metrics, choose);
			options.appendChild(card);
			cards.push(card);
			choose.addEventListener("click", () => selectCandidate(candidate));
			renderAIRRI(canvas, selectedText.slice(0, 160), candidate.config);
		}
		panel.querySelector(".airri-download").addEventListener("click", () => {
			const link = document.createElement("a");
			link.download = `airri-${selected.id}.png`;
			link.href = fullCanvas.toDataURL("image/png");
			link.click();
		});
		selectCandidate(selected);
		return panel;
	}
	// src/content.ts
	var selectedText = "";
	var selectedRange = null;
	var button = null;
	var panel = null;
	var host = document.createElement("div");
	host.id = "airri-extension-root";
	host.style.position = "fixed";
	host.style.zIndex = "2147483647";
	host.style.top = "0";
	host.style.left = "0";
	var shadow = host.attachShadow({ mode: "open" });
	document.documentElement.appendChild(host);
	var style = document.createElement("style");
	style.textContent = `
  * {
    box-sizing: border-box;
  }

  button {
    font-family: Arial, sans-serif;
    cursor: pointer;
  }

  .airri-button {
    position: fixed;
    padding: 8px 12px;
    border: 1px solid #444;
    border-radius: 6px;
    background: #242424;
    color: white;
    font: 14px Arial, sans-serif;
    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    transform: translate(-50%, -100%);
  }

  .airri-button:hover {
    background: #404040;
  }

  .airri-panel {
    position: fixed;
    top: 20px;
    right: 20px;
    width: min(850px, calc(100vw - 40px));
    max-height: calc(100vh - 40px);
    overflow-y: auto;
    padding: 22px;
    background: #fff;
    border: 1px solid #ddd;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.25);
    font: 14px Arial, sans-serif;
    color: #222;
  }

  .airri-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    margin-bottom: 22px;
  }

  .airri-header h2 {
    font-size: 20px;
    margin: 0 0 8px;
  }

  .airri-header p {
    margin: 0;
    color: #666;
    line-height: 1.5;
  }

  .airri-close {
    background: transparent;
    border: none;
    font-size: 20px;
    color: #555;
  }

  .airri-options {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .airri-option {
    min-width: 0;
    border: 2px solid #e5e5e5;
    border-radius: 10px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .airri-option.airri-selected {
    border-color: #242424;
    background: #fafafa;
  }

  .airri-option h3 {
    font-size: 14px;
    margin: 0;
  }

  .airri-option p {
    font-size: 12px;
    color: #666;
    line-height: 1.4;
    margin: 0;
    min-height: 34px;
  }

  .airri-preview-canvas {
    display: block;
    width: 100%;
    max-height: 150px;
    object-fit: contain;
    object-position: top;
    border: 1px solid #eee;
    background: white;
  }

  .airri-metrics {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: auto;
  }

  .airri-metrics div {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .airri-metrics span {
    font-size: 11px;
    color: #777;
  }

  .airri-metrics strong {
    font-size: 18px;
    font-weight: 700;
  }

  .airri-choose,
  .airri-download {
    padding: 10px 14px;
    border: none;
    border-radius: 6px;
    background: #242424;
    color: white;
    font-size: 13px;
    font-weight: 600;
  }

  .airri-choose:hover,
  .airri-download:hover {
    background: #444;
  }

  .airri-detail {
    margin-top: 24px;
    padding-top: 18px;
    border-top: 1px solid #eee;
  }

  .airri-detail h3 {
    font-size: 16px;
    margin: 0 0 6px;
  }

  .airri-selected-name {
    color: #666;
    margin: 0 0 12px;
  }

  .airri-full-canvas {
    display: block;
    width: 100%;
    border: 1px solid #eee;
    background: white;
    margin-bottom: 12px;
  }

  .airri-note {
    font-size: 11px;
    color: #777;
    margin: 16px 0 0;
    line-height: 1.5;
  }

  @media (max-width: 650px) {
    .airri-options {
      grid-template-columns: 1fr;
    }
  }
`;
	shadow.appendChild(style);
	function removeButton() {
		button?.remove();
		button = null;
		selectedRange = null;
	}
	function removePanel() {
		panel?.remove();
		panel = null;
	}
	function updateButtonPosition() {
		if (!button || !selectedRange) return;
		const rect = selectedRange.getBoundingClientRect();
		const x = Math.max(45, Math.min(rect.left + rect.width / 2, window.innerWidth - 45));
		const y = rect.top - 8;
		button.style.left = `${x}px`;
		button.style.top = `${y}px`;
		const visible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth && y >= 35;
		button.style.display = visible ? "block" : "none";
	}
	function openPanel() {
		removeButton();
		removePanel();
		panel = createSelectorPanel(shadow, selectedText, removePanel);
	}
	function showButton() {
		removeButton();
		button = document.createElement("button");
		button.className = "airri-button";
		button.textContent = "AIRRI";
		button.type = "button";
		button.addEventListener("click", openPanel);
		shadow.appendChild(button);
	}
	document.addEventListener("mouseup", (event) => {
		if (event.composedPath().includes(host)) return;
		const selection = window.getSelection();
		const text = selection?.toString().trim();
		if (!text || !selection || selection.rangeCount === 0) {
			removeButton();
			return;
		}
		selectedText = text;
		showButton();
		selectedRange = selection.getRangeAt(0).cloneRange();
		updateButtonPosition();
	});
	window.addEventListener("scroll", updateButtonPosition, true);
	window.addEventListener("resize", updateButtonPosition);
	console.log("AIRRI extension loaded!");
})();
