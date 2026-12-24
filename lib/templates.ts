import { daysBetween, shiftDate } from "./dates";

// The stages of a standard local project, each ending in a document of that name.
export const STANDARD_STAGES = [
  { ka: "არსებული სიტუაციის ანალიზი", en: "Existing situation analysis" },
  { ka: "სატრანსპორტო ნაკადების კვლევა", en: "Traffic flow survey" },
  { ka: "მიკრო-მოდელირება", en: "Micro-modelling" },
  { ka: "მიმდებარე ტერიტორიის დიზაინი", en: "Surrounding area design" },
  { ka: "საბოლოო ანგარიში", en: "Final report" },
];

/** The stages one after another, sharing the project's days evenly. */
export function standardPlan(start: string, end: string, lang: "ka" | "en") {
  const days = daysBetween(start, end) + 1;
  const n = STANDARD_STAGES.length;
  const tasks = STANDARD_STAGES.map((stage, i) => {
    const from = Math.min(Math.floor((i * days) / n), days - 1);
    const to = Math.max(Math.floor(((i + 1) * days) / n) - 1, from);
    return {
      name: stage[lang],
      start_date: shiftDate(start, from),
      end_date: shiftDate(start, to),
    };
  });
  return {
    tasks,
    deliverables: tasks.map((x) => ({ name: x.name, due_date: x.end_date })),
  };
}
