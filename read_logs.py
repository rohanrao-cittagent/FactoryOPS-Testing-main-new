import subprocess
import json

def get_logs():
    try:
        result = subprocess.run(
            ["docker", "logs", "rule-engine-service", "--tail", "50"],
            capture_output=True,
            text=True
        )
        lines = result.stdout.splitlines()
        for line in lines:
            try:
                data = json.loads(line)
                if data.get("level") == "ERROR" or data.get("error"):
                    print(f"ERROR: {data.get('message')}")
                    if "exc_info" in data:
                        print(data["exc_info"])
                else:
                    print(line)
            except:
                print(line)
    except Exception as e:
        print(f"Error reading logs: {e}")

if __name__ == "__main__":
    get_logs()
