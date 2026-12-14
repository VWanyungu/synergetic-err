import { Smile } from "lucide-react";

const LIGHTS = [
  { cx: 12, cy: 9, fill: "#ef4444", begin: "0s" },
  { cx: 9, cy: 14, fill: "#facc15", begin: "0.5s" },
  { cx: 15, cy: 15, fill: "#38bdf8", begin: "1s" },
  { cx: 7, cy: 19.5, fill: "#ef4444", begin: "1.5s" },
  { cx: 17, cy: 19.5, fill: "#facc15", begin: "0.25s" },
];

const isDecember = () => new Date().getMonth() === 11;

// December: a hairline tree with twinkling lights (SMIL); every other month: the smile.
export function GreetingIcon() {
  if (!isDecember()) return <Smile className="size-8 shrink-0" strokeWidth={1.5} aria-hidden />;
  return (
    <svg viewBox="0 0 24 24" className="size-8 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3 8.5 9H10l-3.5 5H8l-4 6h16l-4-6h1.5L14 9h1.5z" />
      <path d="M12 20v2" />
      <path d="m12 1.2.5 1 1.1.2-.8.8.2 1.1-1-.5-1 .5.2-1.1-.8-.8 1.1-.2z" fill="#facc15" stroke="none">
        <animateTransform attributeName="transform" type="rotate" values="0 12 3;12 12 3;0 12 3" dur="3s" repeatCount="indefinite" />
      </path>
      {LIGHTS.map((l) => (
        <circle key={`${l.cx}-${l.cy}`} cx={l.cx} cy={l.cy} r="1" fill={l.fill} stroke="none">
          <animate attributeName="opacity" values="1;0.2;1" dur="2s" begin={l.begin} repeatCount="indefinite" />
        </circle>
      ))}
    </svg>
  );
}

// December only: Santa waves from the bottom-left corner of every page, out of the way of clicks.
export function SantaCorner() {
  if (!isDecember()) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/santa.gif" alt="" width={112} height={112} className="pointer-events-none fixed bottom-0 left-0 z-10 hidden size-28 rounded-tr-2xl bg-white object-cover md:block" />;
}
