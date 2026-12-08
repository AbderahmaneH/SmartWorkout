# Setlist: your training week, solved

**Live site: [abderahmaneh.github.io/SmartWorkout](https://abderahmaneh.github.io/SmartWorkout/)**

Setlist turns *which days you can train, for how long, with what equipment, for what goal* into a
four-week training program. It is built on classical AI rather than a language model:

- a **constraint satisfaction problem** lays out the week (which muscles on which day, with 48 hours of
  recovery and sessions that fit your time), and
- **search algorithms** build every session (which exercises, how many sets, in what order).

Everything runs in the browser. There is no server, no account and no tracking.

![The Setlist homepage: a constraint solver loading a four-day week onto barbells](docs/home.png)

This started as a second-year AI project at ENSIA (École Nationale Supérieure d'Intelligence
Artificielle, Algeria). The original version is kept in [`legacy/v1`](legacy/v1). This README explains
what was wrong with it and how v2 fixes it.

---

## What you can do on the site

| Page | What it does |
|---|---|
| **Planner** | Pick goal, experience, training days, session length, equipment, joints to go easy on and muscle focus. The program re-solves live in a Web Worker: weekly split, every session with sets, reps and rest, warm-up and cool-down, weekly volume per muscle against the recommended range, and a four-week progression. You can swap any exercise for a similar one, shuffle, print, or copy a link that recreates the exact plan. |
| **Lab** | Runs all seven search algorithms on one of your own sessions and plots how fast each converges. A* shows its upper bound and tells you when it has proved the session optimal. |
| **Exercises** | All 880 exercises with their start and end photos, played as a two-frame stop-motion loop, plus the planning data added to each one. |

![The planner](docs/planner.png)

---

## How it works

### 1. The week is a CSP

| | |
|---|---|
| **Variables** | one per *(muscle, k-th session this week)*, e.g. `chest#1`, `chest#2` |
| **Domains** | the weekdays you can train |
| **Hard constraints** | two sessions of the same big muscle are at least 2 days apart, counted around the week (calves and abs: 1 day); the work placed on a day fits the session length |
| **Soft constraints** | balanced days; coherent days once there are enough of them (upper / lower at 4 days, push / pull / legs at 5–6); no back-to-back leg days; repeats spread evenly |

It is solved with backtracking, **minimum-remaining-values** variable ordering, **forward checking** and
**least-constraining-value** ordering. After the first valid week the search continues as **branch and
bound** on the soft cost. When the problem is over-constrained (say two consecutive days, 45 minutes
each), a relaxation ladder loosens one constraint at a time and the planner tells you what it gave up.

How many sessions each muscle needs comes from its weekly volume target. That target depends on your
goal and level (about 10–20 hard sets a week for hypertrophy), and each big muscle is trained twice a
week whenever the schedule allows. If your time can't hold the recommended volume, every target is
scaled down and the planner says by how much.

### 2. Each session is a search problem

For one training day, choose a subset of the candidate exercises and a set count for each, maximising

```
score = 100 × (0.66 · coverage + 0.15 · quality + 0.13 · compounds + 0.06 · time used)
        − 7 per redundant pair − level / repeat / equipment-switching penalties
```

- **coverage**: how much of each muscle's set target for the day is met, weighted by target size.
  Secondary muscles count as half a set, and going far past a target is penalised (junk volume).
- **quality**: the set-weighted *staple score* of the exercises (see the dataset section).
- **compounds**: share of the big muscles that get at least one multi-joint lift.
- **redundant pair**: two exercises with the same movement pattern for the same muscle.

Hard constraints: the session fits the time budget (warm-up and cool-down excluded) and holds at most
eight exercises. Time comes from a model of reps × tempo, rest by goal and exercise type, and setup
(loading a barbell takes longer than picking up dumbbells).

Targets are **weekly-aware**: each session aims at what the week still needs, so work done earlier in
the week counts. Shoulders, for example, already get work from bench pressing.

### 3. Seven algorithms, one objective

| Algorithm | Family | Idea |
|---|---|---|
| Depth-first search | Uninformed | Canonical subset tree, explored depth-first under a node budget |
| Depth-limited search | Uninformed | Same, with a depth limit based on how many exercises fit |
| Greedy | Informed | Add the exercise with the best score gain per minute until nothing helps |
| **A\*** | Informed | Best-first on an **admissible upper bound**, seeded with the greedy solution |
| Hill climbing | Local search | Steepest ascent over add / remove / swap / change-sets moves, random restarts |
| Simulated annealing | Local search | Random moves, worse moves accepted with a probability that cools over time |
| Genetic algorithm | Population | Tournament selection, uniform crossover, mutation, repair to feasibility, elitism |

**Why A\* can prove optimality.** States are partial sessions built in a fixed exercise order. For any
state, the bound adds to the current score the most the remaining time could still buy: the best
coverage-per-second of any remaining exercise, capped by what the unmet targets are worth. It also
assumes the best possible quality and compound terms, and future penalties can only grow. So the bound
never underestimates. A "stop here" terminal node is pushed with f = g, so popping a terminal first
proves the session optimal. The test suite checks A\* against brute-force enumeration.

The planner runs **greedy, A\*, hill climbing and simulated annealing** for each day and keeps the best result. The
weekly split comes from the CSP.

### 4. Four-week block

The week repeats for four weeks with rising effort (3, 2, then 1 rep in reserve, plus one extra set on the
first lift in week 3), followed by a deload at about 60% of the sets.

---

## Benchmark

`npm run bench` draws 120 random people (goal, level, 2–6 random weekdays, 30–90 minutes, one of four
equipment setups, sometimes a joint to protect) and gives each algorithm the same session problem. It
also runs the 2024 class planner, ported faithfully to TypeScript, and scores its output with the same
objective.

| Algorithm | Family | Mean score | Share of best found | Found the best | Mean time | Sessions evaluated |
|---|---|---:|---:|---:|---:|---:|
| Depth-first search | Uninformed | 79.7 | 88.5% | 28.3% | 13.4 ms | 17,877 |
| Depth-limited search | Uninformed | 80.3 | 89.1% | 26.7% | 11.3 ms | 17,615 |
| Greedy | Informed | 81.6 | 90.5% | 0.8% | 0.2 ms | 356 |
| A* | Informed | 88.6 | 98.4% | 65% | 51.6 ms | 37,207 |
| Hill climbing | Local search | 90 | 99.9% | 91.7% | 17.8 ms | 30,070 |
| Simulated annealing | Local search | 89.5 | 99.4% | 61.7% | 15 ms | 21,569 |
| Genetic algorithm | Population | 89.7 | 99.6% | 72.5% | 45.5 ms | 30,023 |
| v1 planner (2024) | Original | -3.3 | 14.2% | 0% | 23.9 ms | 0 |

- **Hill climbing with restarts** finds the best session most often. Local search suits this problem:
  the moves (swap one exercise, change a set count) are small and the landscape is fairly smooth.
- **A\*** proved optimality on 21.7% of the problems within a budget of 1,500 expansions, and
  it is the only algorithm that can give that guarantee.
- **Greedy** is about 50 times faster than anything else, which makes it a good seed for A\*.
- **Uninformed DFS / DLS** spend ~18,000 evaluations to reach 88.5%.
- **v1** reaches 14.2% of the best session on average. Its
  sessions are full of duplicated movement patterns and often miss the requested muscles, and
  24.2% of them overran the time they were given.

Scores can go below zero: penalties for redundant exercises are subtracted from a 0–100 base.

---

## The dataset

The exercises and photos come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db)
(public domain, 880 records). That data describes *what* an exercise is. A planner also needs to
know *how it is used*, so [`data/build_dataset.py`](data/build_dataset.py) adds the following with
explicit, reviewable rules:

