const byId = (id) => document.getElementById(id);
const MAX_COUNTERS = 10;
const PLAY_SPEED = 12; // simulated minutes per second
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = { counters: 3, separateLines: false, seed: 7, time: 0, playing: !calm };
let day = [];         // the visitors of the day on screen
let lineByMinute = []; // how many people wait at each minute
let lastMinute = OPEN_MINUTES;

const money = (amount) => `${(Math.round(amount / 10) * 10).toLocaleString("en-US")} lek`;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const minutesText = (minutes) => (minutes < 1 ? "under 1 min" : minutes < 90 ? `${Math.round(minutes)} min` : `${(minutes / 60).toFixed(1)} h`);
const clock = (minutes) => {
  const total = 480 + Math.floor(minutes); // doors open at 08:00
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

function settings(change = {}) {
  const amount = (id) => Math.max(0, Number(byId(id).value) || 0);
  return {
    perHour: Number(byId("perHour").value),
    serviceMinutes: Number(byId("serviceMinutes").value),
    staffPerHour: amount("staffPerHour"),
    visitorPerHour: amount("visitorPerHour"),
    counters: state.counters,
    separateLines: state.separateLines,
    ...change,
  };
}

/* ---------- Results ---------- */

function showResults() {
  const now = settings();
  byId("perHourOut").textContent = now.perHour;
  byId("serviceMinutesOut").textContent = `${now.serviceMinutes} min`;
  byId("countersOut").textContent = now.counters;

  const options = Array.from({ length: MAX_COUNTERS }, (_, index) => averageDay(settings({ counters: index + 1 })));
  const chosen = options[now.counters - 1];
  const best = options.reduce((a, b) => (b.total < a.total ? b : a));

  byId("wait").textContent = minutesText(chosen.averageWait);
  byId("nine").textContent = minutesText(chosen.nineInTen);
  byId("cost").textContent = money(chosen.total);

  if (best.counters === chosen.counters) {
    byId("verdict").textContent = `${plural(best.counters, "counter")} is the right number.`;
    byId("why").textContent = `Opening more would cost more than the time it saves. Opening fewer would only move the cost to the people in line.`;
  } else {
    byId("verdict").textContent = `Open ${plural(best.counters, "counter")}, not ${chosen.counters}.`;
    const staff = best.staffCost - chosen.staffCost;
    const waiting = chosen.waitingCost - best.waitingCost;
    const staffText = staff >= 0 ? `Staff cost ${money(staff)} more a day` : `Staff cost ${money(-staff)} less a day`;
    const waitText = waiting >= 0 ? `visitors get back time worth ${money(waiting)}` : `visitors lose time worth ${money(-waiting)}`;
    byId("why").textContent = `${staffText}, and ${waitText}. The average wait goes from ${minutesText(chosen.averageWait)} to ${minutesText(best.averageWait)}.`;
  }

  const other = averageDay(settings({ separateLines: !now.separateLines }));
  const [shared, separate] = now.separateLines ? [other, chosen] : [chosen, other];
  byId("lines").textContent = now.counters === 1
    ? "With one counter there is only one line, so both choices are the same."
    : `With ${now.counters} counters, one shared line means an average wait of ${shared.averageWait.toFixed(1)} minutes. A line at each counter means ${separate.averageWait.toFixed(1)}.`;

  drawBars(options, best);
}

function drawBars(options, best) {
  const ceiling = best.total * 2.4; // taller bars are cut off, and marked
  byId("bars").replaceChildren(...options.map((option) => {
    const cut = option.total > ceiling;
    const scale = 100 / Math.max(ceiling, cut ? option.total : 0);
    const bar = document.createElement("button");
    bar.type = "button";
    bar.className = `bar${option === best ? " best" : ""}${cut ? " cut" : ""}`;
    bar.setAttribute("aria-pressed", String(option.counters === state.counters));
    bar.innerHTML = `<span class="hidden">${plural(option.counters, "counter")}: ${money(option.total)} a day${option === best ? ", the cheapest" : ""}</span>
      <span class="amount" aria-hidden="true">${Math.round(option.total / 1000)}k</span>
      <span class="stack"><i class="waiting" style="height:${option.waitingCost * scale}%"></i><i class="staff" style="height:${option.staffCost * scale}%"></i></span>
      <span class="count" aria-hidden="true">${option.counters}</span>`;
    bar.addEventListener("click", () => {
      setCounters(option.counters);
      byId("bars").children[option.counters - 1].focus();
    });
    return bar;
  }));
}

/* ---------- One day, played on the floor ---------- */

const canvas = byId("floor");
const pen = canvas.getContext("2d");
const places = new Map(); // where each visitor is drawn now, so they can walk to the next place

function newDay() {
  day = serve(createVisitors(settings(), state.seed), state.counters, state.separateLines);
  lastMinute = Math.ceil(Math.max(OPEN_MINUTES, ...day.map((visitor) => visitor.end)));
  lineByMinute = Array.from({ length: lastMinute + 1 }, (_, minute) => day.filter((v) => v.arrive <= minute && v.start > minute).length);
  const highest = Math.max(4, ...lineByMinute);
  byId("graphLine").setAttribute("points", ["0,100", ...lineByMinute.map((count, minute) => `${(minute / lastMinute) * 1000},${100 - (count / highest) * 92}`), "1000,100"].join(" "));
  byId("peak").textContent = `Longest line this day: ${plural(Math.max(...lineByMinute), "person").replace("persons", "people")}`;
  byId("time").max = lastMinute;
  if (state.time > lastMinute) state.time = 0;
  places.clear();
  showTime();
}

function showTime() {
  const minute = Math.min(lastMinute, Math.floor(state.time));
  byId("time").value = minute;
  byId("time").setAttribute("aria-valuetext", `${clock(minute)}, ${lineByMinute[minute]} waiting`);
  byId("clock").textContent = clock(minute);
  byId("waiting").textContent = `${lineByMinute[minute]} waiting`;
  const x = (state.time / lastMinute) * 1000;
  byId("playhead").setAttribute("x1", x);
  byId("playhead").setAttribute("x2", x);
}

function drawFloor() {
  const width = canvas.clientWidth, height = canvas.clientHeight, ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);

  const { counters, separateLines, time } = state;
  const slot = Math.min(110, width / counters);
  const left = (width - slot * counters) / 2;
  const counterX = (index) => left + slot * (index + 0.5);
  const lineTop = 118, step = 24;

  const waiting = [], serving = Array(counters).fill(null);
  day.forEach((visitor, id) => {
    if (visitor.arrive > time || visitor.end <= time) return;
    if (visitor.start <= time) serving[visitor.counter] = { id, visitor };
    else waiting.push({ id, visitor });
  });

  pen.textAlign = "center";
  pen.font = "700 17px Overpass, sans-serif";
  for (let index = 0; index < counters; index++) {
    pen.fillStyle = serving[index] ? "#0f2430" : "#8fa9b8";
    pen.beginPath();
    pen.roundRect(counterX(index) - Math.min(38, slot / 2 - 3), 14, Math.min(76, slot - 6), 34, 6);
    pen.fill();
    pen.fillStyle = serving[index] ? "#ffffff" : "#0f2430";
    pen.fillText(index + 1, counterX(index), 37);
  }

  const targets = new Map();
  serving.forEach((item, index) => { if (item) targets.set(item.id, [counterX(index), 68, "#0f2430"]); });
  const mood = ({ arrive }) => (time - arrive < 5 ? "#1971c2" : time - arrive < 15 ? "#f0a500" : "#d9480f");
  if (separateLines) {
    for (let index = 0; index < counters; index++) {
      const line = waiting.filter((item) => item.visitor.counter === index);
      const gap = Math.min(step, (height - lineTop - 14) / Math.max(1, line.length));
      line.forEach((item, position) => targets.set(item.id, [counterX(index), lineTop + position * gap, mood(item.visitor)]));
    }
  } else {
    // One line that folds back and forth, like the ropes in an airport.
    const columns = Math.max(1, Math.floor((width - 40) / step));
    const rows = Math.floor((height - lineTop) / step);
    waiting.slice(0, columns * rows).forEach((item, position) => {
      const row = Math.floor(position / columns), column = position % columns;
      const across = row % 2 ? columns - 1 - column : column;
      targets.set(item.id, [(width - (columns - 1) * step) / 2 + across * step, lineTop + row * step, mood(item.visitor)]);
    });
  }

  for (const id of places.keys()) if (!targets.has(id)) places.delete(id);
  for (const [id, [x, y, color]] of targets) {
    const place = places.get(id) ?? (state.playing ? [x, height + 12] : [x, y]);
    const pace = state.playing ? 0.22 : 1;
    place[0] += (x - place[0]) * pace;
    place[1] += (y - place[1]) * pace;
    places.set(id, place);
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(place[0], place[1], 8.5, 0, Math.PI * 2);
    pen.fill();
  }
}

