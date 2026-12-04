import { motion } from "framer-motion";
import { BrainCircuit, Eye, FileCheck2, Scale } from "lucide-react";

const METHOD = [
  {
    n: "01",
    title: "Behavioral observation",
    icon: Eye,
    color: "#f37a0a",
    body: "A controlled Playwright browser loads the target site and records everything it can observe: cookies, third-party requests, tracker domains, fingerprinting probes, and permission prompts. What a site does — not what it says — is the ground truth.",
  },
  {
    n: "02",
    title: "Policy intelligence",
    icon: BrainCircuit,
    color: "#5b8def",
    body: "The privacy policy is extracted and split into segments, then classified by a Qwen3-8B model fine-tuned with QLoRA against the OPP-115 taxonomy — the standard dataset for privacy-practice categories. Flagged conditions include missing retention periods, absent opt-outs, and vague sharing language.",
  },
  {
    n: "03",
    title: "Explainable aggregation",
    icon: Scale,
    color: "#8b5cf6",
    body: "The final score is a transparent weighted blend — 60% behavioral, 40% policy. No hidden model decides your result; every point traces back to a concrete observation or a flagged policy clause.",
  },
  {
    n: "04",
    title: "Actionable reporting",
    icon: FileCheck2,
    color: "emerald",
    body: "The report pairs the score with the evidence behind it, so a non-technical reader leaves knowing exactly what's happening and what to check first.",
  },
];

const STACK = [
  "Playwright",
  "FastAPI",
  "TypeScript",
  "React",
  "Qwen3-8B",
  "QLoRA",
  "OPP-115",
  "Tailwind CSS",
];

export function AboutPage() {
  return (
    <section className="mx-auto max-w-[1180px] px-5 pb-24 pt-16 sm:px-8 sm:pt-24">
      <header className="max-w-[820px]">
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="plex-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-ink-mute"
        >
          The project
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="mt-5 text-[40px] font-bold leading-[1.02] tracking-[-0.05em] text-ink sm:text-[60px]"
        >
          Privacy you can{" "}
          <span className="font-serif italic text-iris-600">verify</span>,
          not just trust.
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="mt-7 max-w-[680px] text-base leading-7 text-ink-mute sm:text-lg sm:leading-8"
        >
          Most privacy tools tell you a site is "risky" without showing their
          work. PrivAware was built on the opposite premise: if a score
          can't be explained, it shouldn't be trusted.
        </motion.p>
      </header>

      <div className="mt-16 grid gap-12 lg:grid-cols-[0.7fr_1.3fr]">
        {/* sticky left rail */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="plex-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f37a0a]">
            Methodology
          </p>
          <h2 className="mt-4 text-2xl font-bold tracking-[-0.03em] text-ink">
            Two tracks, one honest score.
          </h2>
          <p className="mt-4 text-sm leading-7 text-ink-mute">
            Behavior and promises are measured independently, then
            reconciled. When they disagree, that disagreement is itself a
            signal.
          </p>
          <div className="mt-8">
            <p className="plex-mono text-[9px] uppercase tracking-[0.16em] text-ink-mute/70">
              Built with
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STACK.map((tech, i) => (
                <motion.span
                  key={tech}
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  className="plex-mono rounded-full border border-line bg-canvas-soft px-3 py-1 text-[10px] font-medium text-ink-mute"
                >
                  {tech}
                </motion.span>
              ))}
            </div>
          </div>
        </div>

        {/* numbered method blocks */}
        <div className="space-y-4">
          {METHOD.map((step, i) => {
            const Icon = step.icon;
            const isEmerald = step.color === "emerald";
            return (
              <motion.article
                key={step.n}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.55, delay: i * 0.05 }}
                className="group relative overflow-hidden rounded-[22px] border border-line bg-canvas-soft p-6 shadow-[0_14px_36px_-30px_rgba(29,39,82,0.45)] transition-shadow hover:shadow-[0_24px_50px_-30px_rgba(29,39,82,0.5)] sm:p-7"
              >
                <span className="pointer-events-none absolute -right-3 -top-6 text-[96px] font-bold leading-none text-line-soft transition-colors group-hover:text-line">
                  {step.n}
                </span>
                <div className="relative flex items-start gap-4">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isEmerald ? "bg-emerald-50 text-emerald-700" : ""
                    }`}
                    style={
                      isEmerald
                        ? undefined
                        : { color: step.color, backgroundColor: `${step.color}12` }
                    }
                  >
                    <Icon size={18} strokeWidth={1.8} />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-[-0.02em] text-ink">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-7 text-ink-mute">
                      {step.body}
                    </p>
                  </div>
                </div>
              </motion.article>
            );
          })}

          {/* honest limitations */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.55 }}
            className="rounded-[22px] border border-amber-200 bg-amber-50 p-6 sm:p-7"
          >
            <p className="plex-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-800">
              Honest limitations
            </p>
            <p className="mt-3 text-sm leading-7 text-amber-900">
              Recommendation generation — the LLM-produced action steps — is
              still in development and will ship after mid-defense. Every
              score shown today reflects live Playwright behavioral scanning
              and Qwen3-8B policy classification, not simulated or cached
              data. PrivAware stores no user data once a scan completes.
            </p>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="plex-mono pt-2 text-[10px] uppercase tracking-[0.16em] text-ink-mute/70"
          >
            PrivAware · Final-year project · 2026
          </motion.p>
        </div>
      </div>
    </section>
  );
}