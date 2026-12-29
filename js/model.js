// The queue model. No page code here, so it can be tested on its own.
// Times are in minutes after opening. The office takes new visitors for eight hours,
// then serves everyone who is already in line.

const OPEN_MINUTES = 480;

/** Repeatable random numbers from 0 to 1 (mulberry32). The same seed gives the same day. */
function randomFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The visitors of one day: when each arrives, and how long each needs at the counter. */
function createVisitors({ perHour, serviceMinutes }, seed, minutes = OPEN_MINUTES) {
  const random = randomFrom(seed);
  const wait = (mean) => -Math.log(1 - random()) * mean;
  const visitors = [];
  for (let time = wait(60 / perHour); time < minutes; time += wait(60 / perHour)) {
    visitors.push({ arrive: time, service: wait(serviceMinutes) });
  }
  return visitors;
}

/** Sends visitors to counters. Adds the counter, start and end time to each visitor. */
function serve(visitors, counters, separateLines) {
  const freeAt = Array(counters).fill(0);
  const lines = Array.from({ length: counters }, () => ({ ends: [], done: 0 }));

  return visitors.map(({ arrive, service }) => {
    let counter = 0;
    if (separateLines) {
      // Join the shortest line on arrival, and stay in it.
      const lengths = lines.map((line) => {
        while (line.done < line.ends.length && line.ends[line.done] <= arrive) line.done++;
        return line.ends.length - line.done;
      });
      counter = lengths.indexOf(Math.min(...lengths));
    } else {
      // One line: the next person goes to the first counter that is free.
      counter = freeAt.indexOf(Math.min(...freeAt));
    }
    const start = Math.max(arrive, freeAt[counter]);
    const end = start + service;
    freeAt[counter] = end;
    lines[counter].ends.push(end);
    return { arrive, start, end, counter };
  });
}

/** Averages over many simulated days. Every setting meets the same visitors, so comparisons are fair. */
function averageDay(settings, days = 120) {
  const waits = [];
  let staffMinutes = 0;
  for (let day = 1; day <= days; day++) {
    const served = serve(createVisitors(settings, day), settings.counters, settings.separateLines);
    let closing = OPEN_MINUTES;
    for (const visitor of served) {
      waits.push(visitor.start - visitor.arrive);
      closing = Math.max(closing, visitor.end);
    }
    staffMinutes += closing * settings.counters; // staff stay until the last visitor is served
  }
  const waitedMinutes = waits.reduce((sum, wait) => sum + wait, 0);
  waits.sort((a, b) => a - b);
  const staffCost = (staffMinutes / days / 60) * settings.staffPerHour;
  const waitingCost = (waitedMinutes / days / 60) * settings.visitorPerHour;
  return {
    counters: settings.counters,
    averageWait: waits.length ? waitedMinutes / waits.length : 0,
    nineInTen: waits.length ? waits[Math.floor(waits.length * 0.9)] : 0,
    staffCost,
    waitingCost,
    total: staffCost + waitingCost,
  };
}

/** The average wait from queueing theory (Erlang C). Used by the tests to check the simulation. */
function erlangWait({ perHour, serviceMinutes, counters }) {
  const load = (perHour / 60) * serviceMinutes;
  if (load >= counters) return Infinity;
  let term = 1, sum = 1;
  for (let n = 1; n < counters; n++) { term *= load / n; sum += term; }
  const last = (term * load) / counters / (1 - load / counters);
  return ((last / (sum + last)) * serviceMinutes) / (counters - load);
}
