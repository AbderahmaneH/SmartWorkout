# main.py

from utility_functions import generate_workout_schedule, display_exercise_plan, WORKOUT_SCHEDULE_DATA
from dls import dls_exercise_planner
from astar import a_star_exercise_planner
from dfs import dfs_exercise_planner
from csp import csp_exercise_planner
from hillclimbing import hill_climbing_exercise_planner

def select_algorithm(name):
    name = name.lower()
    if name == 'dls':
        return dls_exercise_planner
    elif name == 'astar':
        return a_star_exercise_planner
    elif name == 'dfs':
        return dfs_exercise_planner
    elif name == 'hill':
        return hill_climbing_exercise_planner
    elif name == 'csp':
        return csp_exercise_planner
    else:
        raise ValueError("Unknown algorithm selected")

def main():
    # Default user input
    days_per_week = 3
    duration_minutes = 60
    duration_seconds = duration_minutes * 60
    target_level = 'beginner'
    target_equipment = ['any']
    target_muscles = ['Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Legs']

    # Prompt algorithm
    algo_name = input("Which search algorithm do you want to use? (dls / astar / dfs / hill / csp): ")
    try:
        search_fn = select_algorithm(algo_name)
    except ValueError as e:
        print(e)
        return

    # Schedule generation
    schedule = generate_workout_schedule(target_muscles, days_per_week)
    if "error" in schedule:
        print("Error in generating workout schedule:", schedule["error"])
        return

    all_output = []
    all_output.append("=== WORKOUT SCHEDULE GENERATION ===\n")

    for week, days in schedule.items():
        all_output.append(f"\n########## {week} ##########\n")
        for day, parts in days.items():
            all_output.append(f"\n-- {day} --")
            total_intensity = sum(WORKOUT_SCHEDULE_DATA[part]['intensity'] for part in parts)

            for part in parts:
                part_intensity = WORKOUT_SCHEDULE_DATA[part]['intensity']
                part_duration = duration_seconds * part_intensity / total_intensity
                all_output.append(f"\n== {part.upper()} ({part_duration:.0f}s) ==")

                try:
                    plan_names = search_fn(
                        equipments=target_equipment,
                        level=target_level,
                        target_muscles=[part],
                        target_duration=part_duration
                    )
                    result = display_exercise_plan(plan_names, part_duration, target_level)
                except Exception as e:
                    result = f"Error generating plan for {part}: {e}"

                all_output.append(result)
    
    final_output = "\n".join(all_output)

    # Print and write to file

    output_path = r"C:\Users\DJAB\Desktop\AI-Project3\test_result.txt"
    try:
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(final_output)
        print(f"\n✅ Output successfully written to: {output_path}")
    except Exception as e:
        print(f"\n❌ Failed to write to file: {e}")

if __name__ == "__main__":
    main()
