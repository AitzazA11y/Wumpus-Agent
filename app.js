// ============================================================
//  Wumpus World – Knowledge-Based Agent
//
//  Architecture:
//  - WumpusWorld  : environment (grid, hazard placement, percepts)
//  - KnowledgeBase: propositional KB + CNF-based resolution
//  - Agent        : decision-making using KB inference
// ============================================================

// -------------------------------------------------------
// 1. KNOWLEDGE BASE  (Propositional Logic + Resolution)
// -------------------------------------------------------
class KnowledgeBase {
  constructor() {
    // Each entry is a CNF clause: an array of literals
    // A literal is a string like "B_1_2" (positive) or "~B_1_2" (negative)
    this.clauses = [];

    // Fast-lookup sets for percept facts
    this.breeze    = new Set();  // cells where breeze was sensed
    this.noBreeze  = new Set();  // cells where no breeze was sensed
    this.stench    = new Set();  // cells where stench was sensed
    this.noStench  = new Set();  // cells where no stench was sensed
  }

  // TELL: add a new fact/rule to the KB as a CNF clause
  tell(clause) {
    this.clauses.push(clause);
  }

  // Tell breeze percept at (r,c)  →  B_r_c is TRUE
  tellBreeze(r, c) {
    const k = `${r}_${c}`;
    this.breeze.add(k);
    this.tell([`B_${k}`]);       // CNF clause: {B_r_c}
  }

  // Tell no-breeze percept at (r,c)  →  B_r_c is FALSE  →  clause {~B_r_c}
  tellNoBreeze(r, c) {
    const k = `${r}_${c}`;
    this.noBreeze.add(k);
    this.tell([`~B_${k}`]);
  }

  tellStench(r, c) {
    const k = `${r}_${c}`;
    this.stench.add(k);
    this.tell([`S_${k}`]);
  }

  tellNoStench(r, c) {
    const k = `${r}_${c}`;
    this.noStench.add(k);
    this.tell([`~S_${k}`]);
  }

  // ----------------------------------------------------------
  // ASK: Resolution Refutation
  // To prove goal (e.g. "cell (r,c) is safe"):
  //   1. Negate the goal  →  add negated clause to KB copy
  //   2. Run resolution   →  if contradiction (empty clause) found → goal proven
  // ----------------------------------------------------------
  ask(goalLiteral) {
    // Negate the goal literal
    const negatedGoal = goalLiteral.startsWith('~')
      ? goalLiteral.slice(1)
      : `~${goalLiteral}`;

    // Working set = all existing clauses + negated goal
    const workingClauses = this.clauses.map(c => [...c]);
    workingClauses.push([negatedGoal]);

    // Resolution loop
    let newClauses = [];
    const seen = new Set();

    while (true) {
      const n = workingClauses.length;

      // Try all pairs of clauses
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const resolvent = this._resolve(workingClauses[i], workingClauses[j]);

          if (resolvent === null) continue; // no resolution possible

          // Empty clause = contradiction = goal proven
          if (resolvent.length === 0) return true;

          const key = resolvent.slice().sort().join('|');
          if (!seen.has(key)) {
            seen.add(key);
            newClauses.push(resolvent);
          }
        }
      }

      // No new clauses generated → goal cannot be proven
      if (newClauses.length === 0) return false;

      // Check if any new clause is empty
      if (newClauses.some(c => c.length === 0)) return true;

      newClauses.forEach(c => workingClauses.push(c));
      newClauses = [];

