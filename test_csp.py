#see the code and if u don't understand anything dm me  
#but if u want to update it or take some information it will be good
#i'll delete this comments later
#i add the rest duration as optional in the code
#this is the best solution i got it for now

import itertools
import copy
import random
from utility_functions import (
    filter_exercises,
    calculate_max_cost,
    display_exercise_plan
)

# rest optional
REST_BETWEEN_EXERCISES = 90  # seconds

# CSP

class CSP:
    def __init__(self, variables, domains, neighbors, constraints):
        self.variables = variables
        self.domains = domains
        self.neighbors = neighbors
        self.constraints = constraints

def AC3(csp):
    queue = [(Xi, Xj) for Xi in csp.variables for Xj in csp.neighbors[Xi]]
    while queue:
        Xi, Xj = queue.pop(0)
        if revise(csp, Xi, Xj):
            if not csp.domains[Xi]:
                return False
            for Xk in csp.neighbors[Xi]:
                if Xk != Xj:
                    queue.append((Xk, Xi))
    return True

def revise(csp, Xi, Xj):
    revised = False
    for x in csp.domains[Xi][:]:
        if all(not csp.constraints(Xi, x, Xj, y) for y in csp.domains[Xj]):
            csp.domains[Xi].remove(x)
            revised = True
    return revised

def backtracking_search(csp):
    return backtrack({}, csp)

def backtrack(assignment, csp):
    if len(assignment) == len(csp.variables):
        return assignment
    var = select_unassigned_variable(csp, assignment)
    for value in order_domain_values(var, csp, assignment):
        if is_consistent(var, value, assignment, csp):
            assignment[var] = value
            domains_backup = copy.deepcopy(csp.domains)
            csp.domains[var] = [value]
            inferences = forward_check(csp, var, value)
            if inferences is not None:
                result = backtrack(assignment, csp)
                if result:
                    return result
            csp.domains = domains_backup
            del assignment[var]
    return None

def is_consistent(var, value, assignment, csp):
    for other in assignment:
        if not csp.constraints(var, value, other, assignment[other]):
            return False
    return True

def select_unassigned_variable(csp, assignment):
    unassigned = [v for v in csp.variables if v not in assignment]
    return min(unassigned, key=lambda var: len(csp.domains[var]))

def order_domain_values(var, csp, assignment):
    return sorted(csp.domains[var], key=lambda val: num_conflicts(csp, var, val, assignment))

def num_conflicts(csp, var, value, assignment):
    count = 0
    for neighbor in csp.neighbors[var]:
        if neighbor not in assignment:
            count += sum(1 for val in csp.domains[neighbor] if not csp.constraints(var, value, neighbor, val))
    return count

def forward_check(csp, var, value):
    inferences = {}
    for neighbor in csp.neighbors[var]:
        if neighbor in csp.domains:
            for val in csp.domains[neighbor][:]:
                if not csp.constraints(var, value, neighbor, val):
                    csp.domains[neighbor].remove(val)
                    inferences[neighbor] = val
            if not csp.domains[neighbor]:
                return None
    return inferences

# CSP with the rest time

def create_csp_for_muscle(muscle_name, duration_seconds, level, equipment):
    variables = [muscle_name]
    domains = {}
    neighbors = {muscle_name: []}
    max_cost = calculate_max_cost(duration_seconds, level)
    exercises = filter_exercises(equipment, level, [muscle_name])

    # Sort by duration/cost efficiency and limit to top 20
    exercises = sorted(
        exercises, key=lambda e: (e['duration_seconds'] / (e['cost'] + 1e-5)),
        reverse=True
    )[:20]

    valid_sets = []
    fallback_sets = []
    max_combo_size = min(8, len(exercises))

    for r in range(1, max_combo_size + 1):
        for combo in itertools.combinations(exercises, r):
            total_dur = sum(ex['duration_seconds'] for ex in combo) + REST_BETWEEN_EXERCISES * (len(combo) - 1)
            total_cost = sum(ex['cost'] for ex in combo)
            if 0.85 * duration_seconds <= total_dur <= 1.15 * duration_seconds:
                if total_cost <= 1.15 * max_cost:
                    valid_sets.append(list(combo))
            elif total_dur <= duration_seconds and total_cost <= 1.5 * max_cost:
                fallback_sets.append(list(combo))

    if not valid_sets and not fallback_sets:
        print(f"Greedy fill used for {muscle_name}")
        sorted_exs = sorted(exercises, key=lambda e: -e['duration_seconds'])
        greedy_combo = []
        total_dur = 0
        for ex in sorted_exs:
            if total_dur >= 0.9 * duration_seconds:
                break
            greedy_combo.append(ex)
            total_dur += ex['duration_seconds'] + REST_BETWEEN_EXERCISES
        if greedy_combo:
            domains[muscle_name] = [greedy_combo]
        else:
            domains[muscle_name] = [[ex] for ex in exercises[:3]]
    elif not valid_sets and fallback_sets:
        print(f"Fallback set used for {muscle_name}")
        domains[muscle_name] = fallback_sets
    else:
        print(f"{muscle_name}: {len(valid_sets)} valid sets")
        domains[muscle_name] = valid_sets

    def constraint_func(Xi, vi, Xj, vj):
        return True  # only 1 variable in this context

    return CSP(variables, domains, neighbors, constraint_func)

"""
# if u want to test the code

def main():
    level = "beginner"
    equipment = ["any"]
    total_minutes = 90
    total_seconds = total_minutes * 60
    muscles = ["Chest", "Arms"]  # 1 or 2 muscles predefined

    print(f"\nPlanning workout for muscles: {muscles}")
    print(f"Total target duration: {total_seconds}s")
    print(f"Rest between exercises: {REST_BETWEEN_EXERCISES}s\n")

    plans = []
    if len(muscles) == 1:
        primary = muscles[0]
        duration = total_seconds
        csp = create_csp_for_muscle(primary, duration, level, equipment)
        if AC3(csp):
            solution = backtracking_search(csp)
            if solution:
                plans.append((primary, solution[primary], duration))
    elif len(muscles) == 2:
        primary, secondary = muscles
        primary_ratio = random.uniform(0.65, 0.75)
        primary_duration = int(total_seconds * primary_ratio)
        secondary_duration = total_seconds - primary_duration

        print(f"Primary: {primary} → {primary_duration}s")
        print(f"Secondary: {secondary} → {secondary_duration}s\n")

        csp1 = create_csp_for_muscle(primary, primary_duration, level, equipment)
        csp2 = create_csp_for_muscle(secondary, secondary_duration, level, equipment)

        if AC3(csp1):
            sol1 = backtracking_search(csp1)
            if sol1:
                plans.append((primary, sol1[primary], primary_duration))
        if AC3(csp2):
            sol2 = backtracking_search(csp2)
            if sol2:
                plans.append((secondary, sol2[secondary], secondary_duration))

    # Display results
    if not plans:
        print("No workout plan could be generated.")
        return

    print("\nFinal Workout Plan:\n")
    for muscle, exercises, duration in plans:
        print(f"🔹 {muscle.upper()}")
        names = [ex['name'] for ex in exercises]
        print(display_exercise_plan(names, duration, level))
        print("-" * 40)

if __name__ == "__main__":
    main()
    """
