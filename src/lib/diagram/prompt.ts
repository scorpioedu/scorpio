// What a model needs to write a diagram. The reference is the same text on every call, so it can be
// prompt-cached. Keep it in step with the renderers in this folder.

export type DiagramKind =
  | "plot"
  | "fbd"
  | "scene"
  | "bars"
  | "motion"
  | "circuit"
  | "field"
  | "ray"
  | "wave"
  | "pv"
  | "levels"
  | "rigid";

/** Every kind, in the order the reference lists them. */
export const DIAGRAM_KINDS: readonly DiagramKind[] = [
  "plot",
  "fbd",
  "scene",
  "bars",
  "motion",
  "circuit",
  "field",
  "ray",
  "wave",
  "pv",
  "levels",
  "rigid",
];

const HEAD =
  String.raw`Diagrams: put one in a ` +
  "```dg" +
  String.raw` block. First line picks the kind. One command per line.
(…) below marks optional parts; write them without the parentheses.
Labels: F_N F_{net} v^2 \theta \vec{F} 30°; quote a label with spaces: "F_{B on A}". No other LaTeX. Directions: up down left right or degrees (0=right, CCW).`;

/** The reference text for each kind. Every character is sent on every call: keep these terse. */
const KIND_REFERENCE: Record<DiagramKind, string> = {
  plot: String.raw`plot x=t[s] y=v[m/s]        axes as name[unit]; optional xr=0,10 yr=-5,5 grid
seg 0,12 6,0 10,-8          straight segments; repeat an x for a jump: seg 0,0 0,5 2,5 2,0
fn 0.15*cos(8*t) 0..1.6     smooth curve over a range
pt 6,0 "A"  shade 0..6  hl 4 "label"  vl 2  note 3,8 "text"
xt 1:T 2:2T   yt 1:F_0      ticks with symbolic labels; xt none for a shape-only graph`,
  fbd: String.raw`fbd box "m" (tilt=30)       free-body diagram (or fbd dot)
f down F_g 1                direction, label, relative length; f 30 T ang=\theta marks the angle
                            tilt=30 is a slope rising to the right: normal 120, up-slope 30, down-slope 210.
                            Falling to the right: tilt=-30, normal 60, up-slope 150, down-slope -30.`,
  scene: String.raw`scene                       world units, y up; a block is 1 wide; keep scenes 3–8 wide
ground 0..5 (y=0)  wall 0 0..2  ceil 3 -1..1  surf x,y x,y (x,y..)
block A 2,0 (w= h=) "m"     bottom-centre at the point; or block A on=R t=.5
cart C 2,0 "m"              like block, wheels touch the surface
ball B 1,1 r=.3  pulley P 4,3 r=.3  incline R 0,0 30 5 (flip)  pend Q 0,3 1.5 20  loop L 5,1 1
rope p p  rod p p  spring p p  dash p p  hinge p  dot p "lbl"  text p "lbl"
f p dir len "lbl"  ang p a0 a1 "θ"  dim p p "L" (off=-14)
points: 2,3  A  A.t  A.r+0,.5   anchors: c t b l r (blocks also tl tr bl br; incline bot top corner; pend pivot bob; loop L 5,1 1 is a track circle, centre and radius)`,
  bars: String.raw`bars energy (unit=J) "title"  energy bar chart (or bars momentum); heights are relative units
initial K 0 U_g 4           label value pairs; values may be negative; ? draws an unknown bar
work W_f -1                 what enters or leaves the system (momentum: impulse J 2); omit if isolated
final K 3 U_g 0             initial + work must equal final`,
  motion: String.raw`motion dt=1 (v a num vertical axis)  dot diagram; v a add velocity/acceleration arrows, num numbers the dots
obj "car" x0=0 v0=2 a=1 n=5 n steps of dt at constant a; dot spacing and arrows are computed
seg a=-2 n=3                the object above carries on with a new a
obj "truck" v0=6 n=8        another object gets its own track, same scale`,
  circuit: String.raw`circuit                     say which nodes each element joins; the layout is automatic
battery a c 12V "ε" (r=1Ω)  kind, two nodes, value, label; a battery's first node is +
resistor a b 4Ω R_1 (i=I_1) i= draws a current arrow from first node to second (ir= reversed)
capacitor b c 10μF C  inductor b c 2mH L  bulb b c  switch b c open S  voltmeter b c  ammeter c d  wire d e
                            elements on the same two nodes are in parallel; sharing one node, in series. Close the loop: end on the battery's second node. An ammeter goes in series (its own node), a voltmeter across.
series a c resistor 4Ω R_1 switch closed S capacitor 10μF C     a chain from a to c
parallel b c resistor 6Ω R_2 resistor 3Ω R_3
ground c  node b "B"        (a bridge needs every node placed: at a 0,1 b 1,2 c 2,1)`,
  field: String.raw`field (xr=-4..4 yr=-3..3)   E and B pictures; field lines, equipotentials and forces are computed
charge 0,0 +2 "+2q"         point charge: x,y then signed relative size
plates 0,1 0,-1 w=4         centres of the + plate and the − plate
uniform E right  uniform B in (x=0..3 y=0..2)   a direction, or in/out of the page (crosses/dots)
wire 0,0 out "I"            long straight wire seen end-on, current out or in
ampere circle 0,0 1 "C"     Amperian loop; ampere rect like gauss rect
equi  gauss circle 0,0 1.5 "S"  gauss rect -1,-1 1,1 "S"  pt 1,1 "P"
test 1,1 + "q" (v=right)    test charge with its force arrow; v= for the magnetic force`,
  ray: String.raw`ray lens f=10 (unit=cm)     thin lens, f<0 diverging; or ray mirror f=10 (f<0 convex), ray mirror plane
obj 30 h=4                  object distance and height; the rays and the image are computed
                            on the first line: setup draws neither (for a question), num prints the given numbers
ray refract n1=1 n2=1.5 in=40 (reflect up m1="air" m2="glass")   Snell's law at a flat boundary, angle from the normal; up = light starts below`,
  wave: String.raw`wave string n=3             standing wave, both ends fixed; wave string free n=3 has one free end
wave pipe n=2               open at both ends; wave pipe closed n=3 has one closed end (free / closed: odd n only)
wave travel lambda=2 A=0.5 unit=m (v=right num)   a sinusoid with λ and A marked
wave pulses                 superposition at one instant; the sum is computed. Then one line per pulse:
pulse 3 h=1 w=2 (rect v=right)   centre, height (negative = trough), width
wave double (orders=2 da=4) two-slit intensity pattern (da = slit separation ÷ width); wave single for one slit`,
  pv: String.raw`pv (num P=kPa V=L)          pressure–volume diagram; num numbers the axes
state A V=1 P=4             a state; write state B V=4 and the process that reaches B computes its P
isothermal A B (shade)      also isobaric, isochoric, adiabatic A B gamma=1.4, line; shade = the work under it
shade cycle  isotherms 3    fill a closed cycle's net work; background isotherms`,
  levels: String.raw`levels (unit=eV schematic)  energy levels, to scale; schematic spaces them equally
level -13.6 "n=1"           energy, name
trans 3 2 (show=lambda)     arrow between levels, by name or counted from the bottom; down = emission. show=E, lambda or f prints the computed photon value`,
  rigid: String.raw`rigid rod L=4 (tilt=30 eq unit=m)   forces on an extended body, for torque; or rigid disc r=1
pivot 0  support 1 3        the axis (a position 0..L, or left center right); props under the rod
f 2 down F_g 2              position, direction, label, relative size. On a disc a position is a rim angle, and cw ccw are directions
dim 0 2 "L/2"               distance mark. eq: torques about the pivot must balance (forces too, with no pivot)`,
};