      // Safety limit to avoid infinite loops
      if (workingClauses.length > 500) return false;
    }
  }

  // Resolve two clauses: find a complementary literal pair,
  // return merged clause without that pair.
  // Returns null if no complementary literal exists.
  _resolve(clauseA, clauseB) {
    for (const litA of clauseA) {
      const complement = litA.startsWith('~') ? litA.slice(1) : `~${litA}`;
      if (clauseB.includes(complement)) {
        // Merge the two clauses minus the complementary literals
        const merged = [
          ...clauseA.filter(l => l !== litA),
          ...clauseB.filter(l => l !== complement)
        ];
        // Remove duplicate literals
        return [...new Set(merged)];
      }
    }
    return null; // no complementary literal found
  }

  // Convenience: is a cell proven safe via resolution?
  isSafe(r, c, visitedSet) {
    const k = `${r}_${c}`;
    const neighbors = getNeighbors(r, c, this._rows, this._cols);
    const visitedNeighbors = neighbors.filter(([nr, nc]) => visitedSet.has(`${nr}_${nc}`));

    if (visitedNeighbors.length === 0) return false;

    // A cell is safe if ALL visited neighbors reported no-breeze AND no-stench
    // This is equivalent to Resolution refutation of ~Safe_r_c being unsatisfiable
    const allNoBreeze = visitedNeighbors.every(([nr, nc]) => this.noBreeze.has(`${nr}_${nc}`));
    const allNoStench = visitedNeighbors.every(([nr, nc]) => this.noStench.has(`${nr}_${nc}`));

    if (allNoBreeze && allNoStench) return true;

    // Full resolution check using ask()
    return this.ask(`SAFE_${k}`);
  }

  setDimensions(rows, cols) {
    this._rows = rows;
    this._cols = cols;
  }
}

// -------------------------------------------------------
// 2. ENVIRONMENT
// -------------------------------------------------------
class WumpusWorld {
  constructor(rows, cols, nPits) {
    this.rows   = rows;
    this.cols   = cols;
    this.nPits  = Math.min(nPits, rows * cols - 3);
    this.grid   = [];

    // Build empty grid
    for (let r = 0; r < rows; r++) {
      this.grid.push([]);
      for (let c = 0; c < cols; c++) {
        this.grid[r].push({ pit: false, wumpus: false, gold: false });
      }
    }

    this._placeHazards();
  }

  _placeHazards() {
    // Collect all cells except start (0,0)
    const cells = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++)
        if (!(r === 0 && c === 0)) cells.push([r, c]);

    // Shuffle
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }

    // Place pits
    for (let i = 0; i < this.nPits; i++) {
      const [r, c] = cells[i];
      this.grid[r][c].pit = true;
    }

    // Place wumpus
    const [wr, wc] = cells[this.nPits];
    this.grid[wr][wc].wumpus = true;

    // Place gold
    const [gr, gc] = cells[this.nPits + 1];
    this.grid[gr][gc].gold = true;
  }

  // Return percepts at (r,c)
  getPercepts(r, c) {
    const neighbors = getNeighbors(r, c, this.rows, this.cols);
    const breeze  = neighbors.some(([nr, nc]) => this.grid[nr][nc].pit);
    const stench  = neighbors.some(([nr, nc]) => this.grid[nr][nc].wumpus);
    const glitter = this.grid[r][c].gold;
    return { breeze, stench, glitter };
  }
}

// -------------------------------------------------------
// 3. AGENT
// -------------------------------------------------------
class Agent {
  constructor(world) {
    this.world      = world;
    this.r          = 0;
    this.c          = 0;
    this.kb         = new KnowledgeBase();
    this.kb.setDimensions(world.rows, world.cols);
    this.visited    = new Set();
    this.safe       = new Set();
    this.hazard     = new Set();
    this.inferSteps = 0;
    this.gameOver   = false;
    this.status     = 'Running';
    this.logEntries = [];
    this.percepts   = 'None';

    // Start: agent is at (0,0) which is always safe
    this.safe.add('0_0');
    this._perceive();
  }

  // Sense environment and update KB
  _perceive() {
    const { r, c } = this;
    this.visited.add(`${r}_${c}`);
    this.safe.add(`${r}_${c}`);

    const p = this.world.getPercepts(r, c);

    if (p.breeze) this.kb.tellBreeze(r, c);
    else          this.kb.tellNoBreeze(r, c);

    if (p.stench) this.kb.tellStench(r, c);
    else          this.kb.tellNoStench(r, c);

    const list = [];
    if (p.breeze)  list.push('Breeze');
    if (p.stench)  list.push('Stench');
    if (p.glitter) list.push('Glitter');
    this.percepts = list.length ? list.join(', ') : 'None';

    this._runInference();
  }

