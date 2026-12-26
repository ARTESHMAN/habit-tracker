import { toISODate } from "../utils/date.js";
import { escapeHTML, uid } from "../utils/format.js";
import { icon, openModal, showToast } from "../utils/dom.js";
import {
  getLevelInfo,
  getDailyXpEarned,
  ACHIEVEMENT_CATALOG,
  ensureActiveQuests,
  applyBossDamage
} from "../engine/rpg.js";
import { playLevelUp } from "../services/audio.js";

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const levelInfo = getLevelInfo(state.rpg.xp);
  const todayXp = getDailyXpEarned(state.rpg, today);
  const dailyCap = state.settings.xpConfig?.dailyXpCap || 1200;
  const quests = ensureActiveQuests(state, today);
  const unlockedSet = new Set((state.rpg.achievements || []).map((a) => a.id));

  const openBossModal = () => {
    openModal({
      title: "Spawn New Boss Fight",
      bodyHTML: `
        <div class="stack">
          <div class="field"><label>Boss Name (major goal or exam) *</label><input type="text" id="mb-title" placeholder="e.g. Finals Dragon" /></div>
          <div class="field"><label>Description</label><textarea id="mb-desc" placeholder="What victory looks like..."></textarea></div>
          <div class="form-grid-3">
            <div class="field"><label>Max HP</label><input type="number" id="mb-hp" min="10" max="10000" value="100" /></div>
            <div class="field"><label>Reward XP</label><input type="number" id="mb-xp" min="50" max="5000" value="250" /></div>
            <div class="field"><label>Due Date</label><input type="date" id="mb-due" /></div>
          </div>
        </div>
      `,
      confirmText: "Create Boss",
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#mb-title").value.trim();
        if (!title) { showToast("Boss name required.", { type: "warning" }); return false; }
        const maxHp = Math.max(10, Number(dlg.querySelector("#mb-hp").value) || 100);
        store.update((s) => {
          s.rpg.bosses.push({
            id: uid("boss"),
            title,
            description: dlg.querySelector("#mb-desc").value,
            maxHp,
            currentHp: maxHp,
            rewardXp: Math.max(50, Number(dlg.querySelector("#mb-xp").value) || 250),
            dueDate: dlg.querySelector("#mb-due").value,
            status: "active"
          });
        });
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>RPG Progression</h1>
        <p>Level ${levelInfo.level} ${levelInfo.title} · Anti-abuse XP ledger guarantees fair rewards</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary btn-sm" id="rpg-new-boss">${icon("plus", 14)} New Boss Fight</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Character Level</span>${icon("trophy", 14)}</div>
        <div class="kpi-value">Lv. ${levelInfo.level}</div>
        <div class="kpi-sub">${levelInfo.title}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>XP Progress</span>${icon("sparkles", 14)}</div>
        <div class="kpi-value">${levelInfo.xp}</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${levelInfo.pct}%"></div></div>
        <div class="kpi-sub">${levelInfo.intoLevel} / ${levelInfo.needed} to Lv. ${levelInfo.level + 1}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Today's XP Cap</span>${icon("shield", 14)}</div>
        <div class="kpi-value">${todayXp}/${dailyCap}</div>
        <div class="kpi-sub">Duplicate events blocked</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Achievements</span>${icon("trophy", 14)}</div>
        <div class="kpi-value">${unlockedSet.size}/${ACHIEVEMENT_CATALOG.length}</div>
        <div class="kpi-sub">${state.rpg.bosses.filter((b) => b.status === "defeated").length} boss(es) defeated</div>
      </div>
    </div>

    <div class="grid grid-asymmetric">
      <div class="stack">
        <section class="card">
          <div class="card-title">${icon("target", 16)} Quests &amp; Challenges</div>
          <div class="stack" style="gap:10px">
            ${quests.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
              const ready = q.progress >= q.target && !q.claimed;
              return `
                <div class="list-row" style="flex-direction:column;align-items:stretch;gap:6px">
                  <div class="row-between">
                    <div>
                      <span class="badge badge-accent">${escapeHTML(q.type)}</span>
                      <strong class="text-sm" style="margin-inline-start:6px">${escapeHTML(q.title)}</strong>
                    </div>
                    ${ready
                      ? `<button type="button" class="btn btn-primary btn-sm" data-rpg-claim="${escapeHTML(q.id)}">Claim +${q.rewardXp} XP</button>`
                      : `<span class="text-xs text-muted">${Math.min(q.progress, q.target)}/${q.target} ${q.claimed ? "· Claimed" : `· +${q.rewardXp} XP`}</span>`}
                  </div>
                  <div class="progress-bar"><div class="progress-fill ${q.progress >= q.target ? "success" : ""}" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join("")}
          </div>
        </section>

        <section class="card">
          <div class="card-title">${icon("trophy", 16)} Achievements</div>
          <div class="ach-grid">
            ${ACHIEVEMENT_CATALOG.map((a) => {
              const unlocked = unlockedSet.has(a.id);
              return `
                <div class="ach-card ${unlocked ? "unlocked" : ""}">
                  <div class="ach-icon">${icon(a.icon || "trophy", 16)}</div>
                  <div>
                    <div class="fw-600 text-sm">${escapeHTML(a.title)}</div>
                    <div class="text-xs text-muted">${escapeHTML(a.desc)}</div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </section>
      </div>

      <div class="stack">
        <section class="card">
          <div class="card-title">${icon("shield", 16)} Boss Fights</div>
          ${state.rpg.bosses.length === 0 ? `<p class="text-sm text-muted">Turn a major exam, thesis, or launch into a Boss Fight and deal damage as you make progress.</p>` : `
            <div class="stack" style="gap:9px">
              ${state.rpg.bosses.map((b) => {
                const hpPct = Math.round((b.currentHp / Math.max(1, b.maxHp)) * 100);
                return `
                  <div class="boss-card ${b.status === "defeated" ? "defeated" : ""}">
                    <div class="row-between">
                      <strong>${escapeHTML(b.title)}</strong>
                      <span class="badge ${b.status === "defeated" ? "badge-success" : "badge-danger"}">${b.status === "defeated" ? "Defeated" : `${b.currentHp}/${b.maxHp} HP`}</span>
                    </div>
                    ${b.description ? `<p class="text-xs text-secondary">${escapeHTML(b.description)}</p>` : ""}
                    <div class="progress-bar"><div class="progress-fill ${b.status === "defeated" ? "success" : "danger"}" style="width:${hpPct}%"></div></div>
                    <div class="row-between">
                      <span class="text-xs text-muted">Reward: +${b.rewardXp} XP ${b.dueDate ? `· Due ${b.dueDate}` : ""}</span>
                      ${b.status !== "defeated" ? `<button type="button" class="btn btn-secondary btn-sm" data-boss-hit="${escapeHTML(b.id)}">Strike -20 HP</button>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </section>

        <section class="card">
          <div class="card-title">${icon("chart", 16)} Recent XP Ledger</div>
          ${state.rpg.ledger.length === 0 ? `<p class="text-sm text-muted">Complete tasks, habits, or focus blocks to see verified XP awards here.</p>` : `
            <div class="stack" style="gap:6px;max-height:300px;overflow-y:auto">
              ${state.rpg.ledger.slice(0, 25).map((e) => `
                <div class="row-between text-xs" style="padding:5px 8px;background:var(--bg-input);border-radius:6px;border:1px solid var(--border)">
                  <span class="truncate">${escapeHTML(e.reason)}</span>
                  <span class="badge badge-success">+${e.amount} XP</span>
                </div>
              `).join("")}
            </div>
          `}
        </section>
      </div>
    </div>
  `;

  container.querySelector("#rpg-new-boss")?.addEventListener("click", openBossModal);
  container.querySelectorAll("[data-rpg-claim]").forEach((btn) => {
    btn.addEventListener("click", () => actions.claimQuest(btn.dataset.rpgClaim));
  });
  container.querySelectorAll("[data-boss-hit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      let res = null;
      store.update((s) => {
        res = applyBossDamage(s, btn.dataset.bossHit, 20, "Manual strike");
      });
      if (res?.defeated) {
        playLevelUp(state.settings.soundEnabled);
        showToast(`Boss defeated! +${res.xp?.amount || 0} XP`, { type: "success" });
      }
    });
  });
}
