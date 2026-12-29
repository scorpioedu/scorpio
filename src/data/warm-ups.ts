// Public, fictional examples. Keep these independent of the assignable question bank.
export const library = "/teachers/resources";

export type WarmUp = {
  slug: "cart-collisions" | "torque-angle" | "skater-momentum";
  topic: string;
  subject: string;
  title: string;
  set: string;
  lesson: string;
  setup: string;
  diagram: string;
  vote: string;
  choices: [string, string, string];
  followUps: [string, string, string];
  correct: 0 | 1 | 2;
  reason: string;
  work: string;
  columns: string[];
  rows: string[][];
  solution: string[];
  simulation: string;
  exit: string;
  answer: string;
};

export const warmUps: WarmUp[] = [
  {
    slug: "cart-collisions",
    topic: "4.4",
    subject: "Collisions",
    title: "Can slower carts carry the same momentum?",
    set: "4D · Elastic and inelastic collisions",
    lesson: "/lessons/ap-physics-1/4-4-elastic-and-inelastic-collisions#guide-try-it",
    setup:
      "A 2 kg cart moving right at 3 m/s sticks to a stationary cart. External impulse is negligible. Only the target mass changes, from 1 kg to 4 kg.",
    diagram:
      "Before impact, the 2 kg cart travels right at 3 m/s toward a stationary 1 kg or 4 kg cart.",
    vote: "What happens to the final momentum of the two carts together?",
    choices: ["It decreases", "It stays the same", "It increases"],
    followUps: [
      "If the carts move more slowly, which mass belongs in p = mv after impact?",
      "If momentum stays the same, does kinetic energy have to? Compare ½mv² for the two pairs.",
      "How much momentum does the heavier cart contribute before impact?",
    ],
    correct: 1,
    reason:
      "The stationary cart adds mass but no initial momentum. Twice the combined mass moves at half the speed.",
    work: "Compare the joined carts in each trial. Show how you found their speed, total momentum and kinetic energy. Include units.",
    columns: ["Target", "Final speed", "Total momentum", "Kinetic energy"],
    rows: [
      ["1 kg", "2 m/s", "6 kg·m/s right", "6 J"],
      ["4 kg", "1 m/s", "6 kg·m/s right", "3 J"],
    ],
    solution: [
      "Initially, p = (2 kg)(3 m/s) = 6 kg·m/s right and K = ½(2 kg)(3 m/s)² = 9 J.",
      "Divide 6 kg·m/s by 3 kg or 6 kg to get 2 m/s or 1 m/s. K = ½mv² falls to 6 J or 3 J.",
    ],
    simulation:
      "Set the target to 1 kg, then 4 kg. Compare the final speeds and the fractions of kinetic energy retained.",
    exit: "What stationary target mass would give the joined carts a speed of 1.5 m/s?",
    answer:
      "The total mass is (6 kg·m/s) ÷ (1.5 m/s) = 4 kg. Subtract the moving cart’s 2 kg to get a 2 kg target.",
  },
  {
    slug: "torque-angle",
    topic: "5.3",
    subject: "Torque",
    title: "Does a bigger angle always mean more torque?",
    set: "5B · Torque",
    lesson: "/lessons/ap-physics-1/5-3-torque#guide-try-it",
    setup:
      "A 10 N force pulls at the end of a 2 m rod. The other end is fixed at a pivot. Measure each angle counterclockwise from the outward radius.",
    diagram:
      "A horizontal rod extends 2 m right from a pivot. Three alternative 10 N pulls point 30°, 90° or 150° above the positive horizontal.",
    vote: "How do the torque magnitudes rank from greatest to least?",
    choices: ["150° > 90° > 30°", "30° = 90° = 150°", "90° > 30° = 150°"],
    followUps: [
      "Draw the line of action for the 150° pull. How far is it from the pivot, measured perpendicularly?",
      "The force and radius stay fixed. Does the part of the force perpendicular to the rod stay fixed too?",
      "The 30° and 150° pulls point in different directions. Which component changes sign? Does it turn the rod?",
    ],
    correct: 2,
    reason:
      "Only the perpendicular force component turns the rod. At 30° and 150° that component is 5 N upward. At 90° it is 10 N.",
    work: "Resolve each pull into components. Find the perpendicular force and the resulting torque magnitude. Include units.",
    columns: ["Angle", "Perpendicular force", "Torque magnitude"],
    rows: [
      ["30°", "5 N", "10 N·m"],
      ["90°", "10 N", "20 N·m"],
      ["150°", "5 N", "10 N·m"],
    ],
    solution: [
      "Torque magnitude = rF sin θ = (2 m)(10 N) sin θ.",
      "Since sin 30° = sin 150° = ½ and sin 90° = 1, the torques are 10, 20 and 10 N·m.",
    ],
    simulation: "Try 30°, 90° and 150°. Compare the lever arms as the pull swings past vertical.",
    exit: "Which other angle between 0° and 180° gives the same torque magnitude as 60°?",
    answer: "120°. The angles add to 180°, so their sines are equal.",
  },
  {
    slug: "skater-momentum",
    topic: "4.3",
    subject: "Momentum",
    title: "If one skater moves faster, who has more momentum?",
    set: "4C · Conservation of momentum",
    lesson: "/lessons/ap-physics-1/4-3-conservation-of-linear-momentum#guide-try-it",
    setup:
      "Two skaters push apart from rest. A (60 kg) moves left at 2 m/s. B (30 kg) moves right. External horizontal impulse is negligible.",
    diagram:
      "Skater A, 60 kg, glides left at 2 m/s. Skater B, 30 kg, glides right at an unknown speed.",
    vote: "Whose momentum has the larger magnitude after the push?",
    choices: ["Skater A’s", "Skater B’s", "They are equal"],
    followUps: [
      "A is twice as heavy. How fast would B need to move for the momenta to cancel?",
      "If the faster skater had more momentum, what would the total be? What could change it from zero?",
      "How can two nonzero momenta add to zero? Sketch both momentum vectors.",
    ],
    correct: 2,
    reason:
      "The pair starts with zero momentum. With negligible external impulse, the two momenta must cancel.",
    work: "Take right as positive. Find each signed momentum and velocity. Draw both momentum vectors and compare their lengths.",
    columns: ["Skater", "Mass", "Velocity", "Momentum"],
    rows: [
      ["A", "60 kg", "−2 m/s", "−120 kg·m/s"],
      ["B", "30 kg", "+4 m/s", "+120 kg·m/s"],
    ],
    solution: [
      "A has (60 kg)(−2 m/s) = −120 kg·m/s. B must have +120 kg·m/s.",
      "B moves right at (120 kg·m/s) ÷ (30 kg) = 4 m/s.",
    ],
    simulation:
      "Set B’s mass to 30 kg. Compare the two velocities, then check the signs of the momenta.",
    exit: "If B has a mass of 120 kg and A still moves left at 2 m/s, what is B’s velocity?",
    answer: "B moves right at (120 kg·m/s) ÷ (120 kg) = 1 m/s.",
  },
];

export function activityPath(item: WarmUp) {
  return `${library}/${item.slug}`;
}
export function pdfPath(item: WarmUp, role: "student" | "teacher") {
  return `/warm-ups/${item.slug}-${role}.pdf`;
}