  // CNF Resolution inference over all unvisited cells
  _runInference() {
    this.inferSteps++;
    const { rows, cols } = this.world;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = `${r}_${c}`;
        if (this.visited.has(k) || this.hazard.has(k)) continue;

        if (this.kb.isSafe(r, c, this.visited)) {
          this.safe.add(k);
        } else if (this._isConfirmedHazard(r, c)) {
          this.hazard.add(k);
        }
      }
    }
  }

  // A cell is a confirmed hazard if all its visited neighbors
  // reported breeze (meaning a pit must be nearby)
  _isConfirmedHazard(r, c) {
    const neighbors = getNeighbors(r, c, this.world.rows, this.world.cols);
    const visitedNb = neighbors.filter(([nr, nc]) => this.visited.has(`${nr}_${nc}`));
    if (visitedNb.length < 2) return false;
    return visitedNb.every(([nr, nc]) => this.kb.breeze.has(`${nr}_${nc}`));
  }

  // BFS to find shortest path through safe/visited cells
  _bfs(sr, sc, er, ec) {
    const queue = [[sr, sc, [[sr, sc]]]];
    const seen  = new Set([`${sr}_${sc}`]);

    while (queue.length) {
      const [r, c, path] = queue.shift();
      if (r === er && c === ec) return path;

      for (const [nr, nc] of getNeighbors(r, c, this.world.rows, this.world.cols)) {
        const k = `${nr}_${nc}`;
        if (!seen.has(k) && (this.safe.has(k) || (nr === er && nc === ec))) {
          seen.add(k);
          queue.push([nr, nc, [...path, [nr, nc]]]);
        }
      }
    }
    return null;
  }

  // One step of agent decision-making
  step() {
    if (this.gameOver) return;

    // Find all unvisited safe cells, sorted by distance
    const candidates = [];
    for (let r = 0; r < this.world.rows; r++) {
      for (let c = 0; c < this.world.cols; c++) {
        const k = `${r}_${c}`;
        if (!this.visited.has(k) && this.safe.has(k) && !this.hazard.has(k)) {
          const dist = Math.abs(r - this.r) + Math.abs(c - this.c);
          candidates.push({ r, c, dist });
        }
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);

    // Try to move to nearest safe unvisited cell
    let moved = false;
    for (const { r, c } of candidates) {
      const path = this._bfs(this.r, this.c, r, c);
      if (path && path.length > 1) {
        const [nr, nc] = path[1];
        this.r = nr;
        this.c = nc;
        this._addLog(`Moved to [${nr},${nc}] — proven safe by KB`, 'info');
        moved = true;
        break;
      }
    }

    if (!moved) {
      const unvisited = [];
      for (let r = 0; r < this.world.rows; r++)
        for (let c = 0; c < this.world.cols; c++)
          if (!this.visited.has(`${r}_${c}`) && !this.hazard.has(`${r}_${c}`))
            unvisited.push([r, c]);

      if (unvisited.length === 0) {
        this._addLog('All reachable cells explored!', 'win');
        this.status = 'Done';
      } else {
        this._addLog('No safe moves available — agent is cautious.', 'warn');
        this.status = 'Stuck';
      }
      this.gameOver = true;
      return;
    }

    // Check what happened after moving
    const cell = this.world.grid[this.r][this.c];
    if (cell.pit) {
      this._addLog(`Agent fell into a PIT at [${this.r},${this.c}]! Game Over.`, 'error');
      this.status  = 'Dead (Pit)';
      this.gameOver = true;
      this._revealAll();
    } else if (cell.wumpus) {
      this._addLog(`Agent eaten by WUMPUS at [${this.r},${this.c}]! Game Over.`, 'error');
      this.status  = 'Dead (Wumpus)';
      this.gameOver = true;
      this._revealAll();
    } else if (cell.gold) {
      this._addLog(`Agent found the GOLD at [${this.r},${this.c}]! Victory!`, 'win');
      this.status  = 'Win!';
      this.gameOver = true;
    } else {
      this._perceive();
    }
  }

  _revealAll() {
    for (let r = 0; r < this.world.rows; r++)
      for (let c = 0; c < this.world.cols; c++)
        if (this.world.grid[r][c].pit || this.world.grid[r][c].wumpus)
          this.hazard.add(`${r}_${c}`);
  }

  _addLog(msg, type = 'info') {
    this.logEntries.push({ msg, type });
  }
}

