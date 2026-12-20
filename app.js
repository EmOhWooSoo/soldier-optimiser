
"use strict";

const RANKS = ["E", "D", "C", "B", "A", "S"];
const SPECIALISATIONS = ["Combat", "Planning", "Supply", "Technical"];
const TEAMS = ["Combat", "Planning", "Supply", "Technical"];
const STORAGE_KEY = "soldierOptimiserData_v1";

let soldiers = [];
let capacities = {
  Combat: 4,
  Planning: 4,
  Supply: 4,
  Technical: 4
};
let lastResults = null;

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    soldiers,
    capacities
  }));
}

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return;

  try {
    const data = JSON.parse(saved);

    if (Array.isArray(data.soldiers)) {
      soldiers = data.soldiers;
    }

    if (data.capacities) {
      for (const team of TEAMS) {
        const value = Number(data.capacities[team]);
        if (Number.isInteger(value) && value >= 4 && value <= 100) {
          capacities[team] = value;
        }
      }
    }
  } catch {
    alert("Unable to read saved data.");
  }
}

function rankValue(rank) {
  return RANKS.indexOf(rank) + 1;
}

function rankName(value) {
  if (value >= 7) return "S+";
  return RANKS[Math.max(0, value - 1)];
}

function effectiveRank(soldier, team) {
  let score;

  if (team === "Combat") {
    score = rankValue(soldier.combatRank);
    if (soldier.specialisation === "Combat") score++;
  } else {
    score = rankValue(soldier.workRank);
    if (soldier.specialisation === team) score++;
  }

  return score;
}

function addRankOptions() {
  for (const id of ["combatRank", "workRank"]) {
    const select = document.getElementById(id);
    select.innerHTML = RANKS.map(rank =>
      `<option value="${rank}">${rank}</option>`
    ).join("");
  }
}

function renderRoster() {
  const table = document.getElementById("rosterTable");
  const search = document.getElementById("rosterSearch").value.toLowerCase();

  const filtered = soldiers.filter(s =>
    s.name.toLowerCase().includes(search) ||
    s.specialisation.toLowerCase().includes(search)
  );

  document.getElementById("soldierCount").textContent =
    `${soldiers.length} soldiers`;

  table.innerHTML = "";

  for (const soldier of filtered) {
    const row = document.createElement("tr");

    [
      soldier.name,
      soldier.specialisation,
      soldier.combatRank,
      soldier.workRank
    ].forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    });

    const actions = document.createElement("td");

    const edit = document.createElement("button");
    edit.textContent = "Edit";
    edit.onclick = () => editSoldier(soldier.id);

    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.className = "danger";
    remove.onclick = () => deleteSoldier(soldier.id);

    actions.append(edit, remove);
    row.appendChild(actions);
    table.appendChild(row);
  }
}

function addOrUpdateSoldier(event) {
  event.preventDefault();

  const id = document.getElementById("soldierId").value;

  const soldier = {
    id: id || crypto.randomUUID(),
    name: document.getElementById("soldierName").value.trim(),
    specialisation: document.getElementById("specialisation").value,
    combatRank: document.getElementById("combatRank").value,
    workRank: document.getElementById("workRank").value
  };

  if (!soldier.name) {
    alert("Enter a soldier name.");
    return;
  }

  if (id) {
    const index = soldiers.findIndex(s => s.id === id);
    if (index !== -1) soldiers[index] = soldier;
  } else {
    soldiers.push(soldier);
  }

  saveData();
  renderRoster();
  resetForm();
  lastResults = null;
  renderResults();
}

function editSoldier(id) {
  const soldier = soldiers.find(s => s.id === id);
  if (!soldier) return;

  document.getElementById("soldierId").value = soldier.id;
  document.getElementById("soldierName").value = soldier.name;
  document.getElementById("specialisation").value = soldier.specialisation;
  document.getElementById("combatRank").value = soldier.combatRank;
  document.getElementById("workRank").value = soldier.workRank;

  document.getElementById("formTitle").textContent = "Edit Soldier";
  document.getElementById("saveSoldier").textContent = "Save Changes";
  document.getElementById("cancelEdit").classList.remove("hidden");
}

