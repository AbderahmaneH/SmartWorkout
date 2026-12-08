"""
Build the enriched exercise dataset used by the planner and the website.

Input
  data/raw/exercises.upstream.json   free-exercise-db (yuhonas, Unlicense), 880 entries
  data/raw/images/<id>/{0,1}.jpg     start / end position photos

Output
  site/public/data/exercises.json    compact, enriched records
  site/public/img/<id>/{0,1}.webp    resized images (unless --skip-images)
  data/report.md                     what was changed and how many records were touched

The upstream records describe *what* an exercise is. A planner also needs to know
*how it is used*: which movement pattern it trains (so a session does not stack
three bench-press variants), which gear it really needs ("other" hides pull-up
bars, benches, sleds...), how well-known it is, which joints it loads, how long a
set takes and how much energy it costs. All of that is derived here with explicit,
reviewable rules.

Run:  python data/build_dataset.py [--skip-images]
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT_JSON = ROOT / "site" / "public" / "data" / "exercises.json"
OUT_IMG = ROOT / "site" / "public" / "img"
REPORT = ROOT / "data" / "report.md"

report: Counter = Counter()

# --------------------------------------------------------------------------- #
# 1. Text clean-up
# --------------------------------------------------------------------------- #
MOJIBAKE = {
    "â€™": "'", "â€œ": "“", "â€\u009d": "”",
    "â€“": "–", "â€”": "—", "Â¾": "¾",
    "Â½": "½", "Â¼": "¼", "Â": "", "�": "",
}


def clean_text(s: str) -> str:
    before = s
    for bad, good in MOJIBAKE.items():
        s = s.replace(bad, good)
    s = re.sub(r"\s+", " ", s).strip()
    s = s.replace(" ,", ",").replace(" .", ".")
    if s and s[-1] not in ".!?)":
        s += "."
    if s != before:
        report["text: instruction lines normalised"] += 1
    return s


# --------------------------------------------------------------------------- #
# 2. Muscles -> planning regions
# --------------------------------------------------------------------------- #
REGION_OF = {
    "chest": "chest",
    "lats": "back", "middle back": "back",
    "traps": "traps",
    "lower back": "lowerback",
    "shoulders": "shoulders",
    "neck": "neck",
    "biceps": "biceps", "triceps": "triceps", "forearms": "forearms",
    "abdominals": "abs",
    "quadriceps": "quads", "hamstrings": "hamstrings", "glutes": "glutes",
    "calves": "calves", "adductors": "adductors", "abductors": "abductors",
}

# --------------------------------------------------------------------------- #
# 3. Manual corrections of upstream labelling errors (checked by hand)
# --------------------------------------------------------------------------- #
FIXES: dict[str, dict] = {
    "Bodyweight_Flyes": {"equipment": "other"},          # uses a bar on wheels/rings, not an EZ bar
    "Close-Grip_EZ_Bar_Curl": {"equipment": "e-z curl bar"},
    "Decline_EZ_Bar_Triceps_Extension": {"equipment": "e-z curl bar"},
    "Cable_Hip_Adduction": {"primaryMuscles": ["adductors"]},
    "Air_Bike": {"mechanic": "isolation"},              # the bicycle crunch, not a bike
    "Wind_Sprints": {"primaryMuscles": ["abdominals"], "category": "strength"},
    "Barbell_Deadlift": {"level": "beginner"},          # staple lifts mislabelled as advanced
    "Barbell_Full_Squat": {"level": "beginner"},
    "Romanian_Deadlift": {"level": "beginner"},
    "Front_Barbell_Squat": {"level": "intermediate"},
    "Hanging_Leg_Raise": {"level": "intermediate"},
    "Barbell_Hip_Thrust": {"level": "beginner"},
    "Arnold_Dumbbell_Press": {"level": "beginner"},
    "Dumbbell_Shoulder_Press": {"level": "beginner"},
    "Face_Pull": {"level": "beginner"},
    "Barbell_Shoulder_Press": {"level": "beginner"},
    "Kettlebell_Halo_With_Overhead_Extension": {"primaryMuscles": ["shoulders"], "secondaryMuscles": ["triceps", "abdominals"]},
}

# Missing equipment, inferred from the name (77 upstream records have none).
def infer_equipment(name: str, category: str) -> str:
    n = name.lower()
    table = [
        ("foam", "foam roll"), ("smr", "foam roll"), ("kettlebell", "kettlebells"),
        ("dumbbell", "dumbbell"), ("barbell", "barbell"), ("cable", "cable"),
        ("band", "bands"), ("medicine ball", "medicine ball"), ("ball", "exercise ball"),
        ("machine", "machine"), ("treadmill", "machine"), ("box", "other"),
        ("bench", "other"), ("wall", "body only"), ("chair", "other"),
    ]
    for key, eq in table:
        if key in n:
            return eq
    return "body only"


# --------------------------------------------------------------------------- #
# 4. Gear actually required (finer than the upstream equipment field)
# --------------------------------------------------------------------------- #
# Values are the ids used by the planner's equipment picker.
GEAR_FROM_EQUIPMENT = {
    "body only": [], "barbell": ["barbell"], "dumbbell": ["dumbbells"], "cable": ["cable"],
    "machine": ["machines"], "kettlebells": ["kettlebells"], "bands": ["bands"],
    "medicine ball": ["medball"], "exercise ball": ["swissball"], "foam roll": ["foamroller"],
    "e-z curl bar": ["ezbar"], "other": [],
}

SPECIALTY = re.compile(
    r"atlas|axle|keg|log lift|yoke|tire|car (deadlift|drivers)|conan|rickshaw|circus|sled|prowler|"
    r"chains|sandbag|sledgehammer|power stairs|crucifix|backward drag|forward drag|bear crawl|"
    r"reverse band|with bands$|board press|pin press|plate movers|neck resistance|head harness|linear jammer|landmine|"
    r"suspended|with straps|london bridges|rope climb|battling ropes|heavy bag|cone|hurdle|chair squat|"
    r"isometric wipers|anti-gravity|wrist roller|plate pinch|plate hand squeeze|skating|trail running|elliptical|stairmaster|step mill|"
    r"bicycling, stationary|recumbent|rowing, stationary|fan bike|treadmill|lunge sprint|ab roller|rollout|bench sprint",
    re.I,
)


def infer_gear(ex: dict) -> list[str]:
    n = ex["name"].lower()
    eq = ex["equipment"]
    gear = list(GEAR_FROM_EQUIPMENT.get(eq, []))

    if re.search(r"pull-?ups?\b|chin|muscle.?up|hanging|scapular pull|gorilla chin|one handed hang|v-bar pullup|rear pull-up|knee/hip raise", n):
        gear.append("pullupbar")
    if re.search(r"\bdips?\b|parallel bar", n) and "bench dip" not in n and "dip machine" not in n and "dip squat" not in n:
        gear.append("dipbars")
    if re.search(r"bench press|incline|decline|preacher|bench dip|on a bench|over a bench|from bench|flat bench|"
                 r"pullover|tate press|lying triceps press|skull ?crusher|lying dumbbell tricep|lying .* extension|"
                 r"seated (dumbbell|barbell|triceps|one-arm|bent-over|two-arm|palm)|squat to a bench|bench jump|"
                 r"one-arm dumbbell row|bulgarian|dumbbell flyes|^dumbbell bench|step ups|hip thrust|"
                 r"one arm dumbbell bench|lying (rear|one-arm|supine)|weighted bench dip|chest press$", n) \
            and eq not in ("machine", "cable"):
        gear.append("bench")
    if re.search(r"box jump|box skip|box squat|depth jump|bench jump|high box", n):
        gear.append("box")
    if re.search(r"trap bar", n):
        gear += ["specialty"]
    if eq == "other" and not gear and SPECIALTY.search(n):
        gear.append("specialty")
    elif SPECIALTY.search(n) and eq in ("barbell", "bands") and re.search(r"chains|reverse band|with bands$|board|pin press|landmine|linear jammer|plate movers|anti-gravity", n):
        gear.append("specialty")
    if eq == "other" and not gear:
        # remaining "other": plates, rings, bars or a partner. Keep it out of minimal setups.
        if re.search(r"plate|ring|bar\b|rope|partner|towel|wall|stance|sprint|jump|hop|leap|bound|push", n):
            gear.append("specialty" if re.search(r"plate|ring|rope", n) else "box" if re.search(r"box", n) else "")
        gear = [g for g in gear if g]
        if not gear and ex["category"] != "stretching":
            gear.append("specialty")
    if "ab roller" in n or "rollout" in n and eq == "other":
        gear = ["abwheel"]
    if "rope jumping" in n:
        gear = ["jumprope"]
    if re.search(r"inverted row|bodyweight mid row", n):
        gear = ["pullupbar"]
    # some lifts work with more than one implement: "a|b" means either is enough
    if n in ("goblet squat",):
        gear = ["dumbbells|kettlebells"]
    if n in ("farmer's walk",):
        gear = ["dumbbells|kettlebells|specialty"]
    if n in ("one-arm kettlebell swings",):
        gear = ["kettlebells|dumbbells"]
    return sorted(set(gear))


# --------------------------------------------------------------------------- #
# 5. Movement pattern
# --------------------------------------------------------------------------- #
PATTERN_RULES: list[tuple[str, str]] = [
    # order matters: first match wins
    (r"smr", "smr"),
    (r"drag curl", "curl"),
    (r"front squat \(clean", "squat"),
    (r"clean|snatch|jerk|high pull|rack delivery|swing|thruster|get-up", "power"),
    (r"adduct|abduct|thigh|monster walk|hip circles|clam", "hipab"),
    (r"farmer|yoke|rickshaw carry|carry|sled|prowler|drag|walk$", "carry"),
    (r"calf|calves|tibialis|ankle", "calf"),
    (r"shrug", "shrug"),
    (r"wrist|finger curl|plate pinch|hand squeeze|wrist roller", "grip"),
    (r"neck(?! press)", "neck"),
    (r"leg curl|hamstring curl|glute ham|glute-ham|hamstring slides|ball leg curl", "kneeflex"),
    (r"leg extension|sissy", "kneeext"),
    (r"plank|rollout|ab roller|fallout|dead bug|pallof|hollow|body saw|bird dog|side bridge|stomach vacuum", "antiext"),
    (r"twist|wood ?chop|russian|windmill|landmine 180|judo|figure 8|side bend|cable lift|oblique|heel touch|spell caster", "rotation"),
    (r"crunch|sit-?up|leg raise|knee raise|hip raise|pull-in|tuck|v-up|jackknife|flutter|scissor|toe touch|pike|butt-ups|"
     r"elbow to knee|bicycle|air bike|cocoons|leg pull|hip raise|gorilla|frog sit|janda|wind sprints|leg tucks|bottoms up|otis", "flexion"),
    (r"deadlift|good morning|rdl|romanian|stiff.?leg|pull through|hyperextension|back extension|"
     r"hip thrust|glute bridge|bridge|butt lift|hip lift|hip extension|glute kickback|cable kickback|reverse hyper|superman|"
     r"atlas|keg|tire flip|sandbag|car deadlift|power stairs|rack pull|leg lift|downward facing balance", "hinge"),
    (r"squat|lunge|step.?up|leg press|split|pistol|hack|wall sit|chair|conan", "squat"),
    (r"pull-?up|chin|pulldown|pull-down|muscle.?up|rope climb|pullover|straight-arm|lat|london bridges|scapular", "vpull"),
    (r"row|face pull|rear delt|reverse fl|back fly|pull apart|sled reverse|bent over .*lateral|incline bench pull", "hpull"),
    (r"curl", "curl"),
    (r"tricep|skull|pushdown|kickback|jm press|tate press|extension|dip|body tricep|body-up", "triceps"),
    (r"cable iron cross|fly|flye|crossover|butterfly|squeeze|svend|cross over", "chestiso"),
    (r"lateral|raise|scaption|deltoid|car drivers|cuban|external rotation|internal rotation|halo|around the worlds|crucifix|iron cross|pirate|power partials", "delt"),
    (r"bench|incline|decline|floor press|push-?up|pushups|chest press|chest push|chest pass|close-grip dumbbell press|board press|pin press|chain press", "hpush"),
    (r"military|overhead press|shoulder press|push press|arnold|handstand|bradford|landmine|jammer|log lift|circus|"
     r"see-saw|seesaw|para press|press behind|neck press|anti-gravity|kettlebell.*press|dumbbell press|palms-in.*press", "vpush"),
    (r"press", "hpush"),
]


def infer_pattern(ex: dict) -> str:
    cat = ex["category"]
    n = ex["name"].lower()
    if cat == "stretching":
        if re.search(r"smr", n):
            return "smr"
        if re.search(r"circles?|inchworm|world's greatest|groiners|leg raises|dynamic|swing|hops|crossover reverse|iron crosses|torso rotation|cat stretch|elbows back|shoulder raise|windmills|sit squats|split squats|scissor|toe touchers|rear leg", n):
            return "mobility"
        return "stretch"
    if cat == "cardio":
        return "cardio"
    if cat == "plyometrics" and not re.search(r"press|push|throw|pass|slam|chest", n):
        return "jump"
    for rx, pat in PATTERN_RULES:
        if re.search(rx, n):
            return pat
    # fall back to muscles
    prim = ex["primaryMuscles"][0] if ex["primaryMuscles"] else ""
    return {
        "chest": "hpush", "shoulders": "delt", "triceps": "triceps", "biceps": "curl",
        "lats": "vpull", "middle back": "hpull", "quadriceps": "squat", "hamstrings": "hinge",
        "glutes": "hinge", "abdominals": "flexion", "calves": "calf", "forearms": "grip",
        "traps": "shrug", "lower back": "hinge",
    }.get(prim, "other")


PATTERN_OVERRIDE = {
    "Bent_Press": "rotation", "Battling_Ropes": "cardio", "Shadow_Boxing": "cardio",
    "Isometric_Wipers": "hpush", "Isometric_Chest_Squeezes": "chestiso", "Balance_Board": "calf",
    "Kettlebell_Pass_Between_The_Legs": "rotation", "Spider_Crawl": "antiext",
    "Lying_Close-Grip_Barbell_Triceps_Press_To_Chin": "triceps", "Incline_Dumbbell_Flyes_-_With_A_Twist": "chestiso",
    "Standing_Dumbbell_Straight-Arm_Front_Delt_Raise_Above_Head": "delt", "Neck_Press": "hpush",
    "Hip_Flexion_with_Band": "flexion", "Kettlebell_Sumo_High_Pull": "power", "Middle_Back_Shrug": "hpull",
    "Calf-Machine_Shoulder_Shrug": "shrug", "Dips_-_Chest_Version": "hpush", "Step-up_with_Knee_Raise": "squat", "Prone_Manual_Hamstring": "kneeflex", "London_Bridges": "vpull",
}


# Plyometric throws are power work for the upper body
def refine_pattern(ex: dict, pat: str) -> str:
    n = ex["name"].lower()
    if ex["id"] in PATTERN_OVERRIDE:
        return PATTERN_OVERRIDE[ex["id"]]
    if ex["category"] == "plyometrics" and pat in ("hpush", "vpush", "other", "vpull", "delt"):
        return "throw"
    if re.search(r"throw|slam|scoop|chest pass|chest push", n):
        return "throw"
    return pat


# --------------------------------------------------------------------------- #
# 6. Staple score: how standard / well-known an exercise is (0..1)
# --------------------------------------------------------------------------- #
# Hand-curated. Tier 1 = the lifts any coach would recognise and programme.
TIER1 = """
Barbell Squat|Barbell Full Squat|Front Barbell Squat|Barbell Deadlift|Romanian Deadlift|Sumo Deadlift|Trap Bar Deadlift|
Barbell Bench Press - Medium Grip|Barbell Incline Bench Press - Medium Grip|Dumbbell Bench Press|Incline Dumbbell Press|
Standing Military Press|Barbell Shoulder Press|Dumbbell Shoulder Press|Seated Dumbbell Press|Arnold Dumbbell Press|
Pullups|Chin-Up|Wide-Grip Lat Pulldown|Close-Grip Front Lat Pulldown|Seated Cable Rows|Bent Over Barbell Row|One-Arm Dumbbell Row|
T-Bar Row with Handle|Inverted Row|Pushups|Push-Ups With Feet Elevated|Dips - Triceps Version|Dips - Chest Version|Parallel Bar Dip|
Leg Press|Goblet Squat|Dumbbell Lunges|Barbell Walking Lunge|Bodyweight Walking Lunge|Split Squat with Dumbbells|Dumbbell Step Ups|
Barbell Hip Thrust|Butt Lift (Bridge)|Single Leg Glute Bridge|Lying Leg Curls|Seated Leg Curl|Leg Extensions|Standing Calf Raises|Seated Calf Raise|
Barbell Curl|Dumbbell Bicep Curl|Hammer Curls|EZ-Bar Curl|Incline Dumbbell Curl|Preacher Curl|Triceps Pushdown|Triceps Pushdown - Rope Attachment|
EZ-Bar Skullcrusher|Cable Rope Overhead Triceps Extension|Close-Grip Barbell Bench Press|Side Lateral Raise|Face Pull|Reverse Flyes|
Dumbbell Flyes|Cable Crossover|Plank|Hanging Leg Raise|Cable Crunch|Ab Roller|Dead Bug|Pallof Press|Side Bridge|Russian Twist|Crunches|Reverse Crunch|
Bodyweight Squat|Kettlebell One-Legged Deadlift|One-Arm Kettlebell Swings|Farmer's Walk|Power Clean|Box Jump (Multiple Response)|
Burpees|Jumping Jacks|Mountain Climbers|Rope Jumping|Rowing, Stationary|Running, Treadmill|Hyperextensions (Back Extensions)|Stiff-Legged Dumbbell Deadlift|
Smith Machine Squat|Hack Squat|Machine Bench Press|Leverage Chest Press|Machine Shoulder (Military) Press|Band Pull Apart|Barbell Shrug|Dumbbell Shrug|
Bench Dips|Glute Ham Raise|Straight-Arm Pulldown|Tricep Dumbbell Kickback|Concentration Curls|Standing Dumbbell Triceps Extension
""".replace("\n", "").split("|")

TIER2 = """
Barbell Lunge|Dumbbell Rear Lunge|Front Squat (Clean Grip)|Box Squat|Wide Stance Barbell Squat|Stiff-Legged Barbell Deadlift|Good Morning|
Pull Through|Kettlebell Thruster|Kettlebell Turkish Get-Up (Lunge style)|Decline Barbell Bench Press|Wide-Grip Barbell Bench Press|Dumbbell Floor Press|
Hammer Grip Incline DB Bench Press|Incline Dumbbell Flyes|Flat Bench Cable Flyes|Low Cable Crossover|Incline Cable Flye|Butterfly|Push-Up Wide|
Push-Ups - Close Triceps Position|Standing Dumbbell Press|Seated Barbell Military Press|Push Press|Front Dumbbell Raise|Cable Seated Lateral Raise|
Upright Barbell Row|Reverse Machine Flyes|Cable Rear Delt Fly|Underhand Cable Pulldowns|V-Bar Pulldown|Full Range-Of-Motion Lat Pulldown|
Bent Over Two-Dumbbell Row|Reverse Grip Bent-Over Rows|Dumbbell Incline Row|Leverage Iso Row|Leverage High Row|Seated One-arm Cable Pulley Rows|
Weighted Pull Ups|Band Assisted Pull-Up|Suspended Row|Alternate Hammer Curl|Cable Hammer Curls - Rope Attachment|Standing Biceps Cable Curl|
Spider Curl|Zottman Curl|Machine Preacher Curls|Lying Triceps Press|JM Press|Triceps Overhead Extension with Rope|Dip Machine|Machine Triceps Extension|
Kettlebell Pistol Squat|Narrow Stance Leg Press|Smith Machine Bench Press|Smith Machine Incline Bench Press|Smith Machine Overhead Shoulder Press|
Leverage Shoulder Press|Leverage Incline Chest Press|Cable Chest Press|Thigh Abductor|Thigh Adductor|Standing Leg Curl|Single-Leg Leg Extension|
Natural Glute Ham Raise|Ball Leg Curl|Physioball Hip Bridge|Hip Extension with Bands|Glute Kickback|One-Legged Cable Kickback|Monster Walk|
Calf Press On The Leg Press Machine|Standing Dumbbell Calf Raise|Smith Machine Calf Raise|Standing Barbell Calf Raise|Exercise Ball Crunch|
Decline Crunch|Knee/Hip Raise On Parallel Bars|Flat Bench Lying Leg Raise|Standing Cable Wood Chop|Pallof Press With Rotation|Exercise Ball Pull-In|
Barbell Ab Rollout - On Knees|Sit-Up|Oblique Crunches|Kettlebell Windmill|Double Kettlebell Push Press|Two-Arm Kettlebell Military Press|
Alternating Kettlebell Press|Kettlebell Arnold Press|Front Squats With Two Kettlebells|Two-Arm Kettlebell Row|One-Arm Kettlebell Row|Alternating Renegade Row|
Kettlebell Halo|Kettlebell Overhead Triceps Extension|Hang Clean|Clean and Press|Split Squat with Dumbbells|Plyo Push-up|Freehand Jump Squat|Split Jump|
Knee Tuck Jump|Standing Long Jump|Front Box Jump|Medicine Ball Chest Pass|Overhead Slam|One-Arm Medicine Ball Slam|Battling Ropes|Shadow Boxing|
Walking, Treadmill|Bicycling, Stationary|Elliptical Trainer|Stairmaster|Fan Bike|Sled Push|Prowler Sprint|Bent-Arm Dumbbell Pullover|Straight-Arm Dumbbell Pullover|
Lateral Raise - With Bands|Shoulder Press - With Bands|External Rotation with Band|Squats - With Bands|Upright Row - With Bands|Dumbbell Squat|Plie Dumbbell Squat|
Decline Dumbbell Bench Press|One Arm Dumbbell Bench Press|Incline Dumbbell Bench With Palms Facing In|Cable Lying Triceps Extension|Seated Triceps Press|
Bent Over Dumbbell Rear Delt Raise With Head On Bench|Seated Bent-Over Rear Delt Raise|External Rotation with Cable|Cable Rope Rear-Delt Rows|
Barbell Glute Bridge|Incline Push-Up|Weighted Crunches|Alternate Heel Touchers|Air Bike|Bent-Knee Hip Raise|Superman|Leg Pull-In
""".replace("\n", "").split("|")

TIER1 = {s.strip() for s in TIER1 if s.strip()}
TIER2 = {s.strip() for s in TIER2 if s.strip()}

ODD = re.compile(r"chains|bands$|with bands|reverse band|board press|pin press|guillotine|behind the neck|behind neck|"
                 r"jefferson|frankenstein|zercher|kneeling squat|kneeling jump|car drivers|anti-gravity|bradford|plate movers|"
                 r"bosu|iron cross|london|gironda|rocky|otis|spell caster|cocoons|butt-ups|around the worlds|sled|speed", re.I)


def staple_score(ex: dict) -> float:
    name = ex["name"]
    if name in TIER1:
        report["staple: tier 1"] += 1
        return 1.0
    if name in TIER2:
        report["staple: tier 2"] += 1
        return 0.72
    base = {
        "strength": 0.45, "powerlifting": 0.3, "olympic weightlifting": 0.3, "plyometrics": 0.35,
        "cardio": 0.45, "strongman": 0.15, "stretching": 0.5,
    }[ex["category"]]
    if ODD.search(name):
        base -= 0.15
    if ex["level"] == "expert":
        base -= 0.05
    return round(max(0.05, base), 2)


# --------------------------------------------------------------------------- #
# 7. Joint stress flags (used by the "go easy on" option)
# --------------------------------------------------------------------------- #
def joint_stress(ex: dict, pattern: str) -> list[str]:
    n = ex["name"].lower()
    out = set()
    if pattern in ("squat", "jump", "kneeext") or re.search(r"lunge|pistol|sissy|jump|hop|bound|leap|skip|sprint|burpee", n):
        out.add("knees")
    if pattern in ("hinge", "power") or re.search(r"bent over|good morning|deadlift|t-bar|row.*barbell|barbell.*row|"
                                                    r"atlas|keg|tire|yoke|back squat|barbell squat|full squat|hyperextension|superman|sit-up", n):
        if not re.search(r"bridge|kickback|leg lift|hip thrust|glute|band", n):
            out.add("lowerback")
    if pattern in ("vpush",) or re.search(r"dip|behind the neck|behind neck|upright row|handstand|snatch|jerk|overhead|"
                                          r"muscle.?up|kipping|pullover|guillotine|wide-grip.*bench|skull|lying.*behind the head", n):
        out.add("shoulders")
    if re.search(r"push-?up|pushups|plank|handstand|wrist|front squat|clean|burpee|mountain climber|bear crawl|renegade|spider crawl", n):
        out.add("wrists")
    if ex["category"] in ("plyometrics",) and pattern == "jump":
        out.add("knees")
    return sorted(out)


# --------------------------------------------------------------------------- #
# 8. Time model + energy
# --------------------------------------------------------------------------- #
# Seconds per rep (concentric + eccentric) by pattern, used with the goal's rep target.
TEMPO = {
    "power": 2.0, "jump": 1.5, "throw": 1.5, "squat": 3.5, "hinge": 3.5, "hpush": 3.0, "vpush": 3.0,
    "hpull": 3.0, "vpull": 3.0, "curl": 2.5, "triceps": 2.5, "delt": 2.5, "chestiso": 2.5,
    "kneeflex": 2.5, "kneeext": 2.5, "calf": 2.0, "hipab": 2.0, "shrug": 2.0, "flexion": 2.0,
    "rotation": 2.0, "grip": 2.0, "neck": 2.5,
}
STATIC_HOLD_S = 35  # planks, side bridges, carries: one "set" is a timed hold


def is_unilateral(name: str) -> bool:
    return bool(re.search(r"one[- ]arm|one[- ]leg|single[- ]arm|single[- ]leg|alternat|one arm|one leg|pistol|lunge|step.?up|split squat|"
                          r"kickback|side bridge|concentration|windmill|get-up", name, re.I))


def is_static(ex: dict, pattern: str) -> bool:
    n = ex["name"].lower()
    return ex.get("force") == "static" or pattern == "carry" or bool(re.search(r"plank|side bridge|hold|wall sit|hang\b|vacuum", n))


# Approximate MET values. Source: 2011 Compendium of Physical Activities (Ainsworth et al.),
# codes 02050/02052/02054 (resistance training), 02020 (calisthenics), 02040 (circuit),
# 02101 (stretching), 01009/01010 (stationary cycling), 15551 (rope jumping), 02070 (rowing).
def met_value(ex: dict, pattern: str) -> float:
    n = ex["name"].lower()
    cat = ex["category"]
    if cat == "stretching":
        return 2.3
    if cat == "cardio":
        for key, met in [("rope jumping", 11.0), ("running", 9.0), ("jogging", 7.0), ("walking", 3.5), ("rowing", 7.0),
                         ("bicycling, stationary", 6.8), ("recumbent", 5.5), ("bicycling", 7.5), ("elliptical", 5.0),
                         ("stair", 9.0), ("step mill", 9.0), ("burpee", 8.0), ("jumping jacks", 7.7), ("shadow boxing", 7.8),
                         ("fan bike", 8.8), ("skating", 7.0), ("prowler", 8.0), ("trail", 6.0)]:
            if key in n:
                return met
        return 7.0
    if cat in ("plyometrics",):
        return 8.0
    if cat in ("olympic weightlifting", "strongman") or pattern == "power":
        return 6.0
    if pattern in ("squat", "hinge") and ex.get("mechanic") == "compound":
        return 5.0
    if ex.get("mechanic") == "compound":
        return 5.0
    return 3.5


# --------------------------------------------------------------------------- #
# 9. Role in a session
# --------------------------------------------------------------------------- #
def session_role(ex: dict, pattern: str) -> str:
    cat = ex["category"]
    if cat == "stretching":
        return {"mobility": "warmup", "smr": "warmup"}.get(pattern, "cooldown")
    if cat == "cardio":
        return "conditioning"
    if cat == "plyometrics":
        return "power"
    if cat in ("olympic weightlifting",) or pattern == "power":
        return "power"
    if cat == "strongman":
        return "strongman"
    return "main" if ex.get("mechanic") == "compound" else "accessory"


# --------------------------------------------------------------------------- #
# 10. Build
# --------------------------------------------------------------------------- #
def build(skip_images: bool) -> None:
    raw = json.loads((RAW / "exercises.upstream.json").read_text(encoding="utf-8"))
    out = []
    seen_names = set()
    for ex in raw:
        ex = dict(ex)
        fix = FIXES.get(ex["id"])
        if fix:
            ex.update(fix)
            report["fixes: manual label corrections"] += 1
        if ex["name"].lower() in seen_names:
            report["dedupe: duplicate names dropped"] += 1
            continue
        seen_names.add(ex["name"].lower())

        if not ex.get("equipment"):
            ex["equipment"] = infer_equipment(ex["name"], ex["category"])
            report["fill: equipment inferred from name"] += 1
        if not ex.get("mechanic"):
            ex["mechanic"] = "compound" if ex["category"] in ("cardio", "plyometrics") or len(ex["primaryMuscles"]) + len(ex["secondaryMuscles"]) >= 3 else "isolation"
            report["fill: mechanic inferred"] += 1
        if not ex.get("force"):
            ex["force"] = "static" if re.search(r"plank|bridge|hold", ex["name"], re.I) else "dynamic"
            report["fill: force inferred"] += 1

        prim_regions = sorted({REGION_OF[m] for m in ex["primaryMuscles"] if m in REGION_OF})
        sec_regions = sorted({REGION_OF[m] for m in ex["secondaryMuscles"] if m in REGION_OF} - set(prim_regions))

        pattern = refine_pattern(ex, infer_pattern(ex))
        report[f"pattern: {pattern}"] += 1
        gear = infer_gear(ex)
        role = session_role(ex, pattern)

        img_dir = RAW / "images" / ex["id"]
        has_img = (img_dir / "0.jpg").exists()
        if not has_img:
            report["images: missing (UI shows a type fallback)"] += 1

        rec = {
            "id": ex["id"],
            "name": ex["name"].strip(),
            "level": ex["level"],
            "category": ex["category"],
            "mechanic": ex["mechanic"],
            "force": ex["force"],
            "equipment": ex["equipment"],
            "gear": gear,
            "primary": ex["primaryMuscles"],
            "secondary": ex["secondaryMuscles"],
            "regions": prim_regions,
            "regions2": sec_regions,
            "pattern": pattern,
            "role": role,
            "staple": staple_score(ex),
            "joints": joint_stress(ex, pattern),
            "unilateral": is_unilateral(ex["name"]),
            "static": is_static(ex, pattern),
            "tempo": TEMPO.get(pattern, 2.5),
            "met": met_value(ex, pattern),
            "img": has_img,
            "steps": [clean_text(s) for s in ex.get("instructions", []) if s.strip()],
        }
        out.append(rec)

    out.sort(key=lambda r: r["name"].lower())
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    if not skip_images:
        from PIL import Image  # pillow

        for rec in out:
            if not rec["img"]:
                continue
            for i in (0, 1):
                src = RAW / "images" / rec["id"] / f"{i}.jpg"
                dst = OUT_IMG / rec["id"] / f"{i}.webp"
                if dst.exists() and dst.stat().st_mtime > src.stat().st_mtime:
                    continue
                dst.parent.mkdir(parents=True, exist_ok=True)
                im = Image.open(src).convert("RGB")
                im.thumbnail((440, 440))
                im.save(dst, "WEBP", quality=72, method=6)
        report["images: converted to webp"] = sum(1 for r in out if r["img"]) * 2

    lines = ["# Dataset build report", "",
             f"Source records: {len(raw)} (free-exercise-db). Output records: {len(out)}.", "",
             "| Step | Records |", "|---|---|"]
    for k in sorted(report):
        lines.append(f"| {k} | {report[k]} |")
    lines += ["", "## Gear", "", "| Gear id | Exercises |", "|---|---|"]
    gc = Counter(g for r in out for g in r["gear"])
    for g, c in gc.most_common():
        lines.append(f"| {g} | {c} |")
    lines.append(f"| (none: bodyweight) | {sum(1 for r in out if not r['gear'])} |")
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {len(out)} exercises -> {OUT_JSON.relative_to(ROOT)}")


if __name__ == "__main__":
    build(skip_images="--skip-images" in sys.argv)
