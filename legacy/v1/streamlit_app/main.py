import streamlit as st
import json
import altair as alt
import pandas as pd
import time
from math import ceil
from sonia import dfs_exercise_planner, dls_exercise_planner, a_star_exercise_planner, csp_exercise_planner, hill_climbing_exercise_planner

st.set_page_config(page_title="Workout Planner", layout="wide")


@st.cache_data
def load_exercise_details():
    with open('exercises.json', 'r') as f:
        return json.load(f)

exercise_details = load_exercise_details()

levels = ['Beginner', 'Intermediate', 'Expert']
equipments = [
    "Body Only", "Machine", "Barbell", "Medicine Ball", "Exercise Ball", 
    "Foam Roll", "Kettlebells", "Bands", "Cable", "Dumbbell", 
    "Other", "E-Z Curl Bar"
]
muscles = ['Chest', 'Back', 'Shoulders', 'Core', 'Legs', 'Arms']
algorithms = {
    'DFS': dfs_exercise_planner,
    'DLS': dls_exercise_planner,
    'A*': a_star_exercise_planner,
    'CSP': csp_exercise_planner,
    'Hill Climbing': hill_climbing_exercise_planner,
}

def get_exercise_info(name):
    for ex in exercise_details:
        if ex['name'].lower() == name.lower():
            return ex
    return None

def chunk_list(lst, n):
    k, m = divmod(len(lst), n)
    return [lst[i*k + min(i, m):(i+1)*k + min(i+1, m)] for i in range(n)]

page = st.sidebar.radio("Go to", ["🏋️‍♂️ Create Plan", "📊 Dashboard"])

if page == "🏋️‍♂️ Create Plan":
    st.title("Create Your Personalized Workout Plan")

    level = st.selectbox("Select Fitness Level", levels)
    selected_equipment = st.multiselect("Available Equipment", equipments)
    selected_muscles = st.multiselect("Target Muscles", muscles)
    duration = st.slider("Workout Duration (in minutes)", 10, 90, 45)
    days = st.slider("How many days can you train per week? (max 5)", 1, 5, 3)
    algo_choice = st.selectbox("Choose an Algorithm", list(algorithms.keys()))

    if st.button("Generate Workout Plan"):
        if not selected_equipment or not selected_muscles:
            st.error("Please select equipment and target muscles.")
        else:
            st.subheader(f"Workout Plan using {algo_choice}")
            planner = algorithms[algo_choice]
            try:
                exercises = planner(selected_equipment, level, selected_muscles, duration * 60)
                if not exercises:
                    st.warning("⚠️ No plan found with selected inputs. Try adjusting your preferences.")
                else:
                    st.success("✅ Plan Generated Successfully")
                    daily_exercises = chunk_list(exercises, days)

                    for day_num, ex_list in enumerate(daily_exercises, 1):
                        st.markdown(f"### Day {day_num}")

                        # Prepare table data for summary columns
                        table_data = []
                        for ex_name in ex_list:
                            info = get_exercise_info(ex_name)
                            if info:
                                table_data.append([
                                    ex_name,
                                    (str(info.get('force', 'N/A'))).capitalize(),
                                    (str(info.get('level', 'N/A'))).capitalize(),
                                    (str(info.get('mechanic', 'N/A'))).capitalize(),
                                    (str(info.get('equipment', 'N/A'))).capitalize(),
                                    ', '.join(info.get('primaryMuscles', [])) if info.get('primaryMuscles') else 'N/A'
                                ])
                            else:
                                table_data.append([ex_name] + ['N/A'] * 5)

                        st.table(
                            {
                                "Exercise": [row[0] for row in table_data],
                                "Force": [row[1] for row in table_data],
                                "Level": [row[2] for row in table_data],
                                "Mechanic": [row[3] for row in table_data],
                                "Equipment": [row[4] for row in table_data],
                                "Primary Muscles": [row[5] for row in table_data],
                            }
                        )

                        # Show details per exercise below the table
                        for ex_name in ex_list:
                            info = get_exercise_info(ex_name)
                            if info:
                                with st.expander(f"See more details: {ex_name}"):
                                    secondary = ', '.join(info.get('secondaryMuscles', [])) if info.get('secondaryMuscles') else 'None'
                                    instructions = info.get('instructions', [])
                                    category = info.get('category', 'N/A')
                                    images = info.get('images', [])

                                    st.markdown(f"**Secondary Muscles:** {secondary}")
                                    st.markdown(f"**Category:** {category.capitalize()}")
                                    st.markdown("**Instructions:**")
                                    for step in instructions:
                                        st.write(f"- {step}")


                            else:
                                st.write(f"Details not found for: {ex_name}")

            except Exception as e:
                st.error(f"An error occurred: {e}")


  


elif page == "📊 Dashboard":
    st.title("📊 Algorithm Comparison Dashboard")

    level = st.selectbox("Select Fitness Level", levels, key="dash_level")
    selected_equipment = st.multiselect("Available Equipment", equipments, key="dash_equip")
    selected_muscles = st.multiselect("Target Muscles", muscles, key="dash_muscles")
    duration = st.slider("Workout Duration (in minutes)", 10, 90, 45, key="dash_duration")

    if st.button("Compare Algorithms"):
        st.subheader("📋 Weekly Plan Comparison")

        results = {}
        metrics = []

        for name, planner in algorithms.items():
            try:
                start_time = time.time()
                exercises = planner(selected_equipment, level, selected_muscles, duration * 60)
                elapsed_time = time.time() - start_time

                results[name] = exercises if exercises else []

                # Example metrics - replace with real ones if your planners return them
                total_duration = len(exercises) * 3  # let's say 3 mins per exercise for demo
                cost = len(exercises) * 0.5  # arbitrary cost metric

                metrics.append({
                    "Algorithm": name,
                    "Number of Exercises": len(exercises),
                    "Time Taken (s)": f"{elapsed_time:.2f}",
                    "Total Duration (mins)": total_duration,
                    "Estimated Cost ($)": cost,
                })

            except Exception as e:
                results[name] = []
                metrics.append({
                    "Algorithm": name,
                    "Number of Exercises": 0,
                    "Time Taken (s)": "Error",
                    "Total Duration (mins)": 0,
                    "Estimated Cost ($)": 0,
                })

        # Show exercises for each algorithm in separate expandable tables
        for name, exercises in results.items():
            st.markdown(f"### {name} Algorithm Exercises")
            if exercises:
                df = pd.DataFrame({"Exercise Name": exercises})
                st.table(df)
            else:
                st.write("No exercises generated.")

        # Show metrics comparison table
        st.markdown("### Algorithm Performance Comparison")
        metrics_df = pd.DataFrame(metrics)
        st.table(metrics_df)

        # Extra polish: summary stats
        st.markdown("---")
        st.markdown("#### Summary")
        best_algo = max(metrics, key=lambda x: x["Number of Exercises"])
        st.write(f" **Algorithm with most exercises:** {best_algo['Algorithm']} ({best_algo['Number of Exercises']} exercises)")

        fastest_algo = min([m for m in metrics if m["Time Taken (s)"] != "Error"], key=lambda x: float(x["Time Taken (s)"]))
        st.write(f" **Fastest algorithm:** {fastest_algo['Algorithm']} ({fastest_algo['Time Taken (s)']} seconds)")

        cheapest_algo = min(metrics, key=lambda x: x["Estimated Cost ($)"])
        st.write(f" **Most cost-effective:** {cheapest_algo['Algorithm']} (Estimated cost: ${cheapest_algo['Estimated Cost ($)']:.2f})")

