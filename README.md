# Next, please

**How many counters should a public office open? A waiting-line simulator that counts the cost of staff and the cost of people's time.**

![JavaScript](https://img.shields.io/badge/JavaScript-0f2430?style=flat-square)
![No dependencies](https://img.shields.io/badge/runtime_dependencies-none-0f2430?style=flat-square)
![Tests](https://img.shields.io/badge/browser_tests-8-0f2430?style=flat-square)

**[Open the live app](https://shehunida07.github.io/next-please/)** · **[Read the case study](https://shehunida07.github.io/work/next-please.html)**

![An office with a line of visitors, and a chart of the full daily cost for one to ten counters](docs/app.png)

## The problem

Opening another counter has a cost that appears in the budget. Not opening it has a cost too, but visitors pay it in time, so it appears nowhere. A decision based only on the budget will always favour long lines.

## The solution

You choose how many people arrive, how long each one needs and how many counters are open. The app plays a day in the office, then shows the full cost of one to ten counters.

- A simulated day you can play, pause and move through
- The cheapest number of counters once waiting time is counted
- One shared line compared with a line at each counter
- Your own values for a staff hour and a visitor hour

## The method

Visitors arrive at random and need a random amount of time (exponential distributions, the standard starting model). The app simulates 120 days for every option, using the same visitors each time so that comparisons are fair.

```text
full cost = staff hours x cost of a staff hour
          + hours spent waiting x value of a visitor hour
```

The tests compare the simulation with the **Erlang C formula** from queueing theory. Averaged over 12 very long runs, the waiting times agree within 3%.

## What it leaves out

Busy hours, breaks, appointments, and people who give up and leave. The default value of an hour is 512 lek for both staff and visitors: an average gross wage of 90,119 lek a month divided by 176 hours. Use the app to understand waiting lines, not to set a real schedule.

## Code

| File | Contents |
| --- | --- |
| `js/model.js` | The simulation and the Erlang C formula, with no page code |
| `js/app.js` | Drawing, controls and results |
| `test/app.spec.js` | Browser tests |

## Run it

Download the repository and open `index.html`. There is nothing to install or build.

To run the tests (Node.js 20 or newer):

```bash
npm install
npx playwright install chromium
npm test
```

## How it was made

The concept, design and code were developed with AI assistance (Claude).

Font: Overpass, under the SIL Open Font License. The licence is in `fonts/`.

---

© 2026 Nida Shehu
