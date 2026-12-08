
//Include Chart.js from CDN 


    // Sample exercise data (will be replaced by your exercises.json)
    const exercisesData = {
        "exercises": [
            {
                "id": 1,
                "name": "Bench Press",
                "muscle_group": "Chest",
                "difficulty": "intermediate",
                "equipment": "barbell",
                "fitness_goals": ["strength", "hypertrophy"]
            },
            {
                "id": 2,
                "name": "Squats",
                "muscle_group": "Legs",
                "difficulty": "intermediate",
                "equipment": "barbell",
                "fitness_goals": ["strength", "hypertrophy"]
            },
            {
                "id": 3,
                "name": "Pull-ups",
                "muscle_group": "Back",
                "difficulty": "intermediate",
                "equipment": "bodyweight",
                "fitness_goals": ["strength", "endurance"]
            },
            {
                "id": 4,
                "name": "Push-ups",
                "muscle_group": "Chest",
                "difficulty": "beginner",
                "equipment": "bodyweight",
                "fitness_goals": ["strength", "endurance"]
            },
            {
                "id": 5,
                "name": "Deadlift",
                "muscle_group": "Back",
                "difficulty": "advanced",
                "equipment": "barbell",
                "fitness_goals": ["strength"]
            },
            {
                "id": 6,
                "name": "Lunges",
                "muscle_group": "Legs",
                "difficulty": "beginner",
                "equipment": "bodyweight",
                "fitness_goals": ["endurance", "weight-loss"]
            },
            {
                "id": 7,
                "name": "Bicep Curls",
                "muscle_group": "Arms",
                "difficulty": "beginner",
                "equipment": "dumbbell",
                "fitness_goals": ["hypertrophy"]
            },
            {
                "id": 8,
                "name": "Plank",
                "muscle_group": "Core",
                "difficulty": "beginner",
                "equipment": "bodyweight",
                "fitness_goals": ["endurance", "weight-loss"]
            },
            {
                "id": 9,
                "name": "Mountain Climbers",
                "muscle_group": "Full Body",
                "difficulty": "intermediate",
                "equipment": "bodyweight",
                "fitness_goals": ["endurance", "weight-loss"]
            },
            {
                "id": 10,
                "name": "Overhead Press",
                "muscle_group": "Shoulders",
                "difficulty": "intermediate",
                "equipment": "barbell",
                "fitness_goals": ["strength", "hypertrophy"]
            }
        ]
    };

    // Initialize performance chart
    const ctx = document.getElementById('performanceChart').getContext('2d');
    const performanceChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Execution Time (ms)', 'Memory Usage (KB)', 'Solution Quality (0-100)'],
            datasets: [
                {
                    label: 'A*',
                    data: [0, 0, 0],
                    backgroundColor: '#4361ee',
                },
                {
                    label: 'Hill Climbing',
                    data: [0, 0, 0],
                    backgroundColor: '#4cc9f0',
                },
                {
                    label: 'DFS',
                    data: [0, 0, 0],
                    backgroundColor: '#f72585',
                },
                {
                    label: 'DLS',
                    data: [0, 0, 0],
                    backgroundColor: '#e63946',
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true
                }
            },
            plugins: {
                legend: {
                    display: false
                }
            }
        }
    });

    // Mock search algorithms (to be replaced with your actual implementations)
    class SearchAlgorithm {
        constructor(name) {
            this.name = name;
            this.metrics = {
                executionTime: 0,
                nodesExplored: 0,
                solutionQuality: 0,
                memoryUsed: 0
            };
            this.workoutPlan = [];
        }
        
        generatePlan(goal, level, time) {
            // Simulate algorithm execution
            const startTime = performance.now();
            
            // Create a simulated workout plan based on available exercises
            const availableExercises = exercisesData.exercises.filter(ex => 
                ex.fitness_goals.includes(goal) && 
                this.getDifficultyMatch(ex.difficulty, level)
            );
            
            // Randomly select suitable exercises
            const numExercises = Math.min(Math.floor(time / 10), availableExercises.length);
            const selectedExercises = this.shuffleArray([...availableExercises]).slice(0, numExercises);
            
            // Create workout plan with sets and reps
            this.workoutPlan = selectedExercises.map(ex => {
                return {
                    name: ex.name,
                    sets: this.getRandomInt(2, 5),
                    reps: this.getRandomInt(6, 15),
                    rest: this.getRandomInt(30, 120),
                    muscleGroup: ex.muscle_group
                };
            });
            
            // Simulate different algorithm behaviors
            switch(this.name) {
                case 'astar':
                    this.metrics.executionTime = this.getRandomInt(50, 150);
                    this.metrics.nodesExplored = this.getRandomInt(200, 800);
                    this.metrics.solutionQuality = this.getRandomInt(80, 95);
                    this.metrics.memoryUsed = this.getRandomInt(500, 1500);
                    break;
                case 'hillclimbing':
                    this.metrics.executionTime = this.getRandomInt(20, 80);
                    this.metrics.nodesExplored = this.getRandomInt(50, 200);
                    this.metrics.solutionQuality = this.getRandomInt(70, 90);
                    this.metrics.memoryUsed = this.getRandomInt(200, 600);
                    break;
                case 'dfs':
                    this.metrics.executionTime = this.getRandomInt(100, 300);
                    this.metrics.nodesExplored = this.getRandomInt(500, 2000);
                    this.metrics.solutionQuality = this.getRandomInt(60, 85);
                    this.metrics.memoryUsed = this.getRandomInt(1000, 2500);
                    break;
                case 'dls':
                    this.metrics.executionTime = this.getRandomInt(80, 200);
                    this.metrics.nodesExplored = this.getRandomInt(300, 1000);
                    this.metrics.solutionQuality = this.getRandomInt(65, 80);
                    this.metrics.memoryUsed = this.getRandomInt(800, 1800);
                    break;
            }
            
            // Add any algorithm-specific metrics
            if (this.name === 'astar' || this.name === 'hillclimbing') {
                this.additionalMetrics = {
                    localOptima: this.getRandomInt(1, 5)
                };
            }
            
            if (this.name === 'dfs') {
                this.additionalMetrics = {
                    maxDepth: this.getRandomInt(10, 30)
                };
            }
            
            if (this.name === 'dls') {
                this.additionalMetrics = {
                    depthLimit: this.getRandomInt(5, 15)
                };
            }
            
            const endTime = performance.now();
            const realExecutionTime = endTime - startTime;
            
            // Return the plan and performance metrics
            return {
                plan: this.workoutPlan,
                metrics: this.metrics,
                additionalMetrics: this.additionalMetrics,
                realExecutionTime
            };
        }
        
        getDifficultyMatch(exerciseDifficulty, userLevel) {
            // Match difficulty levels
            if (userLevel === 'beginner') {
                return exerciseDifficulty === 'beginner';
            } else if (userLevel === 'intermediate') {
                return exerciseDifficulty === 'beginner' || exerciseDifficulty === 'intermediate';
            } else {
                return true; // Advanced users can do any exercise
            }
        }
        
        getRandomInt(min, max) {
            return Math.floor(Math.random() * (max - min + 1)) + min;
        }
        
        shuffleArray(array) {
            for (let i = array.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [array[i], array[j]] = [array[j], array[i]];
            }
            return array;
        }
    }

    // Initialize algorithms
    const astarSearch = new SearchAlgorithm('astar');
    const hillClimbing = new SearchAlgorithm('hillclimbing');
    const depthFirstSearch = new SearchAlgorithm('dfs');
    const depthLimitedSearch = new SearchAlgorithm('dls');
    
    // Store results
    let algorithmResults = {};
    
    // Handle generate plan button click
    document.getElementById('generatePlan').addEventListener('click', function() {
        const fitnessGoal = document.getElementById('fitnessGoal').value;
        const fitnessLevel = document.getElementById('fitnessLevel').value;
        const timeAvailable = parseInt(document.getElementById('timeAvailable').value);
        
        // Run all algorithms
        algorithmResults.astar = astarSearch.generatePlan(fitnessGoal, fitnessLevel, timeAvailable);
        algorithmResults.hillclimbing = hillClimbing.generatePlan(fitnessGoal, fitnessLevel, timeAvailable);
        algorithmResults.dfs = depthFirstSearch.generatePlan(fitnessGoal, fitnessLevel, timeAvailable);
        algorithmResults.dls = depthLimitedSearch.generatePlan(fitnessGoal, fitnessLevel, timeAvailable);
        
        // Update metrics display
        updateMetricsDisplay();
        
        // Update performance chart
        updatePerformanceChart();
        
        // Display the workout plan for the selected algorithm
        displayWorkoutPlan(document.getElementById('algorithmSelector').value);
    });
    
    // Handle algorithm selection change
    document.getElementById('algorithmSelector').addEventListener('change', function() {
        if (Object.keys(algorithmResults).length > 0) {
            displayWorkoutPlan(this.value);
        }
    });
    
    // Update metrics display with algorithm results
    function updateMetricsDisplay() {
        // A* metrics
        document.getElementById('astar-time').textContent = algorithmResults.astar.metrics.executionTime + ' ms';
        document.getElementById('astar-nodes').textContent = algorithmResults.astar.metrics.nodesExplored;
        document.getElementById('astar-quality').textContent = algorithmResults.astar.metrics.solutionQuality;
        document.getElementById('astar-memory').textContent = algorithmResults.astar.metrics.memoryUsed + ' KB';
        
        // Hill Climbing metrics
        document.getElementById('hillclimbing-time').textContent = algorithmResults.hillclimbing.metrics.executionTime + ' ms';
        document.getElementById('hillclimbing-iterations').textContent = algorithmResults.hillclimbing.metrics.nodesExplored;
        document.getElementById('hillclimbing-quality').textContent = algorithmResults.hillclimbing.metrics.solutionQuality;
        document.getElementById('hillclimbing-optima').textContent = algorithmResults.hillclimbing.additionalMetrics.localOptima;
        
        // DFS metrics
        document.getElementById('dfs-time').textContent = algorithmResults.dfs.metrics.executionTime + ' ms';
        document.getElementById('dfs-nodes').textContent = algorithmResults.dfs.metrics.nodesExplored;
        document.getElementById('dfs-depth').textContent = algorithmResults.dfs.additionalMetrics.maxDepth;
        document.getElementById('dfs-memory').textContent = algorithmResults.dfs.metrics.memoryUsed + ' KB';
        
        // DLS metrics
        document.getElementById('dls-time').textContent = algorithmResults.dls.metrics.executionTime + ' ms';
        document.getElementById('dls-nodes').textContent = algorithmResults.dls.metrics.nodesExplored;
        document.getElementById('dls-limit').textContent = algorithmResults.dls.additionalMetrics.depthLimit;
        document.getElementById('dls-memory').textContent = algorithmResults.dls.metrics.memoryUsed + ' KB';
    }
    
    // Update performance chart with algorithm results
    function updatePerformanceChart() {
        performanceChart.data.datasets[0].data = [
            algorithmResults.astar.metrics.executionTime,
            algorithmResults.astar.metrics.memoryUsed,
            algorithmResults.astar.metrics.solutionQuality
        ];
        
        performanceChart.data.datasets[1].data = [
            algorithmResults.hillclimbing.metrics.executionTime,
            algorithmResults.hillclimbing.metrics.memoryUsed,
            algorithmResults.hillclimbing.metrics.solutionQuality
        ];
        
        performanceChart.data.datasets[2].data = [
            algorithmResults.dfs.metrics.executionTime,
            algorithmResults.dfs.metrics.memoryUsed,
            algorithmResults.dfs.metrics.solutionQuality
        ];
        
        performanceChart.data.datasets[3].data = [
            algorithmResults.dls.metrics.executionTime,
            algorithmResults.dls.metrics.memoryUsed,
            algorithmResults.dls.metrics.solutionQuality
        ];
        
        performanceChart.update();
    }
    
    // Display workout plan for selected algorithm
    function displayWorkoutPlan(algorithm) {
        if (!algorithmResults[algorithm]) return;
        
        const workoutPlan = algorithmResults[algorithm].plan;
        const tableBody = document.getElementById('workoutPlanTable');
        
        // Clear existing rows
        tableBody.innerHTML = '';
        
        // Add new rows for each exercise
        workoutPlan.forEach(exercise => {
            const row = document.createElement('tr');
            
            row.innerHTML = `
                <td>${exercise.name}</td>
                <td>${exercise.sets}</td>
                <td>${exercise.reps}</td>
                <td>${exercise.rest}s</td>
                <td>${exercise.muscleGroup}</td>
            `;
            
            tableBody.appendChild(row);
        });
    }
    
    // Initialize with empty data on page load
    document.addEventListener('DOMContentLoaded', function() {
        // You could load the exercises.json file here
        // For now, we're using the sample data defined above
    });
