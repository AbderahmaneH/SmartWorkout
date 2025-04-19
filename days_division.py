from collections import defaultdict, deque

# Muscle groups data with intensity and relationships
MUSCLE_DATA = {
    "Chest": {"intensity": 4, "conflicts": ["Back"]},
    "Back": {"intensity": 4, "conflicts": ["Chest", "Shoulders"]},
    "Shoulders": {"intensity": 3, "conflicts": ["Back"]},
    "Arms": {"intensity": 2, "conflicts": []},
    "Core": {"intensity": 2, "conflicts": []},
    "Legs": {"intensity": 5, "conflicts": ["Back", "Chest"]},
}

def generate_schedule(selected_groups, days_per_week):
    # Validate input
    selected = [g for g in selected_groups if g in MUSCLE_DATA]
    if not selected or days_per_week < 1:
        return {"Error": "Invalid input parameters"}
    
    # Sort by intensity (highest first) and create queue
    sorted_groups = sorted(selected, key=lambda x: -MUSCLE_DATA[x]["intensity"])
    muscle_queue = deque(sorted_groups)
    
    total_groups = len(muscle_queue)
    total_days_needed = (total_groups + 1) // 2  # Each day can take max 2 muscles
    weeks_needed = max(1, (total_days_needed + days_per_week - 1) // days_per_week)
    
    # Calculate effective days we'll schedule (treat multiple weeks as one big week)
    effective_days = weeks_needed * days_per_week
    schedule = defaultdict(dict)
    
    # Initialize daily workouts
    daily_workouts = [[] for _ in range(effective_days)]
    
    # Assign muscles to days following the queue order and checking conflicts
    day_ptr = 0
    while muscle_queue:
        group = muscle_queue.popleft()
        assigned = False
        start_day = day_ptr
        
        while not assigned:
            current_day = daily_workouts[day_ptr]
            
            # Check if we can add to this day (max 2 groups and no conflicts)
            if len(current_day) < 2:
                conflict = False
                for assigned_group in current_day:
                    if (group in MUSCLE_DATA[assigned_group]["conflicts"] or 
                        assigned_group in MUSCLE_DATA[group]["conflicts"]):
                        conflict = True
                        break
                
                if not conflict:
                    current_day.append(group)
                    assigned = True
            
            if not assigned:
                day_ptr = (day_ptr + 1) % effective_days
                if day_ptr == start_day:
                    # Find first available day with space
                    for d in range(effective_days):
                        if len(daily_workouts[d]) < 2:
                            daily_workouts[d].append(group)
                            assigned = True
                            day_ptr = (d + 1) % effective_days
                            break
    
    # Split the effective days back into weeks
    for week in range(1, weeks_needed + 1):
        start_day = (week - 1) * days_per_week
        end_day = start_day + days_per_week
        
        for day in range(start_day, end_day):
            if day < len(daily_workouts) and daily_workouts[day]:
                schedule[f"Week {week}"][f"Day {(day % days_per_week) + 1}"] = daily_workouts[day]
    
    return dict(schedule)

# Example usage
selected = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"]
days_per_week = 3

schedule = generate_schedule(selected, days_per_week)
print(schedule)
# Print the schedule
for week, days in schedule.items():
    print(f"\n{week}:")
    for day, groups in days.items():
        print(f"  {day}: {' + '.join(groups)}")