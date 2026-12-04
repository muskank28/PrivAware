import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import {
  Link2,
  Globe,
  Gauge,
  FileSearch,
  BrainCircuit,
  ShieldCheck,
  Scale,
  FileCheck2,
} from "lucide-react";

type Track = "behavioral" | "policy" | "merge" | "entry";

interface PipelineNode {
  id: string;
  label: string;
  sublabel: string;
  description: string;
  track: Track;
  icon: LucideIcon;
  x: number;
  y: number;
}

interface PipelineEdge {
  id: string;
  from: string;
  to: string;
  color: string;
}

const VIEW_W = 1000;
const VIEW_H = 840;

const nodes: PipelineNode[] = [
  {
    id: "url",
    label: "URL Input",
    sublabel: "Entry point",
    description: "You enter the website URL you want to check. This kicks off both tracks of the scan at the same time.",
    track: "entry",
    icon: Link2,
    x: 500,
    y: 50,
  },
  {
    id: "browser",
    label: "Browser Automation Module",
    sublabel: "Playwright",
    description: "A controlled headless browser visits the site and records cookies, trackers, network requests, and permission prompts.",
    track: "behavioral",
    icon: Globe,
    x: 230,
    y: 190,
  },
  {
    id: "policyExtract",
    label: "Privacy Policy Extraction",
    sublabel: "Playwright",
    description: "The scanner locates the site's privacy policy page and pulls out clean text for analysis.",
    track: "policy",
    icon: FileSearch,
    x: 770,
    y: 190,
  },
  {
    id: "behavioralScore",
    label: "Behavioral Risk Score",
    sublabel: "Severity-weighted scoring",
    description: "Everything the browser observed is scored by severity (e.g. a fingerprinting script counts more than one functional cookie).",
    track: "behavioral",
    icon: Gauge,
    x: 230,
    y: 340,
  },
  {
    id: "aiClassify",
    label: "Privacy Policy Analysis Module",
    sublabel: "Qwen3-8B + QLoRA",
    description: "A fine-tuned model classifies each policy segment into standardized privacy practice categories from OPP-115.",
    track: "policy",
    icon: BrainCircuit,
    x: 770,
    y: 340,
  },
  {
    id: "policyScore",
    label: "Policy Risk Score",
    sublabel: "Flagged-condition scoring",
    description: "The classified policy is checked against known risk conditions — missing retention periods, no opt-out, vague language, and more.",
    track: "policy",
    icon: ShieldCheck,
    x: 770,
    y: 480,
  },
  {
    id: "riskEngine",
    label: "Risk Aggregation Engine",
    sublabel: "60% behavioral + 40% policy",
    description: "Both scores are combined using a transparent, explainable weighted formula — no black-box model deciding your final score.",
    track: "merge",
    icon: Scale,
    x: 500,
    y: 620,
  },
  {
    id: "report",
    label: "Your Privacy Report",
    sublabel: "Final dashboard output",
    description: "Everything is assembled into your dashboard — score, breakdown, evidence, and actionable recommendations.",
    track: "entry",
    icon: FileCheck2,
    x: 500,
    y: 760,
  },
];

const edges: PipelineEdge[] = [
  { id: "e1", from: "url", to: "browser", color: "#f37a0a" },
  { id: "e2", from: "url", to: "policyExtract", color: "#5b8def" },
  { id: "e3", from: "browser", to: "behavioralScore", color: "#f37a0a" },
  { id: "e4", from: "policyExtract", to: "aiClassify", color: "#5b8def" },
  { id: "e5", from: "aiClassify", to: "policyScore", color: "#5b8def" },
  { id: "e6", from: "behavioralScore", to: "riskEngine", color: "#f37a0a" },
  { id: "e7", from: "policyScore", to: "riskEngine", color: "#5b8def" },
  { id: "e8", from: "riskEngine", to: "report", color: "#8b5cf6" },
];

