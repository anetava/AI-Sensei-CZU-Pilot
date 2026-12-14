import { templates, today, offset, checks } from "./src/model.js";
import { randomUUID } from "node:crypto";
export function seed() {
  const lessons = [0, 1, 3, 5, 4, 2].map((n, i) => ({
    ...templates[n],
    id: randomUUID(),
    date: offset(today(), [0, 0, 0, -1, -2, 1][i]),
    time: ["08:00", "10:00", "12:30", "09:00", "11:00", "08:45"][i],
    published: i !== 2,
  }));
  let at = new Date().toISOString();
  const ready = { checked: checks, requested: at };
  return {
    lessons,
    works: [
      {
        lesson: lessons[0].id,
        user: "adam",
        state: "ready",
        ...ready,
        rounds: [],
      },
      {
        lesson: lessons[3].id,
        user: "eliska",
        state: "submitted",
        ...ready,
        allowed: at,
        rounds: [
          {
            at,
            photo: "meal",
            answers: [
              "",
              "Použila jsem bílý talíř pro kontrast s oranžovou barvou krevet. Zeleninu jsem položila na stranu, aby nezakrývala hlavní část pokrmu.",
            ],
          },
        ],
      },
      {
        lesson: lessons[4].id,
        user: "adam",
        state: "submitted",
        rounds: [
          {
            at,
            answers: [
              "",
              "Založení mostu se datuje do roku 1357. Podle Prague City Tourism (prague.eu, heslo Karlův most) stavba pokračovala až do počátku 15. století. Obě časová tvrzení je potřeba opravit.",
            ],
          },
        ],
      },
    ],
    growth: [],
    version: 1,
  };
}