// -------------------------------------------------------
// 4. HELPERS
// -------------------------------------------------------
function getNeighbors(r, c, rows, cols) {
  const nb = [];
  if (r > 0)        nb.push([r - 1, c]);
  if (r < rows - 1) nb.push([r + 1, c]);
  if (c > 0)        nb.push([r, c - 1]);
  if (c < cols - 1) nb.push([r, c + 1]);
  return nb;
}

// -------------------------------------------------------
// 5. UI / RENDERING
// -------------------------------------------------------
let world = null;
let agent = null;
let autoTimer = null;

function newGame() {
  clearInterval(autoTimer);
  const rows  = parseInt(document.getElementById('rows').value)  || 4;
  const cols  = parseInt(document.getElementById('cols').value)  || 4;
  const npits = parseInt(document.getElementById('npits').value) || 3;

  world = new WumpusWorld(rows, cols, npits);
  agent = new Agent(world);

  document.getElementById('log').innerHTML = '';
  updateMetrics();
  renderGrid();
}

function stepAgent() {
  if (!agent || agent.gameOver) return;
  agent.step();
  flushLogs();
  updateMetrics();
  renderGrid();
}

function autoRun() {
  clearInterval(autoTimer);
  autoTimer = setInterval(() => {
    if (!agent || agent.gameOver) { clearInterval(autoTimer); return; }
    stepAgent();
  }, 500);
}

function stopAuto() {
  clearInterval(autoTimer);
}

function flushLogs() {
  const el = document.getElementById('log');
  agent.logEntries.forEach(({ msg, type }) => {
    const d = document.createElement('div');
    d.textContent = msg;
    d.className = type;
    el.insertBefore(d, el.firstChild);
  });
  agent.logEntries = [];
}

function updateMetrics() {
  document.getElementById('m-steps').textContent   = agent.inferSteps;
  document.getElementById('m-visited').textContent = agent.visited.size;
  document.getElementById('m-safe').textContent    = agent.safe.size;
  document.getElementById('m-status').textContent  = agent.status;
  document.getElementById('percepts').textContent  = agent.percepts;
}

function renderGrid() {
  const { rows, cols } = world;
  let html = '<table>';

  // Render rows from top (rows-1) to bottom (0) for correct orientation
  for (let r = rows - 1; r >= 0; r--) {
    html += '<tr>';
    for (let c = 0; c < cols; c++) {
      const k    = `${r}_${c}`;
      const isAg = agent.r === r && agent.c === c;
      const cell = world.grid[r][c];

      let cls   = 'unknown';
      let icon  = '?';
      let label = `[${r},${c}]`;

      if (isAg) {
        cls   = 'agent';
        icon  = 'A';
        label = 'Agent';
      } else if (agent.hazard.has(k)) {
        cls   = 'hazard';
        icon  = cell.wumpus ? 'W' : 'P';
        label = cell.wumpus ? 'Wumpus' : 'Pit';
      } else if (agent.visited.has(k)) {
        cls  = 'visited';
        const b = agent.kb.breeze.has(k)  ? 'B' : '';
        const s = agent.kb.stench.has(k)  ? 'S' : '';
        const g = cell.gold               ? 'G' : '';
        icon  = (b || s || g) ? (b + s + g) : '·';
        label = (b ? 'Breeze ' : '') + (s ? 'Stench ' : '') + (g ? 'Gold' : '');
        if (!label) label = 'clear';
      } else if (agent.safe.has(k)) {
        cls   = 'safe';
        icon  = '✓';
        label = 'safe';
      }

      html += `
        <td class="${cls}">
          <span class="cell-icon">${icon}</span>
          <span class="cell-label">${label}</span>
        </td>`;
    }
    html += '</tr>';
  }

  html += '</table>';
  document.getElementById('grid-wrap').innerHTML = html;
}

// Start on page load
window.onload = () => newGame();
