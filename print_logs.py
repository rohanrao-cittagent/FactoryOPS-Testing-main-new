import subprocess

def print_raw_logs():
    try:
        result = subprocess.run(
            ["docker", "logs", "rule-engine-service", "--tail", "50"],
            capture_output=True,
            text=True
        )
        print("--- RAW LOGS START ---")
        print(result.stdout)
        print(result.stderr)
        print("--- RAW LOGS END ---")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    print_raw_logs()