| Field | Why the planner needs it |
|---|---|
| `pattern` (28 movement patterns) | so a session never stacks three bench-press variants |
| `gear` (17 kinds, "either/or" supported) | upstream lumps pull-up bars, benches, dip bars, sleds and rings into "other". A goblet squat works with a kettlebell *or* a dumbbell |
| `staple` (0–1) | 100 tier-1 and 140 tier-2 lifts curated by hand, so plans favour what coaches actually programme over "Frankenstein Squat" |
| `joints` | knees / lower back / shoulders / wrists, for the "go easy on" option |
| `met` | energy cost from the 2011 Compendium of Physical Activities, for calorie estimates |
| `tempo`, `unilateral`, `static` | for the time model |
| `role` | main lift, accessory, power, conditioning, warm-up drill or cool-down stretch |

It also fills 77 missing equipment values and 91 missing mechanics, fixes 17 labelling errors, normalises
the instruction text and converts the 1,746 photos to WebP (100 MB down to 22 MB). See
[`data/report.md`](data/report.md) for the counts.

---

## From the class project to v2

| | v1 (2024 class project) | v2 |
|---|---|---|
| Objective | `duration_ratio + cost_ratio ≈ 2`, where "cost" was an invented number | weekly sets per muscle against evidence-based targets, exercise quality, compounds, variety |
| Time | every exercise took 7–9 minutes (3 × 12 + 90 s rest), whatever it was | reps × tempo + rest by goal and exercise type + setup |
| Week | fixed pairing rule for muscle groups | CSP with recovery and capacity constraints, MRV, forward checking, branch and bound |
| Search | DFS, DLS, A\*, hill climbing, CSP on the toy objective | the same algorithms rebuilt on the real objective, plus greedy, simulated annealing and a genetic algorithm. A\* bound proven admissible and tested |
| Data | 873 exercises, gaps, "other" equipment | 880 exercises, enriched for planning |
| Interface | Streamlit demo and a static HTML mock-up whose results were hard-coded | a working site with planner, lab and library, all running in the browser |