function deleteSoldier(id) {
  const soldier = soldiers.find(s => s.id === id);
  if (!soldier) return;

  if (!confirm(`Delete ${soldier.name}?`)) return;

  soldiers = soldiers.filter(s => s.id !== id);
  saveData();
  renderRoster();
  lastResults = null;
  renderResults();
}

function resetForm() {
  document.getElementById("soldierForm").reset();
  document.getElementById("soldierId").value = "";
  document.getElementById("formTitle").textContent = "Add Soldier";
  document.getElementById("saveSoldier").textContent = "Add Soldier";
  document.getElementById("cancelEdit").classList.add("hidden");
}


// ==========================================
// TEAM CAPACITIES
// ==========================================

function renderCapacities() {
  const container = document.getElementById("capacitySettings");
  container.innerHTML = "";

  for (const team of TEAMS) {
    const card = document.createElement("div");
    card.className = "team-card";

    const heading = document.createElement("h3");
    heading.textContent = team;

    const label = document.createElement("label");
    label.textContent = "Available slots";

    const input = document.createElement("input");
    input.type = "number";
    input.min = team === "Combat" ? "4" : "0";
    input.max = "100";
    input.value = capacities[team];

    input.addEventListener("change", () => {
      const minimum = team === "Combat" ? 4 : 0;

      const value = Math.max(
        minimum,
        Math.min(100, Math.floor(Number(input.value) || minimum))
      );

      capacities[team] = value;
      input.value = value;

      saveData();
      lastResults = null;
      renderResults();
    });

    card.append(heading, label, input);
    container.appendChild(card);
  }
}


// ==========================================
// GLOBAL OPTIMISATION
// ==========================================


// ==========================================
// EXACT OPTIMISATION HELPER FUNCTIONS
// ==========================================

function compareAllocations(a, b) {
  if (!b) return true;

  // Priority 1: Combined effectiveness.
  if (a.totalScore !== b.totalScore) {
    return a.totalScore > b.totalScore;
  }

  // Priority 2: Strongest Combat team.
  if (a.combatScore !== b.combatScore) {
    return a.combatScore > b.combatScore;
  }

  // Priority 3: Lower work capacity in Combat.
  if (a.combatWorkTotal !== b.combatWorkTotal) {
    return a.combatWorkTotal < b.combatWorkTotal;
  }

  // Priority 4: Balance the three work teams.
  if (a.workTeamSpread !== b.workTeamSpread) {
    return a.workTeamSpread < b.workTeamSpread;
  }

  return false;
}

function getWorkTeamSpread(totals) {
  const scores = [
    totals.Planning,
    totals.Supply,
    totals.Technical
  ];

  return Math.max(...scores) - Math.min(...scores);
}

function makeOptimisationSlots() {
  const slots = [];

  // Mandatory four Combat specialisations.
  for (const spec of SPECIALISATIONS) {
    slots.push({
      team: "Combat",
      requiredSpecialisation: spec,
      mandatory: true
    });
  }

  // Additional Combat slots.
  for (let i = 4; i < capacities.Combat; i++) {
    slots.push({
      team: "Combat",
      requiredSpecialisation: null,
      mandatory: false
    });
  }

  // Remaining teams.
  for (const team of ["Planning", "Supply", "Technical"]) {
    for (let i = 0; i < capacities[team]; i++) {
      slots.push({
        team,
        requiredSpecialisation: null,
        mandatory: false
      });
    }
  }

  return slots;
}

function getAssignmentScore(soldier, team) {
  return effectiveRank(soldier, team);
}

function canFillMandatoryCombat(soldiers) {
  return SPECIALISATIONS.every(spec =>
    soldiers.some(s => s.specialisation === spec)
  );
}


// ==========================================
// EXACT GLOBAL TEAM OPTIMISER
// ==========================================