const trackColors: Record<Track, string> = {
  behavioral: "var(--track-behavioral)",
  policy: "var(--track-policy)",
  merge: "var(--track-merge)",
  entry: "var(--track-entry)",
};

function nodeById(id: string): PipelineNode {
  const node = nodes.find((n) => n.id === id);
  if (!node) throw new Error(`Unknown node id: ${id}`);
  return node;
}

// Draws a smooth curved line between two node centers
function buildPath(from: PipelineNode, to: PipelineNode) {
  const midY = (from.y + to.y) / 2;
  return `M ${from.x} ${from.y} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y}`;
}

function PipelineNodeCard({
  node,
  index,
  hovered,
  onHover,
}: {
  node: PipelineNode;
  index: number;
  hovered: boolean;
  onHover: (id: string | null) => void;
}) {
  const Icon = node.icon;
  const accent = trackColors[node.track];
  const showBelow = node.y < VIEW_H * 0.55;

  return (
    <motion.div
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      initial={{ opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: hovered ? -5 : 0 }}
      transition={{
        opacity: { duration: 0.4, delay: index * 0.05 },
        scale: { duration: 0.4, delay: index * 0.05 },
        y: { type: "spring", stiffness: 320, damping: 22 },
      }}
      className="absolute w-[180px] -translate-x-1/2 -translate-y-1/2 cursor-pointer sm:w-[205px]"
      style={{
        left: `${(node.x / VIEW_W) * 100}%`,
        top: `${(node.y / VIEW_H) * 100}%`,
        zIndex: hovered ? 30 : 1,
      }}
    >
      <div
        className="overflow-hidden rounded-[20px] p-[1px] transition-all duration-300"
        style={{
          background: hovered
            ? `linear-gradient(135deg, ${accent}80, #ffffff 58%)`
            : "var(--color-line)",
          boxShadow: hovered
            ? `0 18px 36px -22px ${accent}70, 0 7px 18px rgba(27,24,21,.08)`
            : "0 7px 18px rgba(35,30,26,.055)",
        }}
      >
        <div className="relative overflow-hidden rounded-[19px] bg-canvas-soft px-4 py-3">
          {hovered && (
            <span className="node-shine pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12" />
          )}
          <div className="relative flex items-center gap-2">
            <motion.span
              animate={{ scale: hovered ? 1.08 : 1 }}
              transition={{ duration: 0.2 }}
              className="flex h-7 w-7 flex-none items-center justify-center rounded-lg"
              style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }}
            >
              <Icon className="h-4 w-4" />
            </motion.span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold leading-tight text-ink sm:text-[13px]">
                {node.label}
              </span>
              <span className="plex-mono mt-0.5 block text-[10px] uppercase leading-snug tracking-[0.06em] text-ink-mute">
                {node.sublabel}
              </span>
            </span>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: showBelow ? 6 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: showBelow ? 6 : -6 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-none absolute left-1/2 z-40 w-[230px] -translate-x-1/2 rounded-xl border border-line/70 bg-canvas/70 px-3.5 py-2.5 text-[11.5px] leading-5 text-ink shadow-xl backdrop-blur-md ${
              showBelow ? "top-[calc(100%+10px)]" : "bottom-[calc(100%+10px)]"
            }`}
          >
            {node.description}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function PipelineEdgeLine({ edge }: { edge: PipelineEdge }) {
  const from = nodeById(edge.from);
  const to = nodeById(edge.to);
  const d = buildPath(from, to);
  const pathId = `path-${edge.id}`;

  return (
    <g>
      <path
        id={pathId}
        d={d}
        fill="none"
        stroke={edge.color}
        strokeOpacity={0.3}
        strokeWidth={1.6}
        strokeDasharray="4 5"
      />
      {[0, 0.5].map((offset) => (
        <circle key={offset} r={4.2} fill={edge.color}>
          <animateMotion dur="3.2s" begin={`${offset * 3.2}s`} repeatCount="indefinite">
            <mpath href={`#${pathId}`} />
          </animateMotion>
        </circle>
      ))}
    </g>
  );
}

