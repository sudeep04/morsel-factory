"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Profile } from "@/lib/db/schema";
import { activityLabels, macroSplit, suggestedTargets } from "@/lib/nutrition";
import { upsertProfile } from "@/lib/actions/profile";
import { NumberField } from "@/components/ui/NumberField";
import { useToast } from "@/components/ui/Toast";
import type { ProfileInput } from "@/lib/schemas";

type Num = number | "";

const activityOrder = ["sedentary", "light", "moderate", "active", "very_active"] as const;

export function ProfileForm({
  profile,
  onboarding,
}: {
  profile: Profile | null;
  onboarding: boolean;
}) {
  const [heightCm, setHeightCm] = useState<Num>(profile?.heightCm ?? "");
  const [weightKg, setWeightKg] = useState<Num>(profile?.weightKg ?? "");
  const [age, setAge] = useState<Num>(profile?.age ?? "");
  const [sex, setSex] = useState<"male" | "female" | null>(profile?.sex ?? null);
  const [activity, setActivity] = useState<(typeof activityOrder)[number]>(
    profile?.activityLevel ?? "sedentary",
  );
  const [timezone, setTimezone] = useState(profile?.timezone ?? "Asia/Kolkata");
  const [calTarget, setCalTarget] = useState<Num>(profile?.calorieTarget ?? "");
  const [proteinTarget, setProteinTarget] = useState<Num>(profile?.proteinTargetG ?? "");
  const [carbsTarget, setCarbsTarget] = useState<Num>(profile?.carbsTargetG ?? "");
  const [fatTarget, setFatTarget] = useState<Num>(profile?.fatTargetG ?? "");

  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const router = useRouter();

  // First run: default the timezone to the device's zone
  useEffect(() => {
    if (!profile) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setTimezone(tz);
    }
  }, [profile]);

  const suggested = suggestedTargets({
    heightCm: heightCm === "" ? null : heightCm,
    weightKg: weightKg === "" ? null : weightKg,
    age: age === "" ? null : age,
    sex,
    activityLevel: activity,
  });

  const followingSuggestion = calTarget === "" && proteinTarget === "" && carbsTarget === "" && fatTarget === "";
  const effectiveCalories = calTarget !== "" ? calTarget : suggested?.calories ?? null;
  const derivedSplit = effectiveCalories ? macroSplit(effectiveCalories) : null;

  const save = () =>
    startTransition(async () => {
      const input: ProfileInput = {
        heightCm: heightCm === "" ? null : heightCm,
        weightKg: weightKg === "" ? null : weightKg,
        age: age === "" ? null : age,
        sex,
        activityLevel: activity,
        timezone,
        calorieTarget: calTarget === "" ? null : Math.round(calTarget),
        proteinTargetG: proteinTarget === "" ? null : Math.round(proteinTarget),
        carbsTargetG: carbsTarget === "" ? null : Math.round(carbsTarget),
        fatTargetG: fatTarget === "" ? null : Math.round(fatTarget),
      };
      try {
        await upsertProfile(input);
        show("Profile saved");
        if (onboarding) router.push("/");
      } catch {
        show("Couldn't save — check your values");
      }
    });

  return (
    <div className="flex flex-col gap-8">
      {/* Body */}
      <section>
        <h2 className="mb-3 px-1 text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Your body
        </h2>
        <div className="card space-y-4 p-5">
          <div className="grid grid-cols-3 gap-3">
            <NumberField label="Height" value={heightCm} onChange={setHeightCm} suffix="cm" />
            <NumberField label="Weight" value={weightKg} onChange={setWeightKg} suffix="kg" step={0.5} />
            <NumberField label="Age" value={age} onChange={setAge} suffix="yrs" />
          </div>
          <div>
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Biological sex</span>
            <div className="grid grid-cols-2 gap-2">
              {(["male", "female"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSex(s)}
                  className={`press rounded-xl border py-3 text-sm font-medium capitalize ${
                    sex === s
                      ? "border-cream bg-cream text-bg"
                      : "border-line bg-raised text-ink-dim"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Activity level</span>
            <div className="flex flex-wrap gap-2">
              {activityOrder.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setActivity(a)}
                  className={`press rounded-full border px-3.5 py-2 text-xs font-medium ${
                    activity === a
                      ? "border-apricot bg-apricot/15 text-apricot"
                      : "border-line bg-raised text-ink-dim"
                  }`}
                >
                  {activityLabels[a]}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs tracking-wide text-ink-dim">Timezone</span>
            <input
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-xl border border-line bg-raised px-3.5 py-3 outline-none focus:border-ink-faint"
            />
          </label>
        </div>
      </section>

      {/* Targets */}
      <section>
        <h2 className="mb-3 px-1 text-[11px] font-semibold tracking-[0.18em] text-ink-faint uppercase">
          Daily targets
        </h2>
        <div className="card p-5">
          {suggested ? (
            <div className="mb-5 rounded-2xl border border-apricot/25 bg-apricot/8 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-ink-dim">Suggested for you (TDEE)</p>
                  <p className="font-display tnum mt-1 text-3xl font-medium text-apricot">
                    {suggested.calories.toLocaleString()}
                    <span className="ml-1 text-sm font-normal text-ink-dim">kcal</span>
                  </p>
                  <p className="tnum mt-1 text-xs text-ink-dim">
                    <span className="text-protein">{suggested.proteinG}g P</span> ·{" "}
                    <span className="text-carbs">{suggested.carbsG}g C</span> ·{" "}
                    <span className="text-fat">{suggested.fatG}g F</span>
                  </p>
                </div>
                {followingSuggestion ? (
                  <span className="rounded-full bg-apricot/20 px-3 py-1.5 text-[11px] font-semibold text-apricot">
                    In use
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCalTarget("");
                      setProteinTarget("");
                      setCarbsTarget("");
                      setFatTarget("");
                    }}
                    className="press rounded-full border border-apricot/40 px-3.5 py-2 text-xs font-semibold text-apricot"
                  >
                    Use suggested
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="mb-5 rounded-2xl border border-line bg-raised p-4 text-sm text-ink-dim">
              Fill in your body details for a science-based suggestion
              (Mifflin-St Jeor) — or set targets manually below.
            </p>
          )}

          <p className="mb-3 text-xs text-ink-faint">
            Manual overrides — leave blank to follow the suggestion.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label={`Calories${derivedSplit && calTarget !== "" ? "" : " (suggested)"}`}
              value={calTarget}
              onChange={setCalTarget}
              suffix="kcal"
            />
            <NumberField
              label="Protein"
              value={proteinTarget}
              onChange={setProteinTarget}
              suffix="g"
              accent="var(--color-protein)"
            />
            <NumberField
              label="Carbs"
              value={carbsTarget}
              onChange={setCarbsTarget}
              suffix="g"
              accent="var(--color-carbs)"
            />
            <NumberField
              label="Fat"
              value={fatTarget}
              onChange={setFatTarget}
              suffix="g"
              accent="var(--color-fat)"
            />
          </div>
        </div>
      </section>

      <button
        onClick={save}
        disabled={pending}
        className="press w-full rounded-full bg-cream py-4 text-base font-semibold text-bg disabled:opacity-50"
      >
        {pending ? "Saving…" : onboarding ? "Save & start tracking" : "Save profile"}
      </button>
    </div>
  );
}