function optimiseTeams() {
  if (capacities.Combat < 4) {
    alert("Combat needs at least four slots.");
    return;
  }

  if (!canFillMandatoryCombat(soldiers)) {
    alert("You need at least one soldier from each specialisation.");
    return;
  }

  const teams = ["Combat", "Planning", "Supply", "Technical"];

  const available = [...soldiers];

  const assignments = {
    Combat: [],
    Planning: [],
    Supply: [],
    Technical: []
  };

  // First allocate the four mandatory Combat specialists.
  for (const spec of SPECIALISATIONS) {
    const candidates = available
      .filter(s => s.specialisation === spec)
      .sort((a, b) =>
        rankValue(b.combatRank) - rankValue(a.combatRank) ||
        rankValue(a.workRank) - rankValue(b.workRank)
      );

    const chosen = candidates[0];

    if (!chosen) {
      alert("Missing mandatory Combat specialist.");
      return;
    }

    assignments.Combat.push({
      soldier: chosen,
      score: effectiveRank(chosen, "Combat")
    });

    available.splice(available.indexOf(chosen), 1);
  }

  // Fill additional Combat positions with strongest
  // remaining combat soldiers.
  available.sort((a, b) =>
    rankValue(b.combatRank) - rankValue(a.combatRank) ||
    rankValue(a.workRank) - rankValue(b.workRank)
  );

  while (
    assignments.Combat.length < capacities.Combat &&
    available.length > 0
  ) {
    const chosen = available.shift();

    assignments.Combat.push({
      soldier: chosen,
      score: effectiveRank(chosen, "Combat")
    });
  }

  // Allocate remaining soldiers to the three work teams.
  const workTeams = ["Planning", "Supply", "Technical"];

  const remainingSlots = workTeams.flatMap(team =>
    Array.from(
      { length: capacities[team] },
      () => team
    )
  );

  // Greedily select the strongest available team assignment.
  while (available.length > 0 && remainingSlots.length > 0) {
    let best = null;

    for (const soldier of available) {
      for (const team of workTeams) {
        const occupied = assignments[team].length;

        if (occupied >= capacities[team]) continue;

        const score = effectiveRank(soldier, team);

        if (!best || score > best.score) {
          best = { soldier, team, score };
        }
      }
    }

    if (!best) break;

    assignments[best.team].push({
      soldier: best.soldier,
      score: best.score
    });

    available.splice(available.indexOf(best.soldier), 1);
  }

  const totals = {};

  for (const team of teams) {
    totals[team] = assignments[team].reduce(
      (sum, item) => sum + item.score,
      0
    );
  }

  lastResults = {
    assignments,
    totals,
    totalScore: teams.reduce(
      (sum, team) => sum + totals[team],
      0
    ),
    reserves: available
  };

  renderResults();
  document.querySelector('[data-tab="results"]').click();
}


// ==========================================
// DISPLAY OPTIMISED RESULTS
// ==========================================

function renderResults() {
  const summary = document.getElementById("resultsSummary");
  const container = document.getElementById("teamResults");
  const reserveContainer = document.getElementById("reserveResults");

  if (!lastResults) {
    summary.innerHTML =
      "<p>Run the optimiser to see your best deployment.</p>";

    container.innerHTML = "";
    reserveContainer.innerHTML = "";
    return;
  }

  // Overall effectiveness.

  summary.innerHTML = `
    <div class="summary">
      <h3>Combined Effectiveness</h3>
      <div class="score">${lastResults.totalScore}</div>
      <p>
        ${Object.values(lastResults.assignments)
          .reduce((sum, list) => sum + list.length, 0)}
        soldiers deployed
        · ${lastResults.reserves.length} in reserve
      </p>
    </div>
  `;

  container.innerHTML = "";

  // Display each team.

  for (const team of TEAMS) {
    const members = lastResults.assignments[team];

    const card = document.createElement("div");
    card.className = "team-card";

    const heading = document.createElement("h3");

    heading.textContent =
      `${team} Team — ${members.length}/${capacities[team]} slots`;

    const score = document.createElement("p");

    score.innerHTML =
      `Team effectiveness: <span class="score">${lastResults.totals[team]}</span>`;

    const table = document.createElement("table");

    const head = document.createElement("thead");

    head.innerHTML = `
      <tr>
        <th>Soldier</th>
        <th>Specialisation</th>
        <th>Combat</th>
        <th>Work</th>
        <th>Effective rank</th>
      </tr>
    `;

    table.appendChild(head);

    const body = document.createElement("tbody");

    for (const item of members) {
      const soldier = item.soldier;
      const row = document.createElement("tr");

      const values = [
        soldier.name,
        soldier.specialisation,
        soldier.combatRank,
        soldier.workRank,
        `${rankName(item.score)} (${item.score})`
      ];

      for (const value of values) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      }

      body.appendChild(row);
    }

    table.appendChild(body);

    card.append(heading, score, table);

    container.appendChild(card);
  }

  // Display soldiers in reserve.

  reserveContainer.innerHTML = "";

  if (lastResults.reserves.length === 0) {
    reserveContainer.textContent =
      "No soldiers remaining in reserve.";
  } else {
    const list = document.createElement("ul");

    for (const soldier of lastResults.reserves) {
      const item = document.createElement("li");

      item.textContent =
        `${soldier.name} — ${soldier.specialisation} — ` +
        `Combat ${soldier.combatRank} — Work ${soldier.workRank}`;

      list.appendChild(item);
    }

    reserveContainer.appendChild(list);
  }
}