let previous = 0;
function frame(now) {
  if (state.playing) {
    state.time += Math.min(0.1, (now - previous) / 1000) * PLAY_SPEED;
    if (state.time >= lastMinute) { state.time = lastMinute; setPlaying(false); }
    showTime();
  }
  previous = now;
  drawFloor();
  requestAnimationFrame(frame);
}

/* ---------- Controls ---------- */

function setPlaying(playing) {
  if (playing && state.time >= lastMinute) state.time = 0;
  state.playing = playing;
  byId("play").textContent = playing ? "Pause" : "Play";
}

function update() { showResults(); newDay(); }

function setCounters(counters) {
  state.counters = counters;
  byId("counters").value = counters;
  update();
}

for (const id of ["perHour", "serviceMinutes", "staffPerHour", "visitorPerHour"]) byId(id).addEventListener("input", update);
byId("counters").addEventListener("input", (event) => setCounters(Number(event.target.value)));
for (const input of document.querySelectorAll('input[name="lines"]')) {
  input.addEventListener("change", () => { state.separateLines = input.value === "separate"; update(); });
}
byId("play").addEventListener("click", () => setPlaying(!state.playing));
byId("another").addEventListener("click", () => { state.seed++; state.time = 0; newDay(); setPlaying(!calm); });
byId("time").addEventListener("input", (event) => { setPlaying(false); state.time = Number(event.target.value); showTime(); });

byId("settings").reset(); // some browsers restore old values, which would not match the page
state.time = calm ? 240 : 0;
setPlaying(state.playing);
update();
requestAnimationFrame(frame);