/**
 * Mechanics courses draw motion, energy and rotation; E&M courses draw circuits and fields, and
 * energy bar charts for energy accounting (a charge moving through a potential, a capacitor).
 * AP Physics 2 also covers optics, waves, thermodynamics and modern physics, so it alone gets
 * ray, wave, pv and levels (waves left AP Physics 1 in the 2024 course framework).
 */
const MECHANICS: DiagramKind[] = ["plot", "fbd", "scene", "bars", "motion", "rigid"];
const ELECTRICITY: DiagramKind[] = ["plot", "fbd", "scene", "bars", "circuit", "field"];
const COURSE_KINDS: Record<string, DiagramKind[]> = {
  "physics-1": MECHANICS,
  "physics-c-mech": MECHANICS,
  "physics-2": [...ELECTRICITY, "ray", "wave", "pv", "levels"],
  "physics-c-em": ELECTRICITY,
};

/** The kinds worth describing to a model working in `course` (an AP course id). All of them when the course is unknown. */
export function diagramKindsForCourse(course?: string): readonly DiagramKind[] {
  return (course !== undefined && COURSE_KINDS[course]) || DIAGRAM_KINDS;
}

/**
 * The language reference for a course's kinds, or for the kinds listed. The reference is sent on
 * every call, so a caller that knows the course should ask for that course's kinds only.
 */
export function diagramReference(course?: string | readonly DiagramKind[]): string {
  const kinds = Array.isArray(course)
    ? course
    : diagramKindsForCourse(course as string | undefined);
  return [
    HEAD,
    ...DIAGRAM_KINDS.filter((k) => kinds.includes(k)).map((k) => KIND_REFERENCE[k]),
  ].join("\n\n");
}