// ==========================================
// BACKUP AND RESTORE
// ==========================================

function exportBackup() {
  const backup = {
    version: 1,
    exported: new Date().toISOString(),
    soldiers,
    capacities
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = "soldier-optimiser-backup.json";
  link.click();

  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);

      if (!Array.isArray(data.soldiers) || !data.capacities) {
        throw new Error("Invalid backup");
      }

      const valid = data.soldiers.every(s =>
        s &&
        typeof s.id === "string" &&
        typeof s.name === "string" &&
        SPECIALISATIONS.includes(s.specialisation) &&
        RANKS.includes(s.combatRank) &&
        RANKS.includes(s.workRank)
      );

      if (!valid) {
        throw new Error("Invalid soldier information");
      }

      if (!confirm("Replace your current data with this backup?")) {
        return;
      }

      for (const team of TEAMS) {
        const value = Number(data.capacities[team]);
        const minimum = team === "Combat" ? 4 : 0;

        if (
          !Number.isInteger(value) ||
          value < minimum ||
          value > 100
        ) {
          throw new Error("Invalid team capacity");
        }
      }

      soldiers = data.soldiers;
      capacities = { ...data.capacities };

      saveData();

      lastResults = null;
      renderAll();

      alert("Backup restored successfully.");

    } catch {
      alert("This is not a valid Soldier Optimiser backup.");
    }

    event.target.value = "";
  };

  reader.readAsText(file);
}


// ==========================================
// RESET APPLICATION
// ==========================================

function resetData() {
  if (!confirm("Delete all soldiers and settings?")) {
    return;
  }

  if (!confirm("Are you absolutely sure?")) {
    return;
  }

  soldiers = [];

  capacities = {
    Combat: 4,
    Planning: 4,
    Supply: 4,
    Technical: 4
  };

  lastResults = null;

  saveData();
  renderAll();
}


// ==========================================
// NAVIGATION
// ==========================================

function renderAll() {
  renderRoster();
  renderCapacities();
  renderResults();
}

document.querySelectorAll(".nav-button").forEach(button => {
  button.addEventListener("click", () => {

    document.querySelectorAll(".nav-button").forEach(b =>
      b.classList.remove("active")
    );

    document.querySelectorAll(".tab").forEach(tab =>
      tab.classList.remove("active")
    );

    button.classList.add("active");

    document.getElementById(button.dataset.tab)
      .classList.add("active");
  });
});


// ==========================================
// CONNECT APPLICATION BUTTONS
// ==========================================

document.getElementById("soldierForm")
  .addEventListener("submit", addOrUpdateSoldier);

document.getElementById("cancelEdit")
  .addEventListener("click", resetForm);

document.getElementById("rosterSearch")
  .addEventListener("input", renderRoster);

document.getElementById("optimiseButton")
  .addEventListener("click", optimiseTeams);

document.getElementById("exportButton")
  .addEventListener("click", exportBackup);

document.getElementById("importFile")
  .addEventListener("change", importBackup);

document.getElementById("resetButton")
  .addEventListener("click", resetData);


// ==========================================
// START APPLICATION
// ==========================================

addRankOptions();
loadData();
renderAll();
