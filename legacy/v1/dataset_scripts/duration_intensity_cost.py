import json

# Load your JSON data
with open('exercises.json', 'r') as f:
    exercises = json.load(f)

def estimate_duration_with_rest(exercise):
    """Estimates total duration (seconds) for 10 reps + 30 sec rest."""
    # Time per rep (seconds)
    if exercise["category"] == "stretching":
        time_per_rep = 6  # Slow holds (e.g., 30-sec static stretch = 6 sec/rep)
    elif exercise["mechanic"] == "isolation":
        time_per_rep = 4  # Fast reps (e.g., bicep curls)
    elif exercise["mechanic"] == "compound":
        time_per_rep = 8  # Slower reps (e.g., squats)
    else:
        time_per_rep = 6  # Default

    # Total time = (10 reps * time_per_rep) + 90 sec rest
    total_seconds = ((12 * time_per_rep) + 90) * 3
    return total_seconds

def estimate_intensity_numeric(exercise):
    """Estimates intensity (1-5 scale)."""
    if exercise["level"] == "beginner":
        if exercise["equipment"] == "body only":
            return 2  # Light (e.g., bodyweight squats)
        else:
            return 3  # Moderate (e.g., machine-assisted)
    elif exercise["level"] == "intermediate":
        if exercise["mechanic"] == "compound":
            return 4  # Hard (e.g., deadlifts)
        else:
            return 3  # Moderate (e.g., leg extensions)
    elif exercise["level"] == "expert":
        return 5  # Very Hard (e.g., Olympic lifts)
    else:
        return 3  # Default
def calculate_exercise_cost(exercise):
    """Assigns a cost score (10-50) based on intensity, muscles, equipment, and level."""
    # Base cost (minimum = 10)
    cost = 10
    
    # 1. Intensity (1-5 scale, contributes 5-25 points)
    intensity = exercise.get("intensity", 3)  # Default = 3 if missing
    cost += intensity * 5  # Multiply by 5 to scale (e.g., intensity 5 → +25)
    
    # 2. Number of muscles trained (1-3 points per muscle)
    primary_muscles = len(exercise.get("primaryMuscles", []))
    secondary_muscles = len(exercise.get("secondaryMuscles", []))
    cost += (primary_muscles + secondary_muscles) * 2  # +2 per muscle
    
    # 3. Equipment complexity (body=0, machine=3, weights=5)
    equipment = exercise.get("equipment", "body only")
    if equipment == "body only":
        cost += 0
    elif equipment == "machine":
        cost += 3
    else:  # weights, kettlebells, etc.
        cost += 5
    
    # 4. Exercise level (beginner=0, intermediate=2, expert=5)
    level = exercise.get("level", "beginner")
    if level == "intermediate":
        cost += 2
    elif level == "expert":
        cost += 5
    
    # Clamp cost between 10 and 50
    return max(10, min(50, cost))


# Update each exercise
for ex in exercises:
    ex["duration_seconds"] = estimate_duration_with_rest(ex)
    ex["intensity"] = estimate_intensity_numeric(ex)
    ex["cost"] = calculate_exercise_cost(ex)
    

# Save the updated data
with open('exercises.json', 'w') as f:
    json.dump(exercises, f, indent=2)

print("Added 'duration_seconds' (with 30-sec rest) and 'intensity (1-5)' to all exercises!")