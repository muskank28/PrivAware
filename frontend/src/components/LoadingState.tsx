// import { useEffect, useState } from "react";
// import { Check, Loader2, Globe } from "lucide-react";

// interface LoadingStateProps {
//   url: string;
//   // onComplete: () => void;
// }

// const STEPS = [
//   "Scanning website behavior...",
//   "Extracting privacy policy...",
//   "Analyzing policy content...",
//   "Calculating risk score...",
//   "Generating recommendations...",
// ];

// const STEP_DURATION = 90000;

// // export function LoadingState({ url, onComplete }: LoadingStateProps) {
// export function LoadingState({ url }: LoadingStateProps) {

//   const [activeStep, setActiveStep] = useState(0);

//   useEffect(() => {
//     if (activeStep >= STEPS.length) return; // stop here, don't loop back
//     const t = setTimeout(() => setActiveStep((s) => s + 1), STEP_DURATION);
//     return () => clearTimeout(t);
//   }, [activeStep]);

//   const progress = Math.min(100, (activeStep / STEPS.length) * 100);

//   let displayUrl = url;
//   try {
//     displayUrl = new URL(url).hostname.replace(/^www\./, "");
//   } catch {/* noop */ }

//   return (
//     <section className="relative px-4 py-20">
//       <div className="dot-grid dot-grid-fade absolute inset-0 -z-0 opacity-60" />
//       <div className="relative z-10 mx-auto max-w-xl fade-in-up">
//         <div className="overflow-hidden rounded-2xl border border-line bg-canvas-soft shadow-[0_1px_2px_rgba(19,26,54,0.04),0_20px_40px_-20px_rgba(19,26,54,0.18)]">
//           {/* Progress bar at top */}
//           <div className="relative h-1 w-full bg-line-soft">
//             <div
//               className="bar-shine relative h-full bg-iris-600 transition-all duration-500 ease-out"
//               style={{ width: `${progress}%` }}
//             />
//           </div>

//           <div className="p-7 sm:p-9">
//             {/* Header */}
//             <div className="mb-7 flex items-center gap-3">
//               <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-canvas-soft">
//                 <Globe className="h-5 w-5" />
//               </div>
//               <div className="min-w-0">
//                 <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
//                   Scanning
//                 </p>
//                 <p className="truncate text-[15px] font-semibold text-ink">
//                   {displayUrl}
//                 </p>
//               </div>
//             </div>

//             {/* Steps */}
//             <ul className="space-y-1.5">
//               {STEPS.map((step, i) => {
//                 const done = i < activeStep;
//                 const active = i === activeStep;
//                 return (
//                   <li
//                     key={step}
//                     className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${active ? "bg-iris-50/60" : ""
//                       }`}
//                   >
//                     <span className="flex h-5 w-5 flex-none items-center justify-center">
//                       {done ? (
//                         <span className="flex h-5 w-5 items-center justify-center rounded-full bg-iris-600 text-canvas-soft">
//                           <Check className="h-3 w-3" strokeWidth={3.5} />
//                         </span>
//                       ) : active ? (
//                         <Loader2 className="h-[18px] w-[18px] animate-spin text-iris-600" />
//                       ) : (
//                         <span className="h-1.5 w-1.5 rounded-full bg-ink-mute/30" />
//                       )}
//                     </span>
//                     <span
//                       className={`font-medium ${done
//                         ? "text-ink-mute"
//                         : active
//                           ? "text-ink"
//                           : "text-ink-mute/60"
//                         }`}
//                     >
//                       {step}
//                     </span>
//                   </li>
//                 );
//               })}
//             </ul>
//             <p className="mt-5 text-center text-[12.5px] text-ink-mute">
//               This can take up to 90 seconds on the first scan.
//             </p>
//           </div>
//         </div>
//       </div>
//     </section>
//   );
// }


import { useEffect, useState } from "react";
import { Check, Loader2, Globe } from "lucide-react";

interface LoadingStateProps {
  url: string;
}

const STEPS = [
  "Scanning website behavior...",
  "Extracting privacy policy...",
  "Analyzing policy content...",
  "Calculating risk score...",
  "Generating recommendations...",
];

const TOTAL_LOADING_TIME = 60000; // 90 seconds, in milliseconds
const STEP_DURATION = TOTAL_LOADING_TIME / STEPS.length;

export function LoadingState({ url }: LoadingStateProps) {
  const [startTime] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setElapsed(Math.min(TOTAL_LOADING_TIME, Date.now() - startTime));
    }, 100);
    return () => clearInterval(t);
  }, [startTime]);

  const activeStep = Math.min(
    STEPS.length - 1,
    Math.floor(elapsed / STEP_DURATION)
  );

  const progress = Math.min(100, (elapsed / TOTAL_LOADING_TIME) * 100);
  const percentLabel = Math.round(progress);

  let displayUrl = url;
  try {
    displayUrl = new URL(url).hostname.replace(/^www\./, "");
  } catch {/* noop */}

  return (
    <section className="relative px-4 py-20">
      <div className="dot-grid dot-grid-fade absolute inset-0 -z-0 opacity-60" />
      <div className="relative z-10 mx-auto max-w-xl fade-in-up">
        <div className="overflow-hidden rounded-2xl border border-line bg-canvas-soft shadow-[0_1px_2px_rgba(19,26,54,0.04),0_20px_40px_-20px_rgba(19,26,54,0.18)]">
          {/* Progress bar at top */}
          <div className="relative h-1 w-full bg-line-soft">
            <div
              className="bar-shine relative h-full bg-iris-600 transition-[width] duration-200 ease-linear"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="p-7 sm:p-9">
            {/* Header */}
            <div className="mb-7 flex items-center gap-3">
              <div className="pulse-glow flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-canvas-soft">
                <Globe className="spin-slow h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
                  Scanning · {percentLabel}%
                </p>
                <p className="truncate text-[15px] font-semibold text-ink">
                  {displayUrl}
                </p>
              </div>
            </div>

            {/* Steps */}
            <ul className="space-y-1.5">
              {STEPS.map((step, i) => {
                const done = i < activeStep;
                const active = i === activeStep;
                return (
                  <li
                    key={step}
                    className={`fade-in flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                      active ? "bg-iris-50/60" : ""
                    }`}
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    <span className="relative flex h-5 w-5 flex-none items-center justify-center">
                      {done ? (
                        <span className="check-pop flex h-5 w-5 items-center justify-center rounded-full bg-iris-600 text-canvas-soft">
                          <Check className="h-3 w-3" strokeWidth={3.5} />
                        </span>
                      ) : active ? (
                        <>
                          <span className="absolute inline-flex h-5 w-5 animate-ping rounded-full bg-iris-400 opacity-40" />
                          <Loader2 className="relative h-[18px] w-[18px] animate-spin text-iris-600" />
                        </>
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-ink-mute/30" />
                      )}
                    </span>
                    <span
                      className={`font-medium ${
                        done
                          ? "text-ink-mute"
                          : active
                          ? "text-ink"
                          : "text-ink-mute/60"
                      }`}
                    >
                      {step}
                      {active && (
                        <span className="ml-2 text-[11.5px] font-normal text-iris-600">
                          Running...
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>

            <p className="mt-5 text-center text-[12.5px] text-ink-mute">
              This can take up to 90 seconds on the first scan.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}