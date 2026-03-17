import requests
import json

questions = [
    "Summarize today's factory performance",
    "Which machine consumed the most power today?",
    "Show recent alerts today",
    "What is today's idle running cost?",
    "Which machine has the lowest efficiency today?"
]

url = "http://localhost:8007/api/v1/copilot/chat"

print("Executing Copilot Questions...")
print("-" * 30)

results = []

for q in questions:
    print(f"Question: {q}")
    try:
        payload = {"message": q}
        response = requests.post(url, json=payload, timeout=30)
        if response.status_code == 200:
            data = response.json()
            answer = data.get("answer", "No answer provided")
            results.append({"question": q, "answer": answer})
            print(f"Answer: {answer[:300]}...")
        else:
            print(f"Error: {response.status_code} - {response.text}")
            results.append({"question": q, "answer": f"Error {response.status_code}"})
    except Exception as e:
        print(f"Exception: {e}")
        results.append({"question": q, "answer": f"Exception: {e}"})
    print("-" * 30)

with open("copilot_answers.json", "w") as f:
    json.dump(results, f, indent=2)
