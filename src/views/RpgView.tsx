import { useState } from "react";
import { Plus, Shield, Trophy } from "lucide-react";
import { toISODate } from "@/core/date";
import { ACHIEVEMENTS, computeActiveQuests, getDailyXpEarned, getLevelInfo } from "@/engine/rpg";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Badge, Button, Kicker, Modal, PageHeader, ProgressBar } from "@/components/ui/Primitives";

export function RpgView() {
  const data = useMomentumStore((s) => s.data);
  const claimQuest = useMomentumStore((s) => s.claimQuest);
  const addBoss = useMomentumStore((s) => s.addBoss);
  const hitBoss = useMomentumStore((s) => s.hitBoss);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [maxHp, setMaxHp] = useState(100);
  const [rewardXp, setRewardXp] = useState(250);

  const lv = getLevelInfo(data.rpg.xp);
  const todayXp = getDailyXpEarned(data, toISODate());
  const quests = computeActiveQuests(data);
  const unlocked = new Set(data.rpg.achievements.map((a) => a.id));

  return (
    <div>
      <PageHeader
        title="RPG Progression"
        subtitle={`Level ${lv.level} ${lv.title} · Idempotent anti-abuse XP ledger`}
        actions={<Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New Boss Battle</Button>}
      />

      <div className="surface mb-6 grid grid-cols-2 divide-y divide-[var(--border)] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          ["Level", `Lv. ${lv.level}`, lv.title],
          ["XP Progress", String(lv.xp), `${lv.intoLevel}/${lv.needed} to Lv.${lv.level + 1}`],
          ["Daily Cap", `${todayXp}/${data.settings.xpConfig.dailyXpCap}`, "Anti-abuse guard active"],
          ["Achievements", `${unlocked.size}/${ACHIEVEMENTS.length}`, `${data.rpg.bosses.filter((b) => b.status === "defeated").length} boss(es) defeated`],
        ].map(([k, v, sub]) => (
          <div key={k} className="p-4 md:p-5">
            <div className="kicker">{k}</div>
            <div className="font-mono mt-1.5 text-[24px] font-medium tracking-tight">{v}</div>
            <div className="mt-1 text-[11.5px] text-[var(--text-secondary)]">{sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.45fr_0.95fr]">
        <div className="flex flex-col gap-5">
          <section className="surface p-5">
            <Kicker>Quests & Challenges</Kicker>
            <div className="mt-3 flex flex-col gap-3.5">
              {quests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                const ready = q.progress >= q.target && !q.claimed;
                return (
                  <div key={q.id} className="flex flex-col gap-1.5 border-b border-[var(--border-subtle)] pb-3 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="flex items-center gap-2"><Badge tone="lime">{q.type}</Badge><span className="font-medium">{q.title}</span></div>
                      {ready ? <Button variant="primary" size="sm" onClick={() => claimQuest(q.id)}>Claim +{q.rewardXp}</Button> : <span className="font-mono text-[11px] text-[var(--text-muted)]">{Math.min(q.progress, q.target)}/{q.target}</span>}
                    </div>
                    <ProgressBar pct={pct} color={q.progress >= q.target ? "var(--success)" : "var(--accent)"} />
                  </div>
                );
              })}
            </div>
          </section>

          <section className="surface overflow-hidden">
            <div className="border-b border-[var(--border)] px-5 py-3.5"><Kicker>Achievements</Kicker></div>
            <div className="grid grid-cols-1 sm:grid-cols-2">
              {ACHIEVEMENTS.map((a) => {
                const on = unlocked.has(a.id);
                return (
                  <div key={a.id} className={`flex items-start gap-3 border-b border-e border-[var(--border-subtle)] p-4 ${on ? "bg-[var(--accent-soft)]" : "opacity-45"}`}>
                    <Trophy size={16} className={on ? "mt-0.5 text-[var(--accent)]" : "mt-0.5 text-[var(--text-muted)]"} />
                    <div>
                      <div className="text-[13px] font-semibold">{a.title}</div>
                      <div className="text-[11.5px] text-[var(--text-secondary)]">{a.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-5">
          <section className="surface p-5">
            <Kicker>Boss Battles</Kicker>
            <div className="mt-3 flex flex-col gap-3">
              {data.rpg.bosses.length === 0 ? (
                <p className="text-[12.5px] text-[var(--text-muted)]">Turn major exams, theses, or launches into Boss Battles.</p>
              ) : data.rpg.bosses.map((b) => (
                <div key={b.id} className={`border border-s-2 border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 ${b.status === "defeated" ? "border-s-[var(--accent)] opacity-60" : "border-s-[var(--danger)]"}`}>
                  <div className="mb-2 flex items-center justify-between">
                    <strong className="text-[13.5px]">{b.title}</strong>
                    <Badge tone={b.status === "defeated" ? "lime" : "danger"}>{b.status === "defeated" ? "Defeated" : `${b.currentHp}/${b.maxHp} HP`}</Badge>
                  </div>
                  <ProgressBar pct={Math.round((b.currentHp / Math.max(1, b.maxHp)) * 100)} color={b.status === "defeated" ? "var(--accent)" : "var(--danger)"} tall />
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)]">Reward +{b.rewardXp} XP</span>
                    {b.status !== "defeated" && <Button variant="secondary" size="sm" onClick={() => hitBoss(b.id, 20)}><Shield size={12} /> Strike -20</Button>}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="surface p-5">
            <Kicker>XP Ledger</Kicker>
            <div className="mt-3 flex max-h-[280px] flex-col gap-1.5 overflow-y-auto">
              {data.rpg.ledger.slice(0, 25).map((e) => (
                <div key={e.id} className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1.5 text-[12px]">
                  <span className="truncate">{e.reason}</span>
                  <span className="font-mono text-[11px] text-[var(--accent)]">+{e.amount}</span>
                </div>
              ))}
              {data.rpg.ledger.length === 0 && <p className="text-[12px] text-[var(--text-muted)]">Complete quests to see verified XP awards.</p>}
            </div>
          </section>
        </div>
      </div>

      <Modal open={open} title="New Boss Battle" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; addBoss({ title: title.trim(), description: "", maxHp, rewardXp, dueDate: "" }); setTitle(""); setOpen(false); }} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1"><span className="kicker">Name *</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Finals Week" required autoFocus /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Max HP</span><input type="number" min={10} value={maxHp} onChange={(e) => setMaxHp(Number(e.target.value))} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Reward XP</span><input type="number" min={50} value={rewardXp} onChange={(e) => setRewardXp(Number(e.target.value))} /></label>
          </div>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" type="submit">Spawn Boss</Button></div>
        </form>
      </Modal>
    </div>
  );
}