function PipelineDiagram() {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className="relative mx-auto h-[660px] w-full max-w-[1000px] sm:h-[700px]">
      <span
        className="plex-mono absolute top-20 -translate-x-1/2 text-[10px] font-semibold uppercase tracking-[0.2em]"
        style={{ left: `${(230 / VIEW_W) * 100}%`, color: "var(--track-behavioral)" }}
      >
        Track 01 · Behavioral
      </span>
      <span
        className="plex-mono absolute top-20 -translate-x-1/2 text-[10px] font-semibold uppercase tracking-[0.2em]"
        style={{ left: `${(770 / VIEW_W) * 100}%`, color: "var(--track-policy)" }}
      >
        Track 02 · Policy
      </span>
      <svg
        className="absolute inset-0 h-full w-full overflow-visible"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Animated PrivAware pipeline diagram"
      >
        {edges.map((edge) => (
          <PipelineEdgeLine key={edge.id} edge={edge} />
        ))}
      </svg>
      {nodes.map((node, i) => (
        <PipelineNodeCard
          key={node.id}
          node={node}
          index={i}
          hovered={hoveredId === node.id}
          onHover={setHoveredId}
        />
      ))}
    </div>
  );
}

function StepCard({ node, index }: { node: PipelineNode; index: number }) {
  const accent = trackColors[node.track];
  return (
    <motion.article
      className="step-card-pipeline shadow-[0_10px_30px_-24px_rgba(29,39,82,0.4)] transition-shadow hover:shadow-[0_22px_44px_-28px_rgba(29,39,82,0.45)]"
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      whileHover={{ y: -4 }}
      transition={{
        opacity: { duration: 0.5, delay: (index % 4) * 0.07 },
        y: { type: "spring", stiffness: 300, damping: 24 },
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <motion.span
          whileHover={{ scale: 1.08 }}
          className="flex h-8 w-8 items-center justify-center rounded-lg"
          style={{ background: `color-mix(in srgb, ${accent} 12%, transparent)`, color: accent }}
        >
          <node.icon className="h-4 w-4" />
        </motion.span>
      </div>
      <h2 className="mt-6 text-lg font-semibold tracking-[-0.03em] text-ink">
        {node.label}
      </h2>
      <div className="plex-mono mt-3 inline-flex rounded-full border border-line bg-canvas-soft px-3 py-1.5 text-[11px] font-medium uppercase tracking-[-0.02em] text-ink">
        {node.sublabel}
      </div>
      <p className="mt-5 text-sm leading-6 text-ink-mute">{node.description}</p>
    </motion.article>
  );
}

export function HowItWorks() {
  return (
    <main className="min-h-screen bg-canvas px-5 py-10 text-ink sm:px-8 lg:px-10 lg:py-14">
      <section className="mx-auto max-w-[1240px]">
        <header className="max-w-3xl">
          <p className="plex-mono text-xs font-semibold uppercase tracking-[0.34em] text-ink-mute">
            UNDER THE HOOD
          </p>
          <h1 className="mt-5 text-5xl font-semibold tracking-[-0.07em] text-ink sm:text-6xl lg:text-7xl">
            How PrivAware works.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-ink-mute sm:text-lg sm:leading-8">
            Every scan runs two tracks in parallel — behavioral observation
            of what the site actually does, and AI-powered analysis of what
            its policy claims — then combines both into one explainable
            risk score.
          </p>
        </header>

        <div className="mt-10 overflow-x-auto rounded-[44px] border border-line bg-canvas-soft/35 px-2 py-8 sm:px-6 lg:mt-16 lg:px-8">
          <PipelineDiagram />
        </div>

        <section
          className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          aria-label="PrivAware pipeline step details"
        >
          {nodes
            .filter((n) => n.id !== "url")
            .map((node, i) => (
              <StepCard key={node.id} node={node} index={i} />
            ))}
        </section>
      </section>
    </main>
  );
}