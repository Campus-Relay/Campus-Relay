"use client";

import { motion, useReducedMotion } from "motion/react";

export function Reveal({ children }: { children: React.ReactNode }) {
  const reduceMotion = useReducedMotion();
  return <motion.div initial={false} animate={reduceMotion ? undefined : { opacity: [0.96, 1] }} transition={{ duration: 0.35 }}>{children}</motion.div>;
}