/**
 * Extra syntax rules for Claude only (AI_PROVIDER=claude). On the same six diagram prompts (8 Dec
 * 2026) Gemini 3.8 Flash wrote 18 diagrams and none failed the audit, while Claude Haiku 5.5 lost
 * about half of its diagrams to the mistakes listed here. Gemini's prompt is unchanged.
 */
export const CLAUDE_DIAGRAM_SYNTAX = String.raw`Syntax checks. A diagram with any error is thrown away, so follow these exactly:
- Write at most one dg block per reply.
- In a scene, a point is x,y with a comma and no space (2,3), or an object's anchor (A.t, Q.bob). Never two separate numbers and never a bare anchor name: write dim 0,0 0,2 "L" or dim Q.pivot Q.bob "L", not dim 0 2 "L" or dim pivot bob "L". (A rigid diagram is different: its positions are single numbers along the rod, as its reference shows.)
- The f command differs by kind. Check the kind on your first line, then use that kind's form:
  in an fbd:   f direction label length     e.g. f down F_g 1   and   f 120 F_N 1   (no point; label before length)
  in a scene:  f point direction length "label"   e.g. f A.b down 1 "F_g"   and   f B.r right 1 "v"   (length is a number; label last, in quotes)
  in a rigid:  f position direction label length   e.g. f 2 down F_g 2
- In a scene an arrow never starts at an object's centre. Start it at the edge anchor on the side it points to: A.b for down, A.t for up, A.r for right, A.l for left. Never f A down ... or f A.c down ...
- In a scene, ang is: ang point startAngle endAngle "label", with both angles as numbers in degrees: ang R.bot 0 30 "30°".
- plot options (xr= yr= grid) go on the plot line itself, never on a line of their own: plot x=t[s] y=v[m/s] xr=0,3 yr=-6,6 grid
- Use only the commands listed for the kind you chose, spelled as listed. Do not invent commands or placeholder lines.
- An fbd must have at least one f line. When you want to show a setup without its forces, draw a scene, not an fbd.`;

function providerSyntax(): string {
  return process.env.AI_PROVIDER === "claude" ? `\n\n${CLAUDE_DIAGRAM_SYNTAX}` : "";
}

/** The whole reference: every kind. */
export const DIAGRAM_REFERENCE = diagramReference();

/** Rules for Raise explaining a concept: a picture is welcome when it carries the idea. */
export const TUTOR_EXPLAIN_DIAGRAM_RULES = `Diagrams (optional):
   - When a picture carries the idea better than words (a motion graph, the forces on an object, a physical setup), include ONE diagram. Most replies need none; never add one for decoration.
   - Refer to the diagram in your explanation. Arrow lengths are claims: make them agree with the physics, or make them all 1.
   - Use only values you state in the text.`;

/** Rules for Raise coaching a problem: draw what is given, never the student's work or the answer. */
export const TUTOR_SOLVE_DIAGRAM_RULES = `Diagrams (optional):
   - You may include ONE diagram of what the problem states: its setup, or a graph it describes. Most replies need none.
   - Never draw the answer or a step the student should do. If the question is about forces, do not draw the free-body diagram: ask the student to describe theirs.
   - No numbers or ticks the problem does not give.`;

/**
 * Rules for the public Try AI page, where one prompt answers both concept questions and problems.
 * They follow the two sets above, so the demo draws the way Raise does in class.
 */
export const LANDING_DIAGRAM_RULES = `Diagrams (optional, physics questions only):
   - Include ONE diagram when a picture carries the idea better than words: a physical setup, the forces on an object, or a motion graph. Most replies need none; never draw one for questions about Scorpio itself.
   - For a problem to solve, draw only what the problem states. Never draw the answer or a step the visitor should do, and do not draw the free-body diagram for a forces problem: ask them to describe theirs.
   - For a concept question, refer to the diagram in your explanation. Arrow lengths are claims: make them agree with the physics, or make them all 1.
   - Use only values you state in the text or the problem gives.`;

/** The block appended to the Try AI prompt when diagrams are switched on (every kind unless a course is given). */
export function landingDiagramSection(course?: string): string {
  return `\n\n${LANDING_DIAGRAM_RULES}\n\n=== DIAGRAM LANGUAGE ===\n${diagramReference(course)}${providerSyntax()}\n========================`;
}

/** The block appended to a tutor prompt when diagrams are switched on (every kind unless a course is given). */
export function tutorDiagramSection(mode: "explain" | "solve", course?: string): string {
  return `\n${mode === "explain" ? TUTOR_EXPLAIN_DIAGRAM_RULES : TUTOR_SOLVE_DIAGRAM_RULES}\n\n=== DIAGRAM LANGUAGE ===\n${diagramReference(course)}${providerSyntax()}\n========================`;
}
