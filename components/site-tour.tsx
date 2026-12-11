"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Compass, GraduationCap, MessageCircle, Search, ThumbsUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const slides = [
  { label: "Explore", title: "Find answers from students", text: "Search for what’s on your mind or browse by topic and campus.", icon: Search },
  { label: "Ask", title: "Ask the people who’ve been there", text: "Start a discussion, see what helped other students, and share what you know.", icon: MessageCircle },
  { label: "Settle in", title: "Get to know your campus", text: "Explore university hubs and find official links for your move to Malaysia.", icon: GraduationCap },
];
const storageKey = "campusrelay-tour-v1";
let closedThisVisit = false;

function TourIllustration({ step }: { step: number }) {
  const Icon = slides[step].icon;
  const labels = [["Housing", "Campus life"], ["Helpful", "Accepted answer"], ["Universities", "Official resources"]][step];
  const Badge = [Compass, ThumbsUp, Check][step];
  return <div className={"tour-art tour-art-" + step} key={step} aria-hidden="true">
    <div className="tour-ring tour-ring-outer" /><div className="tour-ring tour-ring-inner" />
    <span className="tour-spark tour-spark-one">✦</span><span className="tour-spark tour-spark-two">✧</span>
    <div className="tour-art-card"><Icon size={40} strokeWidth={1.55} /></div>
    <span className="tour-float tour-float-left"><Badge size={15} />{labels[0]}</span>
    <span className="tour-float tour-float-right"><Check size={14} />{labels[1]}</span>
  </div>;
}

export function SiteTour({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const replayed = useRef(false);
  const last = step === slides.length - 1;
  const slide = slides[step];

  useEffect(() => {
    if (signedIn || !/^\/(?:$|board(?:\/|$)|q\/|universities(?:\/|$)|knowledge(?:\/|$)|resources(?:\/|$))/.test(pathname) || closedThisVisit) return;
    try { if (localStorage.getItem(storageKey)) return; } catch { /* Browsing storage may be blocked. */ }
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [pathname, signedIn]);

  function close() {
    closedThisVisit = true;
    try { localStorage.setItem(storageKey, "1"); } catch { /* Remember until reload if storage is blocked. */ }
    if (replayed.current) trigger.current?.focus();
    setStep(0);
  }

  return <>
    <button ref={trigger} type="button" className="tour-trigger" onClick={() => {
      replayed.current = true;
      setStep(0);
      if (!dialog.current?.open) dialog.current?.showModal();
    }}>Take a tour</button>
    <dialog ref={dialog} className="site-tour" aria-labelledby="tour-title" onClose={close}>
      <div className="tour-top"><span><Compass size={16} /> CampusRelay tour</span><button type="button" className="tour-close" aria-label="Skip tour" onClick={() => dialog.current?.close()}><X size={20} /></button></div>
      <TourIllustration step={step} />
      <div className="tour-content">
        <div aria-live="polite">
          <p className="tour-step-label">{slide.label} · {step + 1} of {slides.length}</p>
          <h2 id="tour-title">{slide.title}</h2>
          <p>{slide.text}</p>
        </div>
        <div className="tour-footer">
          <div className="tour-steps" aria-label="Tour steps">{slides.map(({ label }, index) =>
            <button type="button" key={label} onClick={() => setStep(index)} aria-label={label} aria-current={index === step ? "step" : undefined} />)}</div>
          <Button type="button" onClick={() => last ? dialog.current?.close() : setStep(step + 1)}>{last ? "Start exploring" : "Next"} <ArrowRight size={16} /></Button>
        </div>
      </div>
    </dialog>
  </>;
}
