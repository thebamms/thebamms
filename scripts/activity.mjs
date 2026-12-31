// Redraws the activity card from the contribution numbers GitHub already shows publicly.
// The section stays out of the README until there is enough public activity to be worth showing.
import { readFileSync, writeFileSync } from "node:fs";

const MIN_CONTRIBUTIONS = 100;
const START = "<!-- activity:start -->";
const END = "<!-- activity:end -->";
const THEMES = {
  dark: { bg: "#0A0B09", line: "#23261F", fg: "#ECEEE6", mute: "#9BA092", bar: "#B4CD33", idle: "#23261F" },
  light: { bg: "#F5F6F1", line: "#D9DCD1", fg: "#11130F", mute: "#4B5045", bar: "#4D6B00", idle: "#D9DCD1" },
};

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, "content-type": "application/json" },
  body: JSON.stringify({
    query: `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`,
    variables: { login: process.env.LOGIN ?? "ayobamms" },
  }),
});
const body = await res.json();
const calendar = body.data?.user?.contributionsCollection?.contributionCalendar;
if (!calendar) throw new Error(`GitHub returned no calendar (${res.status}): ${JSON.stringify(body.errors ?? body.message)}`);

const days = calendar.weeks.flatMap((w) => w.contributionDays);
const weeks = calendar.weeks.map((w) => ({
  date: w.contributionDays[0].date,
  count: w.contributionDays.reduce((n, d) => n + d.contributionCount, 0),
}));
const total = calendar.totalContributions;
const show = total >= MIN_CONTRIBUTIONS;

if (show) {
  const active = days.filter((d) => d.contributionCount > 0).length;
  const max = Math.max(...weeks.map((w) => w.count), 1);
  const step = 760 / weeks.length;
  const font = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"`;
  for (const [name, c] of Object.entries(THEMES)) {
    let bars = "";
    let months = "";
    let lastLabel = -9;
    weeks.forEach((w, i) => {
      // Square root keeps quiet weeks visible beside one very busy week.
      const h = w.count ? Math.max(5, Math.sqrt(w.count / max) * 96) : 3;
      const x = 40 + i * step;
      bars += `<rect x="${x.toFixed(1)}" y="${(202 - h).toFixed(1)}" width="${(step - 4).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${w.count ? c.bar : c.idle}"/>`;
      const month = w.date.slice(0, 7);
      if (i > 0 && month !== weeks[i - 1].date.slice(0, 7) && i - lastLabel >= 7 && i < weeks.length - 2) {
        const label = new Date(`${w.date}T00:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
        months += `<text x="${x.toFixed(1)}" y="228" font-size="16" fill="${c.mute}">${label}</text>`;
        lastLabel = i;
      }
    });
    const n = total.toLocaleString("en-US");
    writeFileSync(
      `assets/activity-${name}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 250" role="img" aria-label="${n} contributions in the past year on ${active} active days"><rect x=".75" y=".75" width="838.5" height="248.5" rx="14" fill="${c.bg}" stroke="${c.line}" stroke-width="1.5"/><g ${font}><text x="40" y="60" font-size="30" font-weight="600" fill="${c.fg}">${n} contributions</text><text x="800" y="60" font-size="20" text-anchor="end" fill="${c.mute}">${active} active days in the past year</text>${months}</g>${bars}</svg>\n`,
    );
  }
}

const section = show
  ? `\n<p>\n<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="assets/activity-dark.svg">\n  <img src="assets/activity-light.svg" width="100%" alt="Chart of my GitHub contributions for each week of the past year">\n</picture>\n</p>\n\n`
  : "\n";
const readme = readFileSync("README.md", "utf8");
const from = readme.indexOf(START);
const to = readme.indexOf(END);
if (from < 0 || to < from) throw new Error("Activity markers are missing from README.md");
writeFileSync("README.md", readme.slice(0, from + START.length) + section + readme.slice(to));
console.log(`${total} public contributions, card ${show ? "shown" : "hidden"}`);