Asked for a 60-minute chest, shoulders and triceps session in a full gym, v1 returns four overhead
presses, a biceps curl and no triceps exercise at all, each prescribed as 3 × 12. The homepage runs that
comparison live.

---

## Project structure

```
site/                    the website (Vite + React + TypeScript)
  src/engine/            the planner: CSP, session problem, search algorithms, v1 port, tests
  src/pages/             Home, Planner, Lab, Exercises
  src/components/        week-as-barbells chart, stop-motion photos, charts
  scripts/bench.ts       the benchmark (writes src/data/bench.json)
  public/data, public/img  generated dataset and WebP photos
data/
  build_dataset.py       enrichment pipeline
  raw/                   upstream JSON and original photos
legacy/v1/               the 2024 class project, unchanged
```

## Run it locally

```bash
cd site
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests (A* vs brute force, CSP constraints, determinism...)
npm run bench      # regenerate the benchmark
npm run build      # static site in site/dist
```

To rebuild the dataset (needs Python 3 and Pillow):

```bash
python data/build_dataset.py            # add --skip-images to only rebuild the JSON
```

The workflow in `.github/workflows/deploy.yml` builds, tests and publishes the site to GitHub Pages on
every push to `main` (Settings → Pages → Source: *GitHub Actions*).

---

## Credits and notes

- Original project: 2nd-year AI course at ENSIA, Algeria. v2 rebuilt with AI assistance.
- Exercise data and photos: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense).
- Training parameters follow mainstream evidence: Schoenfeld, Ogborn & Krieger 2017 (volume),
  Schoenfeld et al. 2016 (frequency), ACSM 2009 progression models, Ainsworth et al. 2011 (MET values).
- Setlist gives general training guidance, not medical advice.
