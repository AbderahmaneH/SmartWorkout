from Dls_algorithm import dls_exercise_planner, display_exercise_plan , EXERCISES
from days_division import generate_schedule
from DFS_algorithim import dfs_exercise_planner, display_exercise_plan, EXERCISES
import math

def create_workout_schedule(selected_groups, days_per_week, minutes_per_day):
    """Main driver function to create complete workout schedule"""
    # Convert minutes to seconds
    total_seconds_per_day = minutes_per_day * 60
    
    # Generate the weekly schedule structure
    schedule_structure = generate_schedule(selected_groups, days_per_week)
    
    full_schedule = {}
    
    for week, days in schedule_structure.items():
        full_schedule[week] = {}
        
        for day, muscle_groups in days.items():
            if len(muscle_groups) == 1:
                # Single muscle group - use full time
                plan = generate_day_plan(muscle_groups[0], total_seconds_per_day)
                full_schedule[week][day] = plan
            else:
                # Two muscle groups - split time based on intensity
                intensity1 = MUSCLE_DATA[muscle_groups[0]]["intensity"]
                intensity2 = MUSCLE_DATA[muscle_groups[1]]["intensity"]
                total_intensity = intensity1 + intensity2
                
                # Calculate time allocation (rounded to nearest 30 seconds)
                time1 = round((intensity1 / total_intensity) * total_seconds_per_day / 30) * 30
                time2 = total_seconds_per_day - time1
                
                # Generate plans for each part
                part1 = generate_day_plan(muscle_groups[0], time1)
                part2 = generate_day_plan(muscle_groups[1], time2)
                
                full_schedule[week][day] = {
                    "Part 1": part1,
                    "Part 2": part2
                }
    
    return full_schedule

def generate_day_plan(muscle_group, target_duration):
    """Generate exercise plan for a single muscle group and duration"""
    # Default configuration - can be customized
    config = {
        'equipments': ["any"],  # Use any equipment
        'level': "intermediate",  # Default level
        'target_muscles': [muscle_group],
        'target_duration': target_duration
    }
    
    # Get the plan names
    plan_names = dfs_exercise_planner(**config)
    
    if not plan_names:
        return {"error": f"No valid plan found for {muscle_group} with {target_duration} seconds"}
    
    # Get full exercise details
    exercises = []
    for name in plan_names:
        ex = next((e for e in EXERCISES if e['name'] == name), None)
        if ex:
            exercises.append(ex)
    
    # Calculate totals
    total_duration = sum(ex['duration_seconds'] for ex in exercises)
    total_cost = sum(ex['cost'] for ex in exercises)
    
    return {
        "muscle_group": muscle_group,
        "exercises": [ex['name'] for ex in exercises],
        "total_duration": total_duration,
        "total_cost": total_cost,
        "exercise_details": exercises  # Full exercise objects
    }

def format_schedule_output(schedule):
    """Format the complete schedule for nice display"""
    output = []
    
    for week, days in schedule.items():
        output.append(f"\n{week.upper()}")
        output.append("=" * len(week))
        
        for day, content in days.items():
            output.append(f"\n{day}:")
            
            if isinstance(content, dict) and "Part 1" in content:
                # Two-part day
                for part, plan in content.items():
                    output.append(f"  {part} - {plan['muscle_group']}:")
                    for i, ex in enumerate(plan['exercises'], 1):
                        output.append(f"    {i}. {ex}")
                    output.append(f"    Total: {plan['total_duration']/60:.1f} minutes")
            else:
                # Single-part day
                output.append(f"  {content['muscle_group']}:")
                for i, ex in enumerate(content['exercises'], 1):
                    output.append(f"    {i}. {ex}")
                output.append(f"  Total: {content['total_duration']/60:.1f} minutes")
    
    return "\n".join(output)

# Muscle data needed for intensity calculations (should be imported or defined)
MUSCLE_DATA = {
    "Chest": {"intensity": 4, "conflicts": ["Back"]},
    "Back": {"intensity": 4, "conflicts": ["Chest", "Shoulders"]},
    "Shoulders": {"intensity": 3, "conflicts": ["Back"]},
    "Arms": {"intensity": 2, "conflicts": []},
    "Core": {"intensity": 2, "conflicts": []},
    "Legs": {"intensity": 5, "conflicts": ["Back", "Chest"]},
}

if __name__ == "__main__":
    # Example usage
    selected_muscles = ["Chest", "Back", "Legs", "Shoulders", "Arms"]
    training_days = 3
    daily_minutes = 60
    
    print(f"\nGenerating {training_days}-day workout schedule with {daily_minutes} minutes per day...")
    
    full_schedule = create_workout_schedule(selected_muscles, training_days, daily_minutes)
    print(format_schedule_output(full_schedule))