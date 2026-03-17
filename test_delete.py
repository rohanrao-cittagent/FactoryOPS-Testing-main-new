import requests
import sys

if len(sys.argv) < 2:
    print("Usage: python test_delete.py <rule_id>")
    sys.exit(1)

rule_id = sys.argv[1]
url = f"http://localhost:8002/api/v1/rules/{rule_id}"

try:
    print(f"Deleting rule: {rule_id}...")
    response = requests.delete(url)
    if response.status_code == 500:
        data = response.json()
        with open("delete_debug.txt", "w") as f:
            f.write(f"Error: {data.get('message')}\n")
            f.write(f"Traceback:\n{data.get('traceback')}\n")
        print("Full traceback written to delete_debug.txt")
    else:
        print(f"Status: {response.status_code}")
        print(f"Response: {response.text}")

except Exception as e:
    print(f"Error: {e}")
