from utility_functions import calculate_max_cost , EXERCISES
from dfs import dfs_exercise_planner
from dls import dls_exercise_planner
from astar import a_star_exercise_planner
import time

def test_algorithm(algo_func, algo_name, equipments, level, target_muscles, target_duration):
    """Test a single algorithm and return results"""
    print(f"\n=== Testing {algo_name} ===")
    start_time = time.time()
    
    # Call each algorithm with its expected parameters
    if algo_name == "A*":
        max_cost = calculate_max_cost(target_duration, level)
        plan = algo_func(equipments, level, target_muscles, target_duration)
    else:
        plan = algo_func(equipments, level, target_muscles, target_duration)
    
    elapsed = time.time() - start_time
    
    if plan:
        # Calculate achieved ratio
        total_duration = sum(
            next(ex['duration_seconds'] for ex in EXERCISES if ex['name'] == name)
            for name in plan
        )
        max_cost = calculate_max_cost(target_duration, level)
        total_cost = sum(
            next(ex['cost'] for ex in EXERCISES if ex['name'] == name)
            for name in plan
        )
        ratio = (total_cost/max_cost) + (total_duration/target_duration)
    else:
        ratio = None
    
    return {
        'name': algo_name,
        'plan': plan,
        'time': elapsed,
        'ratio': ratio
    }

if __name__ == "__main__":
    # Common configuration
    test_config = {
        'equipments': ["dumbbell", "body only", "barbell"],
        'level': "intermediate",
        'target_muscles': [ "Shoulders"],
        'target_duration': 2300  # 35 minutes
    }

    # Test all algorithms
    algorithms = [
        (dfs_exercise_planner, "DFS"),
        (dls_exercise_planner, "DLS"), 
        (a_star_exercise_planner, "A*")
    ]

    results = []
    for algo_func, algo_name in algorithms:
        results.append(test_algorithm(
            algo_func,
            algo_name,
            test_config['equipments'],
            test_config['level'],
            test_config['target_muscles'],
            test_config['target_duration']
        ))

    # Display comparison
    print("\n=== Algorithm Comparison ===")
    print(f"Target Duration: {test_config['target_duration']}s")
    print(f"Level: {test_config['level']}")
    print("Goal Ratio Threshold: 1.8 - 2.2\n")

    for result in results:
        print(f"\n{result['name']}:")
        print(f"Time: {result['time']:.3f}s")
        print(f"Achieved Ratio: {result['ratio']:.3f}" if result['ratio'] else "No plan found")
        print("Exercises:")
        if result['plan']:
            for i, name in enumerate(result['plan'], 1):
                print(f"{i}. {name}")
        else:
            print("None")