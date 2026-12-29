import type { WarmUp } from "@/data/warm-ups";

function Cart({ x, label, moving }: { x: number; label: string; moving?: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect
        x="-77"
        y="96"
        width="154"
        height="63"
        rx="9"
        fill="var(--background)"
        stroke="currentColor"
        strokeWidth="3"
      />
      <rect
        x="-76"
        y="97"
        width="152"
        height="61"
        rx="8"
        fill="var(--ink)"
        opacity={moving ? 0.18 : 0.05}
      />
      <path d="M-82 151 H82" stroke="currentColor" strokeWidth="5" />
      {[-47, 47].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="166" r="15" fill="currentColor" />
          <circle cx={cx} cy="166" r="6" fill="var(--background)" />
        </g>
      ))}
      <text y="133">{label}</text>
    </g>
  );
}

function Carts() {
  return (
    <>
      <path d="M28 182H532" stroke="currentColor" strokeWidth="3" />
      <path
        d="M32 192H530"
        stroke="currentColor"
        strokeWidth="7"
        strokeDasharray="2 10"
        opacity=".3"
      />
      <Cart x={140} label="2 kg" moving />
      <Cart x={414} label="1 or 4 kg" />
      <text x="414" y="76">
        At rest
      </text>
      <g fill="var(--ink)">
        <text x="202" y="53">
          3 m/s
        </text>
        <path d="M136 68H267V60L291 71L267 82V74H136Z" />
      </g>
      <path d="M20 113h30m-18 17h18" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
    </>
  );
}

function Torque() {
  return (
    <>
      <path
        d="M310 155H528"
        stroke="currentColor"
        strokeDasharray="8 7"
        strokeWidth="2"
        opacity=".6"
      />
      <path d="M65 155H310" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
      <circle
        cx="65"
        cy="155"
        r="12"
        fill="var(--background)"
        stroke="currentColor"
        strokeWidth="5"
      />
      <text x="65" y="200">
        Pivot
      </text>
      <text x="190" y="200">
        2 m
      </text>
      <text x="63" y="52">
        10 N
      </text>
      <text x="63" y="81" fontSize="22">
        per pull
      </text>
      <g fill="var(--ink)">
        <path
          d="M244 117A76 76 0 0 1 376 117"
          fill="none"
          stroke="var(--ink)"
          strokeDasharray="4 6"
          strokeWidth="2"
        />
        {[30, 90, 150].map((angle) => (
          <path
            key={angle}
            transform={`translate(310 155) rotate(${-angle})`}
            d="M0 -3H110V-11L134 0L110 11V3H0Z"
          />
        ))}
        <text x="461" y="93">
          30°
        </text>
        <text x="357" y="44">
          90°
        </text>
        <text x="153" y="93">
          150°
        </text>
      </g>
    </>
  );
}

function Skater({ flip = false }: { flip?: boolean }) {
  return (
    <g transform={flip ? "translate(390 28) scale(-.86 .86)" : "translate(170 9)"}>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-2 102L17 126L42 150" strokeWidth="13" />
        <path d="M-2 101L-34 125L-12 153" strokeWidth="16" />
        <path d="M-14 152L-29 155M42 150L28 155" strokeWidth="10" />
        <path d="M-37 159Q-37 164-29 164H-5M20 159Q20 164 28 164H51" strokeWidth="3" />
        <path d="M-16 64L-46 86L-75 75M-8 64L26 75L56 60" strokeWidth="11" />
      </g>
      <path
        d="M-20 50Q-4 46 2 62L16 98L-15 110L-33 70Q-38 54-20 50"
        fill={flip ? "currentColor" : "var(--ink)"}
      />
      <circle cx="-27" cy="29" r="17" />
    </g>
  );
}

function Skaters() {
  return (
    <>
      <path d="M28 177H532" stroke="currentColor" strokeWidth="3" opacity=".5" />
      <Skater />
      <Skater flip />
      <g fill="var(--ink)">
        <path d="M105 56H40V48L18 59L40 70V62H105ZM520 48L542 59L520 70Z" />
        <path d="M455 59H520" stroke="var(--ink)" strokeWidth="6" strokeDasharray="10 6" />
        <text x="65" y="40">
          2 m/s
        </text>
        <text x="492" y="40">
          ?
        </text>
      </g>
      <text x="163" y="212">
        A · 60 kg
      </text>
      <text x="397" y="212">
        B · 30 kg
      </text>
    </>
  );
}

const diagrams = { "cart-collisions": Carts, "skater-momentum": Skaters, "torque-angle": Torque };

export function Diagram({ item }: { item: WarmUp }) {
  const Drawing = diagrams[item.slug];
  return (
    <svg
      viewBox="0 0 560 230"
      role="img"
      aria-label={item.diagram}
      fill="currentColor"
      fontSize="26"
      fontWeight="600"
      textAnchor="middle"
      className="block w-full [--ink:color-mix(in_oklab,var(--primary),var(--foreground)_24%)]"
    >
      <Drawing />
    </svg>
  );
}
