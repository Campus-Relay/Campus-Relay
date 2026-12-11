"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Compass, HandHeart, Sparkles } from "lucide-react";
import { saveProfile } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import type { University } from "@/lib/data";

const choices = [
  { id: "explorer", label: "Find answers", icon: Compass },
  { id: "guide", label: "Help others", icon: HandHeart },
  { id: "both", label: "A bit of both", icon: Sparkles },
];

export function ProfileSetup({ guide, next, universities, topics }: {
  guide: boolean; next: string; universities: University[]; topics: { slug: string; name: string }[];
}) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [mode, setMode] = useState(guide ? "guide" : "explorer");
  const firstStep = useRef<HTMLDivElement>(null);
  const nextHeading = useRef<HTMLHeadingElement>(null);

  function continueSetup() {
    const inputs = firstStep.current?.querySelectorAll<HTMLInputElement>("input[required]");
    if (!inputs || !Array.from(inputs).every((input) => input.reportValidity())) return;
    setStep(2);
    requestAnimationFrame(() => nextHeading.current?.focus());
  }

  return <div className={"profile-setup profile-step-" + step}>
    <p className="setup-progress" aria-live="polite"><span aria-hidden="true" />Step {step} of 2</p>
    <ActionForm action={saveProfile} submit="Finish setup" pendingLabel="Saving your profile…"
      className={step === 1 ? "setup-first-form" : undefined}>
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="mode" value={mode} />
      <div className="setup-fields" hidden={step !== 1} ref={firstStep}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
            event.preventDefault();
            continueSetup();
          }
        }}>
        <label className="field">Display name<input name="name" required value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={60} autoComplete="nickname" /></label>
        <label className="field">Username<input name="username" required value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} minLength={3} maxLength={24} pattern="[a-z0-9_]{3,24}" autoComplete="username" autoCapitalize="none" /><small>Letters, numbers, or underscores.</small></label>
        <Button type="button" onClick={continueSetup}>Continue <ArrowRight size={16} /></Button>
      </div>
      <div className="setup-fields" hidden={step !== 2}>
        <button type="button" className="button button-ghost button-sm setup-back" onClick={() => {
          setStep(1);
          requestAnimationFrame(() => firstStep.current?.querySelector("input")?.focus());
        }}><ArrowLeft size={15} /> Back</button>
        <h2 tabIndex={-1} ref={nextHeading}>What brings you here?</h2>
        <div className="setup-choices" role="group" aria-label="What brings you here?">{choices.map(({ id, label, icon: Icon }) =>
          <button key={id} type="button" className="setup-choice" aria-pressed={mode === id} onClick={() => setMode(id)}><Icon size={19} />{label}</button>
        )}</div>
        <label className="field">University (optional)<select name="university"><option value="">Undecided / Other</option>{universities.filter(({ id }) => id).map((entry) => <option key={entry.slug} value={entry.id!}>{entry.name}</option>)}</select></label>
        <details className="setup-options"><summary>Topics and notifications (optional)</summary>
          <fieldset><legend>Topics you follow</legend><div className="checkbox-grid">{topics.map(({ slug, name }) => <label className="checkbox" key={slug}><input type="checkbox" name="interests" value={slug} />{name}</label>)}</div></fieldset>
          {mode !== "explorer" && <fieldset><legend>Topics you can help with</legend><div className="checkbox-grid">{topics.map(({ slug, name }) => <label className="checkbox" key={slug}><input type="checkbox" name="expertise" value={slug} />{name}</label>)}</div></fieldset>}
          <label className="checkbox"><input type="checkbox" name="available" defaultChecked />I’m available to answer matched questions</label>
          <label className="checkbox"><input type="checkbox" name="notify" defaultChecked />Notify me when I match a question</label>
        </details>
      </div>
    </ActionForm>
  </div>;
}
